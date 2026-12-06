import { useMemo, useState } from 'react'
import type { FileInfo } from '../../../shared/types'
import { renderSafeMarkdownHtml } from './richTextUtils'

export function MarkdownViewerView({
  file,
  text
}: {
  file: FileInfo
  text: string
}): React.JSX.Element {
  const [showSource, setShowSource] = useState(false)
  const sanitizedHtml = useMemo(() => renderSafeMarkdownHtml(text), [text])

  return (
    <section className="file-viewer markdown-viewer" aria-label={`${file.name} Markdown önizleme`}>
      <div className="rich-viewer-toolbar">
        <button type="button" onClick={() => setShowSource((prev) => !prev)}>
          {showSource ? 'Önizleme' : 'Kaynağı göster'}
        </button>
      </div>
      {showSource ? (
        <pre className="rich-source-view" data-testid="markdown-source">
          {text}
        </pre>
      ) : (
        <article
          className="markdown-body"
          data-testid="markdown-preview"
          dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
        />
      )}
    </section>
  )
}
