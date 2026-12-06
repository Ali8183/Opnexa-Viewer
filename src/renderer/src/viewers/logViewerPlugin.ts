import { createElement } from 'react'
import type { FileInfo, Viewer, ViewerContent } from '../../../shared/types'
import { LogViewerView } from './LogViewer'

export const LogViewer: Viewer = {
  id: 'log',
  displayName: 'LogViewer',
  canHandle(file: FileInfo) {
    if (file.extension.toLowerCase() !== 'log') return 0
    if (file.detectionSource === 'magic' && file.mimeType && !file.mimeType.startsWith('text/')) {
      return 0
    }
    return 98
  },
  maxBytes: () => 5 * 1024 * 1024,
  render(file, content: ViewerContent) {
    const text =
      typeof content === 'string' ? content : new TextDecoder('utf-8').decode(content as Uint8Array)
    return createElement(LogViewerView, { file, text, key: file.path })
  }
}
