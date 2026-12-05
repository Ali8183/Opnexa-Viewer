import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { openParquetDatabase, openSqliteDatabase, readSqliteDatabasePage } from './database'

describe('read-only database viewing', () => {
  let directory = ''
  let databasePath = ''

  afterEach(async () => {
    if (directory) await rm(directory, { recursive: true, force: true })
    directory = ''
  })

  it('lists SQLite schema and reads paged rows without allowing writes', async () => {
    directory = await mkdtemp(join(tmpdir(), 'database-viewer-'))
    databasePath = join(directory, 'sample.sqlite')
    const database = new DatabaseSync(databasePath)
    database.exec(
      "CREATE TABLE records (id INTEGER PRIMARY KEY, label TEXT); INSERT INTO records VALUES (1, 'Türkçe kayıt'), (2, 'second');"
    )
    database.close()

    const document = openSqliteDatabase(databasePath)
    expect(document.tables[0]).toMatchObject({
      name: 'records',
      rowCount: 2,
      columns: [
        { name: 'id', type: 'INTEGER' },
        { name: 'label', type: 'TEXT' }
      ]
    })
    expect(document.previewRows[0]).toEqual({ id: 1, label: 'Türkçe kayıt' })
    const readOnlyDatabase = new DatabaseSync(databasePath, { readOnly: true })
    expect(() => readOnlyDatabase.exec('DELETE FROM records')).toThrow()
    readOnlyDatabase.close()
    expect(readSqliteDatabasePage(databasePath, 'records', 0, 'Türkçe')).toMatchObject({
      totalRows: 1,
      rows: [{ id: 1, label: 'Türkçe kayıt' }]
    })
  })

  it('rejects invalid table names and unsafe paging parameters', async () => {
    directory = await mkdtemp(join(tmpdir(), 'database-viewer-'))
    databasePath = join(directory, 'sample.db')
    const database = new DatabaseSync(databasePath)
    database.exec('CREATE TABLE records (id INTEGER);')
    database.close()

    expect(() =>
      readSqliteDatabasePage(databasePath, 'records"; DROP TABLE records;--', 0, '')
    ).toThrow(/bulunamadı/)
    expect(() => readSqliteDatabasePage(databasePath, 'records', -1, '')).toThrow(/geçersiz/)
  })

  it('rejects a malformed SQLite file with an actionable error', async () => {
    directory = await mkdtemp(join(tmpdir(), 'database-viewer-'))
    databasePath = join(directory, 'broken.db')
    await writeFile(databasePath, 'not a sqlite database')
    expect(() => openSqliteDatabase(databasePath)).toThrow(/SQLite veritabanı okunamadı/)
  })

  it('reads Parquet schema and initial rows', async () => {
    directory = await mkdtemp(join(tmpdir(), 'database-viewer-'))
    databasePath = join(directory, 'sample.parquet')
    const { parquetWriteBuffer } = await import('hyparquet-writer')
    const parquet = parquetWriteBuffer({
      codec: 'UNCOMPRESSED',
      columnData: [
        { name: 'id', type: 'INT32', data: Int32Array.from([1, 2]) },
        { name: 'label', type: 'STRING', data: ['first', 'second'] }
      ]
    })
    await writeFile(databasePath, new Uint8Array(parquet))

    const document = await openParquetDatabase(databasePath)
    expect(document.tables[0].columns.map((column) => column.name)).toEqual(['id', 'label'])
    expect(document.previewRows).toHaveLength(2)
    expect(document.totalRows).toBe(2)
  })
})
