import { createElement } from 'react'
import type { FileInfo, Viewer } from '../../../shared/types'
import { ImageViewerView } from './ImageViewer'

const imageExtensions = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'ico', 'svg', 'avif'])
const EXTENSION_SCORE = 60

export const ImageViewer: Viewer = {
  id: 'image',
  displayName: 'ImageViewer',
  canHandle(file) {
    if (file.mimeType?.startsWith('image/')) {
      return file.detectionSource === 'magic' ? 100 : EXTENSION_SCORE
    }
    if (file.detectionSource === 'magic') return 0
    return imageExtensions.has(file.extension.toLowerCase()) ? EXTENSION_SCORE : 0
  },
  maxBytes: (file) => file.size,
  render(file: FileInfo, content) {
    if (!(content instanceof Uint8Array)) return null
    return createElement(ImageViewerView, { file, content })
  }
}
