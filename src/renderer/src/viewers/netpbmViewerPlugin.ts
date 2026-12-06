import { Suspense, createElement, lazy } from 'react'
import type { FileInfo, Viewer, ViewerContent, ViewerRenderContext } from '../../../shared/types'

const LazyNetpbmViewerView = lazy(() =>
  import('./NetpbmViewer').then((module) => ({ default: module.NetpbmViewerView }))
)

const netpbmExtensions = new Set(['pbm', 'pgm', 'ppm'])
const MAX_NETPBM_BYTES = 16 * 1024 * 1024

export const NetpbmViewer: Viewer = {
  id: 'netpbm',
  displayName: 'NetpbmViewer',
  canHandle(file: FileInfo) {
    const ext = file.extension.toLowerCase()
    if (!netpbmExtensions.has(ext)) return 0
    return file.detectionSource === 'magic' ? 95 : 80
  },
  maxBytes: () => MAX_NETPBM_BYTES,
  render(file: FileInfo, content: ViewerContent, context?: ViewerRenderContext) {
    if (!(content instanceof Uint8Array)) return null
    return createElement(
      Suspense,
      {
        fallback: createElement(
          'p',
          { className: 'file-viewer', role: 'status' },
          'Görsel yükleniyor…'
        )
      },
      createElement(LazyNetpbmViewerView, {
        key: `${file.path}:${file.size}`,
        file,
        content,
        context
      })
    )
  }
}
