import { createElement } from 'react'
import type { FileInfo, Viewer, ViewerContent, ViewerRenderContext } from '../../../shared/types'
import { SvgViewerView } from './SvgViewer'

export const SvgViewer: Viewer = {
  id: 'svg',
  displayName: 'SvgViewer',
  canHandle(file: FileInfo) {
    if (file.extension.toLowerCase() === 'svg') return 105
    if (file.mimeType === 'image/svg+xml') return 105
    return 0
  },
  maxBytes: () => 16 * 1024 * 1024,
  render(file, content: ViewerContent, context?: ViewerRenderContext) {
    if (!(content instanceof Uint8Array)) return null
    return createElement(SvgViewerView, {
      file,
      content,
      key: file.path,
      onDirtyChange: context?.onDirtyChange,
      onFileSaved: context?.onFileSaved
    })
  }
}
