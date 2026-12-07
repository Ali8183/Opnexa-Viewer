import { createElement } from 'react'
import type { ComicBook, EbookDocument, FileInfo, Viewer } from '../../../shared/types'
import { EbookViewerView } from './EbookViewer'

const ebookExtensions = new Set(['epub', 'mobi', 'azw', 'azw3', 'kf8', 'fb2', 'cbz', 'cbr'])

function isEbookContent(content: unknown): content is EbookDocument | ComicBook {
  return (
    typeof content === 'object' &&
    content !== null &&
    'kind' in content &&
    (content.kind === 'ebook' || content.kind === 'comic')
  )
}

export const EbookViewer: Viewer = {
  id: 'ebook',
  displayName: 'EbookViewer',
  canHandle(file) {
    const extension = file.extension.toLowerCase()
    if (!ebookExtensions.has(extension)) return 0
    if (
      (extension === 'epub' && file.detectedFormat === 'zip') ||
      (extension === 'cbz' && file.detectedFormat === 'zip') ||
      (extension === 'cbr' && file.mimeType === 'application/vnd.rar') ||
      (file.detectionSource === 'magic' && file.detectedFormat === 'xml')
    ) {
      return 100
    }
    return file.detectionSource === 'magic' && file.detectedFormat !== 'unknown' ? 90 : 60
  },
  maxBytes: () => 0,
  render(file: FileInfo, content) {
    if (!isEbookContent(content)) return null
    return createElement(EbookViewerView, { file, content })
  }
}
