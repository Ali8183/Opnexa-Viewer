import { readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { parquetMetadata, parquetReadObjects, parquetSchema } from 'hyparquet'
import type {
  DatabaseCell,
  DatabaseDocument,
  DatabasePage,
  DatabaseRow,
  DatabaseTable
} from '../shared/types'

const PAGE_SIZE = 100
const MAX_PARQUET_BYTES = 100 * 1024 * 1024

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`
}

function normalizeCell(value: unknown): DatabaseCell {
  if (value === null || typeof value === 'string' || typeof value === 'number') return value
  if (typeof value === 'boolean') return value
  if (typeof value === 'bigint') return value.toString()
  if (value instanceof Uint8Array) return `[${value.byteLength} bytes]`
  return String(value)
}

function normalizeRows(rows: Array<Record<string, unknown>>): DatabaseRow[] {
  return rows.map((row) =>
    Object.fromEntries(Object.entries(row).map(([key, value]) => [key, normalizeCell(value)]))
  )
}

export function openSqliteDatabase(path: string): DatabaseDocument {
  const database = new DatabaseSync(path, { readOnly: true })
  try {
    database.exec('PRAGMA query_only = ON; PRAGMA trusted_schema = OFF;')
    const tableNames = database
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
      )
      .all() as Array<{ name: string }>
    if (tableNames.length === 0) throw new Error('Veritabanında görüntülenecek tablo yok.')

    const tables: DatabaseTable[] = tableNames.map(({ name }) => {
      const quotedName = quoteIdentifier(name)
      const columns = database.prepare(`PRAGMA table_info(${quotedName})`).all() as Array<{
        name: string
        type: string
      }>
      const count = database.prepare(`SELECT COUNT(*) AS count FROM ${quotedName}`).get() as {
        count: number | bigint
      }
      return {
        name,
        columns: columns.map((column) => ({ name: column.name, type: column.type || 'UNKNOWN' })),
        rowCount: Number(count.count)
      }
    })
    const selectedTable = tables[0]
    const initialPage = readSqlitePage(database, selectedTable, 0, '')
    return {
      kind: 'database',
      format: 'sqlite',
      tables,
      selectedTable: selectedTable.name,
      previewRows: initialPage.rows,
      totalRows: initialPage.totalRows
    }
  } catch (error) {
    throw new Error(
      `SQLite veritabanı okunamadı: ${error instanceof Error ? error.message : 'bilinmeyen hata'}`,
      { cause: error }
    )
  } finally {
    database.close()
  }
}

function readSqlitePage(
  database: DatabaseSync,
  table: DatabaseTable,
  page: number,
  rawSearch: string
): DatabasePage {
  const search = rawSearch.trim()
  const quotedName = quoteIdentifier(table.name)
  let whereClause = ''
  let searchParameters: string[] = []
  if (search) {
    whereClause = ` WHERE ${table.columns
      .map((column) => `CAST(${quoteIdentifier(column.name)} AS TEXT) LIKE ? ESCAPE '\\'`)
      .join(' OR ')}`
    const escapedSearch = search.replace(/[\\%_]/g, '\\$&')
    searchParameters = table.columns.map(() => `%${escapedSearch}%`)
  }
  const count = database
    .prepare(`SELECT COUNT(*) AS count FROM ${quotedName}${whereClause}`)
    .get(...searchParameters) as { count: number | bigint }
  const rows = database
    .prepare(`SELECT * FROM ${quotedName}${whereClause} LIMIT ? OFFSET ?`)
    .all(...searchParameters, PAGE_SIZE, page * PAGE_SIZE) as Array<Record<string, unknown>>
  return {
    rows: normalizeRows(rows),
    page,
    pageSize: PAGE_SIZE,
    totalRows: Number(count.count)
  }
}

export function readSqliteDatabasePage(
  path: string,
  tableName: unknown,
  rawPage: unknown,
  rawSearch: unknown
): DatabasePage {
  if (
    typeof tableName !== 'string' ||
    tableName.length === 0 ||
    tableName.length > 255 ||
    typeof rawPage !== 'number' ||
    !Number.isSafeInteger(rawPage) ||
    rawPage < 0 ||
    rawPage > 1_000_000 ||
    typeof rawSearch !== 'string' ||
    rawSearch.length > 200
  ) {
    throw new TypeError('Veritabanı sayfa isteği geçersiz.')
  }

  const database = new DatabaseSync(path, { readOnly: true })
  try {
    database.exec('PRAGMA query_only = ON; PRAGMA trusted_schema = OFF;')
    const table = database
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name = ?"
      )
      .get(tableName) as { name: string } | undefined
    if (!table) throw new Error('Seçilen veritabanı tablosu bulunamadı.')
    const columns = database
      .prepare(`PRAGMA table_info(${quoteIdentifier(table.name)})`)
      .all() as Array<{ name: string; type: string }>
    return readSqlitePage(
      database,
      {
        name: table.name,
        columns: columns.map((column) => ({ name: column.name, type: column.type || 'UNKNOWN' })),
        rowCount: 0
      },
      rawPage,
      rawSearch
    )
  } catch (error) {
    throw new Error(
      `SQLite sayfası okunamadı: ${error instanceof Error ? error.message : 'bilinmeyen hata'}`,
      { cause: error }
    )
  } finally {
    database.close()
  }
}

export async function openParquetDatabase(path: string): Promise<DatabaseDocument> {
  const bytes = await readFile(path)
  if (bytes.byteLength > MAX_PARQUET_BYTES) {
    throw new RangeError('Parquet dosyası 100 MB okuma sınırını aşıyor.')
  }
  try {
    const metadata = parquetMetadata(bytes)
    const schema = parquetSchema(metadata)
    const columns = schema.children.map((column) => ({
      name: column.element.name,
      type: column.element.logical_type?.type ?? column.element.type ?? 'UNKNOWN'
    }))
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
    const rows = await parquetReadObjects({
      file,
      metadata,
      rowFormat: 'object',
      rowStart: 0,
      rowEnd: PAGE_SIZE
    })
    const normalizedRows = normalizeRows(rows)
    const selectedTable = 'Parquet data'
    return {
      kind: 'database',
      format: 'parquet',
      tables: [{ name: selectedTable, columns, rowCount: Number(metadata.num_rows) }],
      selectedTable,
      previewRows: normalizedRows,
      totalRows: Number(metadata.num_rows)
    }
  } catch (error) {
    throw new Error(
      `Parquet dosyası okunamadı: ${error instanceof Error ? error.message : 'bilinmeyen hata'}`,
      { cause: error }
    )
  }
}
