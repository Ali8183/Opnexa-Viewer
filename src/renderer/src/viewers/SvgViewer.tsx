import { useCallback, useMemo, useState } from 'react'
import type { FileInfo, SaveFileResult, ViewerContent } from '../../../shared/types'
import { ImageViewerView } from './ImageViewer'
import { useEditableTextDocument } from './useEditableDocument'

export function SvgViewerView({
  file,
  content,
  onDirtyChange,
  onFileSaved
}: {
  file: FileInfo
  content: Uint8Array
  onDirtyChange?: (dirty: boolean) => void
  onFileSaved?: (result: SaveFileResult, updatedContent?: ViewerContent) => void
}): React.JSX.Element {
  const [tab, setTab] = useState<'image' | 'source'>('image')
  const decodedInitial = useMemo(() => new TextDecoder('utf-8').decode(content), [content])
  const encodeOnSave = useCallback((text: string) => new TextEncoder().encode(text), [])
  const doc = useEditableTextDocument({
    file,
    initialText: decodedInitial,
    encodeOnSave,
    onDirtyChange,
    onFileSaved
  })
  const draftBytes = useMemo(() => new TextEncoder().encode(doc.draftText), [doc.draftText])

  return (
    <section className="file-viewer svg-viewer" aria-label={`${file.name} SVG görüntüleyici`}>
      <div className="rich-viewer-toolbar">
        {!doc.editing && (
          <>
            <button type="button" aria-pressed={tab === 'image'} onClick={() => setTab('image')}>
              Görsel
            </button>
            <button type="button" aria-pressed={tab === 'source'} onClick={() => setTab('source')}>
              Kaynak
            </button>
          </>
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
      {doc.editing ? (
        <div className="editor-split-pane">
          <textarea
            className="editor-textarea"
            data-testid="svg-editor"
            aria-label="SVG düzenleyici"
            value={doc.draftText}
            onChange={(event) => doc.setDraftText(event.target.value)}
          />
          <ImageViewerView file={{ ...file, mimeType: 'image/svg+xml' }} content={draftBytes} />
        </div>
      ) : tab === 'image' ? (
        <ImageViewerView file={{ ...file, mimeType: 'image/svg+xml' }} content={draftBytes} />
      ) : (
        <pre className="rich-source-view" data-testid="svg-source">
          {doc.draftText}
        </pre>
      )}
    </section>
  )
}
