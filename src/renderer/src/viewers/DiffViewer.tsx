import { useMemo, useState } from 'react'
import type { FileInfo } from '../../../shared/types'
import { classifyDiffLine, type ParsedDiffLine } from './richTextUtils'

export function DiffViewerView({
  file,
  text
}: {
  file: FileInfo
  text: string
}): React.JSX.Element {
  const [showRaw, setShowRaw] = useState(false)
  const lines = useMemo<ParsedDiffLine[]>(
    () =>
      text
        .split(/\r?\n/)
        .slice(0, 20_000)
        .map((line, index) => ({
          lineNumber: index + 1,
          kind: classifyDiffLine(line),
          text: line
        })),
    [text]
  )

  return (
    <section className="file-viewer diff-viewer" aria-label={`${file.name} diff görünümü`}>
      <div className="rich-viewer-toolbar">
        <button type="button" onClick={() => setShowRaw((prev) => !prev)}>
          {showRaw ? 'Renkli diff' : 'Kaynağı göster'}
        </button>
      </div>
      {showRaw ? (
        <pre className="rich-source-view">{text}</pre>
      ) : (
        <div className="diff-lines" data-testid="diff-lines">
          {lines.map((entry) => (
            <div key={entry.lineNumber} className={`diff-line diff-${entry.kind}`}>
              <span className="diff-ln">{entry.lineNumber}</span>
              <span className="diff-text">{entry.text}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
