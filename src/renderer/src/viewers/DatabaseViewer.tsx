import { useEffect, useState } from 'react'
import type { JSX } from 'react'
import type { DatabaseDocument, DatabasePage, DatabaseRow } from '../../../shared/types'

function displayCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

export function DatabaseViewerView({
  document,
  path
}: {
  document: DatabaseDocument
  path: string
}): JSX.Element {
  const [tableName, setTableName] = useState(document.selectedTable)
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const [rows, setRows] = useState<DatabaseRow[]>(document.previewRows)
  const [totalRows, setTotalRows] = useState(document.totalRows)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (document.format === 'parquet') return
    let active = true
    void window.api
      .readDatabasePage(path, tableName, page, search)
      .then((result: DatabasePage) => {
        if (!active) return
        setRows(result.rows)
        setTotalRows(result.totalRows)
        setError(null)
      })
      .catch((cause: unknown) => {
        if (active)
          setError(cause instanceof Error ? cause.message : 'Veritabanı sayfası okunamadı.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [document, path, tableName, page, search])

  const table = document.tables.find((candidate) => candidate.name === tableName)
  const columns = table?.columns ?? []
  const pageCount = Math.max(1, Math.ceil(totalRows / 100))

  return (
    <section className="file-viewer database-viewer" aria-label="Veritabanı görüntüleyici">
      <header className="database-toolbar">
        <label>
          Tablo
          <select
            aria-label="Veritabanı tablosu"
            value={tableName}
            onChange={(event) => {
              setLoading(true)
              setError(null)
              setTableName(event.target.value)
              setPage(0)
            }}
            disabled={document.format === 'parquet'}
          >
            {document.tables.map((candidate) => (
              <option key={candidate.name} value={candidate.name}>
                {candidate.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Ara
          <input
            aria-label="Veritabanında ara"
            type="search"
            maxLength={200}
            value={search}
            onChange={(event) => {
              setLoading(true)
              setError(null)
              setSearch(event.target.value)
              setPage(0)
            }}
          />
        </label>
        <span data-testid="database-row-count">{totalRows} satır</span>
      </header>
      <p className="database-read-only">
        Salt okunur · SQL çalıştırma devre dışı · {document.format}
      </p>
      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">Satırlar yükleniyor…</p>}
      <div className="database-table-scroll">
        <table aria-label={`${tableName} tablosu`} data-testid="database-table">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.name} scope="col" title={column.type}>
                  {column.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={`${page}-${rowIndex}`}>
                {columns.map((column) => (
                  <td key={column.name}>{displayCell(row[column.name])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && !loading && <p>Bu tablo için satır bulunamadı.</p>}
      </div>
      <nav className="database-pagination" aria-label="Veritabanı sayfaları">
        <button type="button" disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>
          Önceki
        </button>
        <span>
          Sayfa {page + 1} / {pageCount}
        </span>
        <button
          type="button"
          disabled={page + 1 >= pageCount || loading || document.format === 'parquet'}
          onClick={() => setPage(page + 1)}
        >
          Sonraki
        </button>
      </nav>
    </section>
  )
}
