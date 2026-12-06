import { createElement } from 'react'
import type { FileInfo, Viewer, ViewerContent, ViewerRenderContext } from '../../../shared/types'
import { PostScriptViewerView } from './PostScriptViewer'

const postScriptExtensions = new Set(['eps', 'ps', 'ai'])

export const PostScriptViewer: Viewer = {
  id: 'postscript',
  displayName: 'PostScriptViewer',
  canHandle(file: FileInfo) {
    const extension = file.extension.toLowerCase()
    if (!postScriptExtensions.has(extension)) return 0
    if (file.detectedFormat === 'pdf' && file.detectionSource === 'magic') return 0
    if (file.detectedFormat === 'ps' || file.detectedFormat === 'eps') return 95
    return 75
  },
  maxBytes: () => 0,
  render(file: FileInfo, _content: ViewerContent, context?: ViewerRenderContext) {
    return createElement(PostScriptViewerView, { file, context, key: file.path })
  }
}
