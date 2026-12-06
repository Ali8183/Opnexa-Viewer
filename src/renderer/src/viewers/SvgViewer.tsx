import { useState } from 'react'
import type { FileInfo } from '../../../shared/types'
import { ImageViewerView } from './ImageViewer'

export function SvgViewerView({
  file,
  content
}: {
  file: FileInfo
  content: Uint8Array
}): React.JSX.Element {
  const [tab, setTab] = useState<'image' | 'source'>('image')
  const sourceText = new TextDecoder('utf-8').decode(content)

  return (
    <section className="file-viewer svg-viewer" aria-label={`${file.name} SVG görüntüleyici`}>
      <div className="rich-viewer-toolbar">
        <button type="button" aria-pressed={tab === 'image'} onClick={() => setTab('image')}>
          Görsel
        </button>
        <button type="button" aria-pressed={tab === 'source'} onClick={() => setTab('source')}>
          Kaynak
        </button>
      </div>
      {tab === 'image' ? (
        <ImageViewerView file={{ ...file, mimeType: 'image/svg+xml' }} content={content} />
      ) : (
        <pre className="rich-source-view" data-testid="svg-source">
          {sourceText}
        </pre>
      )}
    </section>
  )
}
