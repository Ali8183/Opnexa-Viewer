import { readFile, writeFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { parquetMetadata, parquetReadObjects } from 'hyparquet'
import MDBReader from 'mdb-reader'
import * as XLSX from 'xlsx'
import type { DatabaseRow, ExportTargetOption, FileInfo } from '../../shared/types'
import { openAccessDatabase, openParquetDatabase, openSqliteDatabase } from '../database'
import type { ExportExecutionContext, ExporterPlugin } from './types'
import { normalizeSourceExtension } from './utils'
import { atomicConvertToFile } from './verify'

const SQLITE_EXTENSIONS = new Set([
  'sqlite',
  'sqlite3',
  'db',
  'db3',
  's3db',
  'sl3',
  'gpkg',
  'mbtiles'
])
const DATABASE_EXTENSIONS = new Set([...SQLITE_EXTENSIONS, 'parquet', 'mdb', 'accdb'])

const MAX_EXPORT_ROWS_PER_TABLE = 100_000

function sqlLiteral(value: unknown): string {
  if (value === null || value === undefined) return 'NULL'
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL'
  if (typeof value === 'boolean') return value ? '1' : '0'
  return `'${String(value).replaceAll("'", "''")}'`
}

function sqlIdent(name: string): string {
  return `"${name.replaceAll('"', '""')}"`
}

async function readAllTablesForExport(
  filePath: string,
  ext: string
): Promise<{
  tables: Array<{ name: string; columns: string[]; rows: DatabaseRow[] }>
  truncated: boolean
}> {
  if (SQLITE_EXTENSIONS.has(ext)) {
    const doc = openSqliteDatabase(filePath)
    const db = new DatabaseSync(filePath, { readOnly: true })
    let truncated = false
    try {
      db.exec('PRAGMA query_only = ON; PRAGMA trusted_schema = OFF;')
      const tables = doc.tables.map((table) => {
        const rows = db
          .prepare(`SELECT * FROM ${sqlIdent(table.name)} LIMIT ?`)
          .all(MAX_EXPORT_ROWS_PER_TABLE + 1) as DatabaseRow[]
        if (rows.length > MAX_EXPORT_ROWS_PER_TABLE) {
          truncated = true
          rows.pop()
        }
        return {
          name: table.name,
          columns: table.columns.map((c) => c.name),
          rows
        }
      })
      return { tables, truncated }
    } finally {
      db.close()
    }
  }

  if (ext === 'parquet') {
    const doc = await openParquetDatabase(filePath)
    const bytes = await readFile(filePath)
    const metadata = parquetMetadata(bytes)
    const file = {
      byteLength: bytes.byteLength,
      slice: (start: number, end?: number): ArrayBuffer => {
        const slice = bytes.subarray(start, end)
        return slice.buffer.slice(
          slice.byteOffset,
          slice.byteOffset + slice.byteLength
        ) as ArrayBuffer
      }
    }
    const rowLimit = Math.min(Number(metadata.num_rows), MAX_EXPORT_ROWS_PER_TABLE)
    const rows = (await parquetReadObjects({
      file,
      metadata,
      rowFormat: 'object',
      rowStart: 0,
      rowEnd: rowLimit
    })) as DatabaseRow[]
    return {
      tables: [
        {
          name: 'ParquetData',
          columns: doc.tables[0]?.columns.map((c) => c.name) ?? [],
          rows
        }
      ],
      truncated: Number(metadata.num_rows) > MAX_EXPORT_ROWS_PER_TABLE
    }
  }

  const doc = await openAccessDatabase(filePath)
  const bytes = await readFile(filePath)
  const reader = new MDBReader(bytes)
  let truncated = false
  const tables = doc.tables.map((tableMeta) => {
    const table = reader.getTable(tableMeta.name)
    const data = table.getData({
      rowOffset: 0,
      rowLimit: MAX_EXPORT_ROWS_PER_TABLE + 1
    }) as DatabaseRow[]
    if (data.length > MAX_EXPORT_ROWS_PER_TABLE) {
      truncated = true
      data.pop()
    }
    return {
      name: tableMeta.name,
      columns: tableMeta.columns.map((c) => c.name),
      rows: data
    }
  })
  return { tables, truncated }
}

export const databaseExporter: ExporterPlugin = {
  id: 'database-exporter',

  getTargets(sourceFile: FileInfo): ExportTargetOption[] {
    const ext = normalizeSourceExtension(sourceFile)
    if (!DATABASE_EXTENSIONS.has(ext)) return []

    return [
      {
        targetFormat: 'xlsx',
        label: 'Excel Çalışma Kitabı (.xlsx)',
        category: 'spreadsheet',
        extensions: ['xlsx'],
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        engine: 'builtin',
        lossless: true,
        description: 'Her veritabanı tablosunu ayrı Excel sayfası olarak dışa aktarır.'
      },
      {
        targetFormat: 'json',
        label: 'JSON Veri (.json)',
        category: 'data',
        extensions: ['json'],
        mimeType: 'application/json',
        engine: 'builtin',
        lossless: true,
        description: 'Tüm tabloları ve satırları yapılandırılmış JSON olarak aktarır.'
      },
      {
        targetFormat: 'csv',
        label: 'CSV Tablo (.csv)',
        category: 'spreadsheet',
        extensions: ['csv'],
        mimeType: 'text/csv',
        engine: 'builtin',
        lossless: false,
        description: 'Ana veritabanı tablosunu UTF-8 CSV olarak aktarır.'
      },
      {
        targetFormat: 'tsv',
        label: 'TSV Tablo (.tsv)',
        category: 'spreadsheet',
        extensions: ['tsv'],
        mimeType: 'text/tab-separated-values',
        engine: 'builtin',
        lossless: false,
        description: 'Ana veritabanı tablosunu TSV olarak aktarır.'
      },
      {
        targetFormat: 'sql',
        label: 'SQL Dökümü (.sql)',
        category: 'data',
        extensions: ['sql'],
        mimeType: 'application/sql',
        engine: 'builtin',
        lossless: true,
        description: 'CREATE TABLE ve INSERT INTO ifadeleriyle taşınabilir SQL betiği üretir.'
      }
    ]
  },

  canConvert(sourceFile: FileInfo, targetFormat: string): boolean {
    const ext = normalizeSourceExtension(sourceFile)
    if (!DATABASE_EXTENSIONS.has(ext)) return false
    return ['xlsx', 'json', 'csv', 'tsv', 'sql'].includes(targetFormat.toLowerCase())
  },

  async convert(context: ExportExecutionContext): Promise<void> {
    const sourceExt = normalizeSourceExtension(context.sourceFile)
    const fmt = context.targetFormat.toLowerCase()

    await atomicConvertToFile(context.sourcePath, context.outputPath, fmt, async (tempPath) => {
      context.onProgress?.(20, 'Veritabanı tabloları okunuyor…')
      const { tables, truncated } = await readAllTablesForExport(context.sourcePath, sourceExt)
      if (truncated) {
        context.warnings.push(`Tablo satır sayısı ${MAX_EXPORT_ROWS_PER_TABLE} sınırında kesildi.`)
      }
      context.onProgress?.(70, 'Hedef dosya yazılıyor…')

      if (fmt === 'xlsx') {
        const wb = XLSX.utils.book_new()
        for (const table of tables) {
          const ws = XLSX.utils.json_to_sheet(table.rows, { header: table.columns })
          XLSX.utils.book_append_sheet(wb, ws, table.name.slice(0, 31) || 'Table1')
        }
        await writeFile(tempPath, Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })))
      } else if (fmt === 'json') {
        const result = Object.fromEntries(tables.map((t) => [t.name, t.rows]))
        await writeFile(tempPath, `${JSON.stringify(result, null, 2)}\n`, 'utf8')
      } else if (fmt === 'csv' || fmt === 'tsv') {
        const primary = tables[0]
        if (!primary) throw new Error('Dışa aktarılacak tablo bulunamadı.')
        const ws = XLSX.utils.json_to_sheet(primary.rows, { header: primary.columns })
        const csv = XLSX.utils.sheet_to_csv(ws, {
          FS: fmt === 'tsv' ? '\t' : (context.options.delimiter ?? ',')
        })
        await writeFile(tempPath, csv, 'utf8')
      } else if (fmt === 'sql') {
        const statements: string[] = ['BEGIN TRANSACTION;']
        for (const table of tables) {
          const colsDef = table.columns.map((c) => `${sqlIdent(c)} TEXT`).join(', ')
          statements.push(`CREATE TABLE IF NOT EXISTS ${sqlIdent(table.name)} (${colsDef});`)
          const colList = table.columns.map((c) => sqlIdent(c)).join(', ')
          for (const row of table.rows) {
            const values = table.columns.map((c) => sqlLiteral(row[c])).join(', ')
            statements.push(`INSERT INTO ${sqlIdent(table.name)} (${colList}) VALUES (${values});`)
          }
        }
        statements.push('COMMIT;')
        await writeFile(tempPath, `${statements.join('\n')}\n`, 'utf8')
      } else {
        throw new TypeError(`Desteklenmeyen veritabanı hedef formatı: ${fmt}`)
      }
      context.onProgress?.(95)
    })
  }
}
