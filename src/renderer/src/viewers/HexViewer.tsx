import { createElement } from 'react'
import type { FileInfo, Viewer, ViewerContent, ViewerRenderContext } from '../../../shared/types'
import { HexAnalysisView } from './HexAnalysisView'

export const HexViewer: Viewer = {
  id: 'hex',
  displayName: 'HexViewer',
  canHandle: () => 1,
  maxBytes: () => 64 * 1024,
  render(file: FileInfo, content: ViewerContent, context?: ViewerRenderContext) {
    if (!(content instanceof Uint8Array)) {
      return createElement('p', { role: 'alert' }, 'İçerik hex görünümü için uygun değil.')
    }

    return createElement(HexAnalysisView, {
      key: `${file.path}:${file.size}`,
      file,
      initialBytes: content,
      defaultMinLength: context?.settings?.defaultStringsMinLength,
      onDirtyChange: context?.onDirtyChange,
      onFileSaved: context?.onFileSaved
    })
  }
}
