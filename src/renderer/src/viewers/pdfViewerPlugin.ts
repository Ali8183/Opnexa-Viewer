import { createElement } from 'react'
import type { Viewer, ViewerContent } from '../../../shared/types'
import { PdfViewerView } from './PdfViewer'

export const PdfViewer: Viewer = {
  id: 'pdf',
  displayName: 'PdfViewer',
  canHandle(file) {
    if (file.detectedFormat === 'pdf' && file.detectionSource === 'magic') return 100
    if (file.extension.toLowerCase() === 'pdf') return 60
    return 0
  },
  maxBytes: (file) => file.size,
  render(file, content: ViewerContent) {
    if (!(content instanceof Uint8Array)) return null
    return createElement(PdfViewerView, { file, content, key: file.path })
  }
}
