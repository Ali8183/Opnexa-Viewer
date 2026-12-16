import { createElement } from 'react'
import type { FileInfo, Viewer, ViewerContent, ViewerRenderContext } from '../../../shared/types'
import { HtmlPreviewViewerView } from './HtmlPreviewViewer'

const htmlExtensions = new Set(['html', 'htm'])

export const HtmlPreviewViewer: Viewer = {
  id: 'html-preview',
  displayName: 'HtmlPreviewViewer',
  canHandle(file: FileInfo) {
    if (!htmlExtensions.has(file.extension.toLowerCase())) return 0
    if (file.detectionSource === 'magic' && file.mimeType && !file.mimeType.startsWith('text/')) {
      return 0
    }
    return 98
  },
  maxBytes: () => 5 * 1024 * 1024,
  render(file, content: ViewerContent, context?: ViewerRenderContext) {
    const text =
      typeof content === 'string' ? content : new TextDecoder('utf-8').decode(content as Uint8Array)
    return createElement(HtmlPreviewViewerView, {
      file,
      text,
      key: file.path,
      onDirtyChange: context?.onDirtyChange,
      onFileSaved: context?.onFileSaved
    })
  }
}
