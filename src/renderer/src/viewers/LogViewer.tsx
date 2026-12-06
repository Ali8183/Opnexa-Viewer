import { useMemo, useState } from 'react'
import type { FileInfo } from '../../../shared/types'
import { type LogLevel, parseLogLines } from './richTextUtils'

export function LogViewerView({ file, text }: { file: FileInfo; text: string }): React.JSX.Element {
  const [levelFilter, setLevelFilter] = useState<'all' | LogLevel>('all')
  const [search, setSearch] = useState('')
  const lines = useMemo(() => parseLogLines(text), [text])
  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    return lines.filter((line) => {
      if (levelFilter !== 'all' && line.level !== levelFilter) return false
      if (query && !line.text.toLocaleLowerCase().includes(query)) return false
      return true
    })
  }, [levelFilter, lines, search])

  return (
    <section className="file-viewer log-viewer" aria-label={`${file.name} günlük görünümü`}>
      <div className="rich-viewer-toolbar">
        <select
          aria-label="Günlük seviyesi filtresi"
          value={levelFilter}
          onChange={(event) => setLevelFilter(event.target.value as 'all' | LogLevel)}
        >
          <option value="all">Tümü ({lines.length})</option>
          <option value="error">ERROR</option>
          <option value="warn">WARN</option>
          <option value="info">INFO</option>
          <option value="debug">DEBUG</option>
        </select>
        <input
          type="search"
          aria-label="Günlük içinde ara"
          placeholder="Satır ara…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      <div className="log-lines" data-testid="log-lines">
        {filtered.map((entry) => (
          <div key={entry.lineNumber} className={`log-line log-${entry.level}`}>
            <span className="log-ln">{entry.lineNumber}</span>
            <span className="log-text">{entry.text}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
