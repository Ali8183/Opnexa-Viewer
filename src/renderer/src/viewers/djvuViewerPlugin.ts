import { createElement } from 'react'
import type { FileInfo, Viewer, ViewerContent, ViewerRenderContext } from '../../../shared/types'
import { DjvuViewerView } from './DjvuViewer'

const MAX_DJVU_BYTES = 100 * 1024 * 1024
const DJVU_CHUNK_TYPES = new Set(['DJVU', 'DJVM', 'PM44', 'BM44', 'THUM'])

function isValidDjvuHeader(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 16) return false
  const magic = String.fromCharCode(...bytes.subarray(0, 8))
  if (magic !== 'AT&TFORM') return false
  const chunk = String.fromCharCode(...bytes.subarray(12, 16))
  return DJVU_CHUNK_TYPES.has(chunk)
}

export const DjvuViewer: Viewer = {
  id: 'djvu',
  displayName: 'DjvuViewer',
  canHandle(file: FileInfo) {
    if (file.detectionSource === 'magic' && file.detectedFormat === 'djvu') return 110
    const ext = file.extension.toLowerCase()
    return ext === 'djvu' || ext === 'djv' ? 80 : 0
  },
  maxBytes: () => MAX_DJVU_BYTES,
  async loadContent(file): Promise<ViewerContent> {
    if (file.size > MAX_DJVU_BYTES) {
      throw new RangeError('DjVu dosyası 100 MB okuma sınırını aşıyor.')
    }
    const bytes = await window.api.readFile(file.path, MAX_DJVU_BYTES)
    if (!isValidDjvuHeader(bytes)) {
      throw new Error('Geçersiz DjVu dosya başlığı: AT&TFORM DJVU/DJVM imzası bulunamadı.')
    }
    return bytes
  },
  render(file: FileInfo, content: ViewerContent, context?: ViewerRenderContext) {
    if (!(content instanceof Uint8Array)) return null
    return createElement(DjvuViewerView, {
      key: `${file.path}:${file.size}`,
      file,
      content,
      context
    })
  }
}
