import { createElement } from 'react'
import type { FileInfo, Viewer, ViewerContent, ViewerRenderContext } from '../../../shared/types'
import { NotebookViewerView } from './NotebookViewer'

export const NotebookViewer: Viewer = {
  id: 'notebook',
  displayName: 'NotebookViewer',
  canHandle(file: FileInfo) {
    if (file.extension.toLowerCase() !== 'ipynb') return 0
    return 98
  },
  maxBytes: () => 16 * 1024 * 1024,
  render(file, content: ViewerContent, context?: ViewerRenderContext) {
    const text =
      typeof content === 'string' ? content : new TextDecoder('utf-8').decode(content as Uint8Array)
    return createElement(NotebookViewerView, {
      file,
      text,
      key: file.path,
      onDirtyChange: context?.onDirtyChange,
      onFileSaved: context?.onFileSaved
    })
  }
}
