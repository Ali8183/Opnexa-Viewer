import { createElement } from 'react'
import type { FileInfo, Viewer } from '../../../shared/types'
import { FontViewerView } from './FontViewer'

const fontExtensions = new Set(['ttf', 'otf', 'woff', 'woff2', 'ttc'])

export const FontViewer: Viewer = {
  id: 'font',
  displayName: 'FontViewer',
  canHandle(file) {
    const extension = file.extension.toLowerCase()
    if (!fontExtensions.has(extension)) return 0
    if (file.mimeType?.startsWith('font/')) return 95
    if (file.detectionSource === 'magic' && file.detectedFormat?.includes('font')) return 95
    return 60
  },
  maxBytes: (file) => Math.min(file.size, 50 * 1024 * 1024),
  render(file: FileInfo, content) {
    if (!(content instanceof Uint8Array)) return null
    return createElement(FontViewerView, { file, content })
  }
}
