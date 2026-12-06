import { createElement } from 'react'
import type { FileInfo, PstDocument, Viewer, ViewerContent } from '../../../shared/types'
import { PstViewerView } from './PstViewer'

const pstExtensions = new Set(['pst', 'ost'])

export const PstViewer: Viewer = {
  id: 'pst',
  displayName: 'PstViewer',
  canHandle(file: FileInfo) {
    if (file.detectionSource === 'magic' && file.detectedFormat === 'pst') return 100
    return pstExtensions.has(file.extension.toLowerCase()) ? 75 : 0
  },
  maxBytes: () => 0,
  async loadContent(file): Promise<ViewerContent> {
    return window.api.openPst(file.path)
  },
  render(file: FileInfo, content: ViewerContent) {
    if (!isPstDocument(content)) return null
    return createElement(PstViewerView, {
      key: `${file.path}:${file.size}`,
      file,
      document: content
    })
  }
}

function isPstDocument(content: ViewerContent): content is PstDocument {
  return (
    typeof content === 'object' && content !== null && 'kind' in content && content.kind === 'pst'
  )
}
