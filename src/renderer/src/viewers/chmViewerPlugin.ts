import { createElement } from 'react'
import type { ChmDocument, FileInfo, Viewer, ViewerContent } from '../../../shared/types'
import { ChmViewerView } from './ChmViewer'

export const ChmViewer: Viewer = {
  id: 'chm',
  displayName: 'ChmViewer',
  canHandle(file: FileInfo) {
    if (file.detectionSource === 'magic' && file.detectedFormat === 'chm') return 100
    return file.extension.toLowerCase() === 'chm' ? 75 : 0
  },
  maxBytes: () => 0,
  async loadContent(file): Promise<ViewerContent> {
    return window.api.openChm(file.path)
  },
  render(file: FileInfo, content: ViewerContent) {
    if (!isChmDocument(content)) return null
    return createElement(ChmViewerView, {
      key: `${file.path}:${file.size}`,
      file,
      document: content
    })
  }
}

function isChmDocument(content: ViewerContent): content is ChmDocument {
  return (
    typeof content === 'object' && content !== null && 'kind' in content && content.kind === 'chm'
  )
}
