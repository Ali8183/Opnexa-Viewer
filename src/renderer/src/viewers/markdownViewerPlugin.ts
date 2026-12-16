import { createElement } from 'react'
import type { FileInfo, Viewer, ViewerContent, ViewerRenderContext } from '../../../shared/types'
import { MarkdownViewerView } from './MarkdownViewer'

const markdownExtensions = new Set(['md', 'markdown'])

export const MarkdownViewer: Viewer = {
  id: 'markdown',
  displayName: 'MarkdownViewer',
  canHandle(file: FileInfo) {
    if (!markdownExtensions.has(file.extension.toLowerCase())) return 0
    if (file.detectionSource === 'magic' && file.mimeType && !file.mimeType.startsWith('text/')) {
      return 0
    }
    return 98
  },
  maxBytes: () => 5 * 1024 * 1024,
  render(file, content: ViewerContent, context?: ViewerRenderContext) {
    const text =
      typeof content === 'string' ? content : new TextDecoder('utf-8').decode(content as Uint8Array)
    return createElement(MarkdownViewerView, {
      file,
      text,
      key: file.path,
      onDirtyChange: context?.onDirtyChange,
      onFileSaved: context?.onFileSaved
    })
  }
}
