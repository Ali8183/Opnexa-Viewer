import { createElement } from 'react'
import type { FileInfo, Viewer, ViewerRenderContext } from '../../../shared/types'
import { ImageConversionViewer, ImageViewerView } from './ImageViewer'

const imageExtensions = new Set([
  'png',
  'jpg',
  'jpeg',
  'jpe',
  'jfif',
  'gif',
  'webp',
  'bmp',
  'ico',
  'cur',
  'svg',
  'avif',
  'dib',
  'j2k',
  'jng',
  'jp2',
  'jpf',
  'jpx',
  'mng',
  'tif',
  'tiff',
  'heic',
  'heif',
  'jxl',
  'psd',
  'psb',
  'dng',
  'tga',
  'exr',
  'hdr',
  'dds',
  'pcx',
  'xcf',
  'eps',
  'ai',
  'cr3',
  'raf',
  'pef',
  'srw',
  'ras',
  'sgi',
  'wbmp',
  'xbm',
  'xpm',
  'pfm',
  'cr2',
  'nef',
  'nrw',
  'arw',
  'srf',
  'sr2',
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
  'psb',
  'dng',
  'hdr',
  'dds',
  'tga',
  'exr',
  'pcx',
  'xcf',
  'j2k',
  'jng',
  'jp2',
  'jpf',
  'jpx',
  'mng',
  'ras',
  'sgi',
  'wbmp',
  'xbm',
  'xpm',
  'pfm',
  'eps',
  'ai',
  'cr3',
  'raf',
  'pef',
  'srw',
  'cr2',
  'nef',
  'nrw',
  'arw',
  'srf',
  'sr2',
  'orf',
  'rw2'
])
const EXTENSION_SCORE = 60

export const ImageViewer: Viewer = {
  id: 'image',
  displayName: 'ImageViewer',
  canHandle(file) {
    if (file.mimeType?.toLowerCase() === 'image/vnd.dwg') return 0
    if (file.mimeType?.startsWith('image/')) {
      return file.detectionSource === 'magic' ? 100 : EXTENSION_SCORE
    }
    if (file.detectionSource === 'magic') return 0
    return imageExtensions.has(file.extension.toLowerCase()) ? EXTENSION_SCORE : 0
  },
  maxBytes: (file) => (conversionExtensions.has(file.extension.toLowerCase()) ? 0 : file.size),
  render(file: FileInfo, content, context?: ViewerRenderContext) {
    if (!(content instanceof Uint8Array)) return null
    if (conversionExtensions.has(file.extension.toLowerCase()) && content.length === 0) {
      return createElement(ImageConversionViewer, {
        file,
        context,
        onFileInfoChange: context?.updateFileInfo
      })
    }
    return createElement(ImageViewerView, {
      key: file.path,
      file,
      content,
      initialScale: context?.viewState?.zoom,
      onScaleChange: (zoom) => context?.onViewStateChange?.({ zoom }),
      onDirtyChange: context?.onDirtyChange,
      onFileSaved: context?.onFileSaved
    })
  }
}
