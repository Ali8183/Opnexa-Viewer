import { useMemo, useState } from 'react'
import type { FileInfo, SaveFileResult, ViewerContent } from '../../../shared/types'
import { joinNotebookLines, parseNotebookCells, renderSafeMarkdownHtml } from './richTextUtils'
import { useEditableTextDocument } from './useEditableDocument'

interface MutableNotebookCell {
  cell_type?: string
  metadata?: Record<string, unknown>
  execution_count?: number | null
  outputs?: unknown[]
  source?: string[] | string
  [key: string]: unknown
}

function serializeUpdatedNotebook(rawSource: string, updatedCells: MutableNotebookCell[]): string {
  try {
    const parsed = JSON.parse(rawSource) as Record<string, unknown>
    return `${JSON.stringify({ ...parsed, cells: updatedCells }, null, 2)}\n`
  } catch {
    return `${JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: {}, cells: updatedCells }, null, 2)}\n`
  }
}

export function NotebookViewerView({
  file,
  text,
  onDirtyChange,
  onFileSaved
}: {
  file: FileInfo
  text: string
  onDirtyChange?: (dirty: boolean) => void
  onFileSaved?: (result: SaveFileResult, updatedContent?: ViewerContent) => void
}): React.JSX.Element {
  const [showSource, setShowSource] = useState(false)
  const doc = useEditableTextDocument({
    file,
    initialText: text,
    onDirtyChange,
    onFileSaved
  })
  const parsed = useMemo(() => parseNotebookCells(doc.draftText), [doc.draftText])

  if (parsed.error && !doc.editing) {
    return (
      <section className="file-viewer" role="alert">
        <p className="error-message">{parsed.error}</p>
      </section>
    )
  }

  const updateCells = (updater: (cells: MutableNotebookCell[]) => MutableNotebookCell[]): void => {
    try {
      const json = JSON.parse(doc.draftText) as { cells?: MutableNotebookCell[] }
      const current = Array.isArray(json.cells) ? [...json.cells] : []
      doc.setDraftText(serializeUpdatedNotebook(doc.draftText, updater(current)))
    } catch {
      // Geçersiz ham JSON durumunda kullanıcı kaynak/revert üzerinden düzeltebilir
    }
  }

  return (
    <section
      className="file-viewer notebook-viewer"
      aria-label={`${file.name} Jupyter Notebook görünümü`}
    >
      <div className="rich-viewer-toolbar">
        {!doc.editing && (
          <button type="button" onClick={() => setShowSource((prev) => !prev)}>
            {showSource ? 'Hücre görünümü' : 'Kaynağı göster'}
          </button>
        )}
        <button
          type="button"
          data-testid="toggle-edit-btn"
          aria-pressed={doc.editing}
          onClick={() => {
            doc.setEditing((prev) => !prev)
            doc.setSavedFeedback(false)
          }}
        >
          {doc.editing ? 'Salt Okunur' : 'Düzenle'}
        </button>
        {doc.editing && (
          <>
            <button
              type="button"
              data-testid="notebook-add-code"
              onClick={() =>
                updateCells((cells) => [
                  ...cells,
                  {
                    cell_type: 'code',
                    execution_count: null,
                    metadata: {},
                    outputs: [],
                    source: []
                  }
                ])
              }
            >
              + Kod Hücresi
            </button>
            <button
              type="button"
              data-testid="notebook-add-markdown"
              onClick={() =>
                updateCells((cells) => [
                  ...cells,
                  { cell_type: 'markdown', metadata: {}, source: ['# Yeni Başlık'] }
                ])
              }
            >
              + Markdown Hücresi
            </button>
            <button
              type="button"
              className="primary-btn"
              data-testid="save-file-btn"
              disabled={!doc.dirty || doc.saving}
              onClick={() => void doc.performSave()}
            >
              {doc.saving ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
            <button
              type="button"
              data-testid="save-as-btn"
              disabled={doc.saving}
              onClick={() => void doc.handleSaveAs()}
            >
              Farklı Kaydet
            </button>
            <button
              type="button"
              data-testid="revert-file-btn"
              disabled={!doc.dirty || doc.saving}
              onClick={doc.handleRevert}
            >
              Geri Al
            </button>
          </>
        )}
        {doc.savedFeedback && (
          <span className="editor-status-text is-saved" data-testid="save-success-status">
            Kaydedildi
          </span>
        )}
        {doc.saveError && (
          <span className="editor-status-text is-invalid" role="alert">
            {doc.saveError}
          </span>
        )}
      </div>
      {!doc.editing && showSource ? (
        <pre className="rich-source-view">{doc.draftText}</pre>
      ) : (
        <div className="notebook-cells">
          {parsed.cells.map((cell, index) => {
            const cellSource = joinNotebookLines(cell.source)
            const type = cell.cell_type ?? 'code'
            if (doc.editing) {
              return (
                <article key={index} className="notebook-cell notebook-cell-code">
                  <header className="notebook-cell-meta">
                    <span>
                      Hücre {index + 1} ({type})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateCells((cells) =>
                          cells.map((c, idx) =>
                            idx === index
                              ? { ...c, cell_type: type === 'code' ? 'markdown' : 'code' }
                              : c
                          )
                        )
                      }
                    >
                      {type === 'code' ? 'Markdown yap' : 'Kod yap'}
                    </button>
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() =>
                        updateCells((cells) => {
                          if (index <= 0) return cells
                          const copy = [...cells]
                          ;[copy[index - 1], copy[index]] = [copy[index], copy[index - 1]]
                          return copy
                        })
                      }
                    >
                      Yukarı
                    </button>
                    <button
                      type="button"
                      disabled={index >= parsed.cells.length - 1}
                      onClick={() =>
                        updateCells((cells) => {
                          if (index >= cells.length - 1) return cells
                          const copy = [...cells]
                          ;[copy[index], copy[index + 1]] = [copy[index + 1], copy[index]]
                          return copy
                        })
                      }
                    >
                      Aşağı
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateCells((cells) => cells.filter((_c, idx) => idx !== index))
                      }
                    >
                      Hücreyi Sil
                    </button>
                  </header>
                  <textarea
                    className="editor-textarea"
                    style={{ minHeight: 100 }}
                    data-testid={`notebook-cell-editor-${index}`}
                    aria-label={`Hücre ${index + 1} içeriği`}
                    value={cellSource}
                    onChange={(event) => {
                      const nextLines = event.target.value
                        .split('\n')
                        .map((line, lineIdx, arr) =>
                          lineIdx < arr.length - 1 ? `${line}\n` : line
                        )
                      updateCells((cells) =>
                        cells.map((c, idx) => (idx === index ? { ...c, source: nextLines } : c))
                      )
                    }}
                  />
                </article>
              )
            }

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
