import { useMemo, useState } from 'react'
import type { FileInfo, SaveFileResult, ViewerContent } from '../../../shared/types'
import { buildSandboxedHtmlPreview } from './richTextUtils'
import { useEditableTextDocument } from './useEditableDocument'

export function HtmlPreviewViewerView({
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
  const srcDoc = useMemo(() => buildSandboxedHtmlPreview(doc.draftText), [doc.draftText])

  return (
    <section className="file-viewer html-preview-viewer" aria-label={`${file.name} HTML önizleme`}>
      <div className="rich-viewer-toolbar">
        {!doc.editing && (
          <button type="button" onClick={() => setShowSource((prev) => !prev)}>
            {showSource ? 'Önizleme' : 'Kaynağı göster'}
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
            data-testid="html-editor"
            aria-label="HTML düzenleyici"
            value={doc.draftText}
            onChange={(event) => doc.setDraftText(event.target.value)}
          />
          <iframe
            className="office-document-frame"
            data-testid="html-sandbox-frame"
            title={`${file.name} güvenli HTML önizleme`}
            sandbox=""
            srcDoc={srcDoc}
          />
        </div>
      ) : showSource ? (
        <pre className="rich-source-view" data-testid="html-source">
          {doc.draftText}
        </pre>
      ) : (
        <iframe
          className="office-document-frame"
          data-testid="html-sandbox-frame"
          title={`${file.name} güvenli HTML önizleme`}
          sandbox=""
          srcDoc={srcDoc}
        />
      )}
    </section>
  )
}
