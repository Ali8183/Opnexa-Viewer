import { useMemo, useState } from 'react'
import type { FileInfo } from '../../../shared/types'
import { buildSandboxedHtmlPreview } from './richTextUtils'

export function HtmlPreviewViewerView({
  file,
  text
}: {
  file: FileInfo
  text: string
}): React.JSX.Element {
  const [showSource, setShowSource] = useState(false)
  const srcDoc = useMemo(() => buildSandboxedHtmlPreview(text), [text])

  return (
    <section className="file-viewer html-preview-viewer" aria-label={`${file.name} HTML önizleme`}>
      <div className="rich-viewer-toolbar">
        <button type="button" onClick={() => setShowSource((prev) => !prev)}>
          {showSource ? 'Önizleme' : 'Kaynağı göster'}
        </button>
      </div>
      {showSource ? (
        <pre className="rich-source-view" data-testid="html-source">
          {text}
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
