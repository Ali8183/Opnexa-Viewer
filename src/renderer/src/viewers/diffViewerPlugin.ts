import { createElement } from 'react'
import type { FileInfo, Viewer, ViewerContent } from '../../../shared/types'
import { DiffViewerView } from './DiffViewer'

const diffExtensions = new Set(['diff', 'patch'])

export const DiffViewer: Viewer = {
  id: 'diff',
  displayName: 'DiffViewer',
  canHandle(file: FileInfo) {
    if (!diffExtensions.has(file.extension.toLowerCase())) return 0
    if (file.detectionSource === 'magic' && file.mimeType && !file.mimeType.startsWith('text/')) {
      return 0
    }
    return 98
  },
  maxBytes: () => 5 * 1024 * 1024,
  render(file, content: ViewerContent) {
    const text =
      typeof content === 'string' ? content : new TextDecoder('utf-8').decode(content as Uint8Array)
    return createElement(DiffViewerView, { file, text, key: file.path })
  }
}
