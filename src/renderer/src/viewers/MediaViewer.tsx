import { useState } from 'react'
import type { FileInfo } from '../../../shared/types'

export function MediaViewerView({ file }: { file: FileInfo }): React.JSX.Element {
  const [unplayable, setUnplayable] = useState(false)
  const isVideo = file.mimeType?.startsWith('video/') ?? false
  const mediaProps = {
    src: file.mediaUrl,
    controls: true,
    preload: 'metadata' as const,
    onError: () => setUnplayable(true),
    onLoadedMetadata: () => setUnplayable(false),
    'data-testid': isVideo ? 'video-player' : 'audio-player'
  }

  return (
    <section className="file-viewer media-viewer">
      {isVideo ? <video {...mediaProps} /> : <audio {...mediaProps} />}
      {unplayable && (
        <p className="media-error" role="alert">
          Bu format doğrudan oynatılamıyor, dönüştürme gerekir.
        </p>
      )}
    </section>
  )
}
