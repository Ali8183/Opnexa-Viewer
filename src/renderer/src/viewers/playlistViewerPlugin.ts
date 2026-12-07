import { createElement } from 'react'
import type { FileInfo, LegacyDocument, Viewer, ViewerContent } from '../../../shared/types'
import { LegacyFormatView } from './LegacyFormatView'

const playlistExtensions = new Set(['m3u', 'm3u8', 'pls', 'xspf'])

export const PlaylistViewer: Viewer = {
  id: 'playlist',
  displayName: 'PlaylistViewer',
  canHandle(file: FileInfo) {
    const ext = file.extension.toLowerCase()
    if (!playlistExtensions.has(ext)) return 0
    if (
      file.detectionSource === 'magic' &&
      (file.detectedFormat === 'xml' ||
        file.mimeType === 'audio/x-mpegurl' ||
        file.mimeType === 'audio/x-scpls' ||
        file.mimeType === 'application/vnd.apple.mpegurl')
    ) {
      return 100
    }
    return 80
  },
  maxBytes: () => 0,
  async loadContent(file): Promise<ViewerContent> {
    return window.api.openLegacy(file.path)
  },
  render(file, content) {
    if (
      typeof content !== 'object' ||
      content === null ||
      !('kind' in content) ||
      content.kind !== 'legacy' ||
      content.subKind !== 'playlist'
    ) {
      return null
    }
    return createElement(LegacyFormatView, {
      key: `${file.path}:${file.size}`,
      file,
      document: content as LegacyDocument
    })
  }
}
