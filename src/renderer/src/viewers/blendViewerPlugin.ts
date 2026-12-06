import { createElement } from 'react'
import type { BlendDocument, FileInfo, Viewer, ViewerContent } from '../../../shared/types'
import { BlendViewerView } from './BlendViewer'

export const BlendViewer: Viewer = {
  id: 'blend',
  displayName: 'BlendViewer',
  canHandle(file: FileInfo) {
    if (file.detectionSource === 'magic' && file.detectedFormat === 'blend') return 105
    if (file.extension.toLowerCase() === 'blend') {
      // Sıkıştırılmış .blend dosyaları (gz/zst) ArchiveViewer (100) yerine BlendViewer açmalıdır
      return 105
    }
    return 0
  },
  maxBytes: () => 0,
  async loadContent(file): Promise<ViewerContent> {
    return window.api.openBlend(file.path)
  },
  render(file: FileInfo, content: ViewerContent) {
    if (!isBlendDocument(content)) return null
    return createElement(BlendViewerView, {
      key: `${file.path}:${file.size}`,
      file,
      document: content
    })
  }
}

function isBlendDocument(content: ViewerContent): content is BlendDocument {
  return (
    typeof content === 'object' && content !== null && 'kind' in content && content.kind === 'blend'
  )
}
