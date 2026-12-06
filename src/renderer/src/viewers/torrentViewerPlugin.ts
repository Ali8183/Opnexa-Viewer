import { createElement } from 'react'
import type { FileInfo, LegacyDocument, Viewer, ViewerContent } from '../../../shared/types'
import { LegacyFormatView } from './LegacyFormatView'

function isLegacySubKind(content: ViewerContent, subKind: string): content is LegacyDocument {
  return (
    typeof content === 'object' &&
    content !== null &&
    'kind' in content &&
    content.kind === 'legacy' &&
    content.subKind === subKind
  )
}

export const TorrentViewer: Viewer = {
  id: 'torrent',
  displayName: 'TorrentViewer',
  canHandle(file: FileInfo) {
    if (file.detectionSource === 'magic' && file.detectedFormat === 'torrent') return 95
    return file.extension.toLowerCase() === 'torrent' ? 60 : 0
  },
  maxBytes: () => 0,
  async loadContent(file): Promise<ViewerContent> {
    return window.api.openLegacy(file.path)
  },
  render(file, content) {
    if (!isLegacySubKind(content, 'torrent')) return null
    return createElement(LegacyFormatView, {
      key: `${file.path}:${file.size}`,
      file,
      document: content
    })
  }
}
