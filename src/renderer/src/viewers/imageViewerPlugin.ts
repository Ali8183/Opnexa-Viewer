import { createElement } from 'react'
import type { FileInfo, Viewer } from '../../../shared/types'
import { ImageConversionViewer, ImageViewerView } from './ImageViewer'

const imageExtensions = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'bmp',
  'ico',
  'svg',
  'avif',
  'tif',
  'tiff',
  'heic',
  'heif',
  'jxl',
  'psd',
  'dng',
  'tga',
  'exr',
  'cr2',
  'nef',
  'arw',
  'orf',
  'rw2'
])
const conversionExtensions = new Set([
  'tif',
  'tiff',
  'heic',
  'heif',
  'jxl',
  'psd',
  'dng',
  'tga',
  'exr',
  'cr2',
  'nef',
  'arw',
  'orf',
  'rw2'
])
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
  maxBytes: (file) => (conversionExtensions.has(file.extension.toLowerCase()) ? 0 : file.size),
  render(file: FileInfo, content) {
    if (!(content instanceof Uint8Array)) return null
    if (conversionExtensions.has(file.extension.toLowerCase()) && content.length === 0) {
      return createElement(ImageConversionViewer, { file })
    }
    return createElement(ImageViewerView, { file, content })
  }
}
