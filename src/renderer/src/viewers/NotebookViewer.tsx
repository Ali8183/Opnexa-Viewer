import { useMemo, useState } from 'react'
import type { FileInfo } from '../../../shared/types'
import { joinNotebookLines, parseNotebookCells, renderSafeMarkdownHtml } from './richTextUtils'

export function NotebookViewerView({
  file,
  text
}: {
  file: FileInfo
  text: string
}): React.JSX.Element {
  const [showSource, setShowSource] = useState(false)
  const parsed = useMemo(() => parseNotebookCells(text), [text])

  if (parsed.error) {
    return (
      <section className="file-viewer" role="alert">
        <p className="error-message">{parsed.error}</p>
      </section>
    )
  }

  return (
    <section
      className="file-viewer notebook-viewer"
      aria-label={`${file.name} Jupyter Notebook görünümü`}
    >
      <div className="rich-viewer-toolbar">
        <button type="button" onClick={() => setShowSource((prev) => !prev)}>
          {showSource ? 'Hücre görünümü' : 'Kaynağı göster'}
        </button>
      </div>
      {showSource ? (
        <pre className="rich-source-view">{text}</pre>
      ) : (
        <div className="notebook-cells">
          {parsed.cells.map((cell, index) => {
            const cellSource = joinNotebookLines(cell.source)
            const type = cell.cell_type ?? 'code'
            if (type === 'markdown') {
              return (
                <article
                  key={index}
                  className="notebook-cell notebook-cell-md markdown-body"
                  dangerouslySetInnerHTML={{ __html: renderSafeMarkdownHtml(cellSource) }}
                />
              )
            }
            return (
              <article key={index} className="notebook-cell notebook-cell-code">
                <header className="notebook-cell-meta">
                  In [{cell.execution_count ?? ' '}]: ({type})
                </header>
                <pre className="notebook-code-source">{cellSource}</pre>
                {(cell.outputs ?? []).slice(0, 20).map((output, outIdx) => {
                  const textOut = joinNotebookLines(output.text ?? output.data?.['text/plain'])
                  const pngBase64 = output.data?.['image/png']
                    ? joinNotebookLines(output.data['image/png']).replace(/\s+/g, '')
                    : null
                  return (
                    <div key={outIdx} className="notebook-output">
                      {output.output_type === 'error' && (
                        <p className="error-message">
                          {output.ename}: {output.evalue}
                        </p>
                      )}
                      {textOut && <pre className="notebook-output-text">{textOut}</pre>}
                      {pngBase64 && /^[A-Za-z0-9+/=]+$/.test(pngBase64) && (
                        <img
                          src={`data:image/png;base64,${pngBase64}`}
                          alt={`Çıktı ${outIdx + 1}`}
                        />
                      )}
                    </div>
                  )
                })}
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
