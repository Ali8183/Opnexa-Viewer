import { createElement } from 'react'
import type { FileInfo, LegacyDocument, Viewer, ViewerContent } from '../../../shared/types'
import { LegacyFormatView } from './LegacyFormatView'

export const HarViewer: Viewer = {
  id: 'har',
  displayName: 'HarViewer',
  canHandle(file: FileInfo) {
    return file.extension.toLowerCase() === 'har' ? 60 : 0
  },
  maxBytes: () => 0,
  async loadContent(file): Promise<ViewerContent> {
    return window.api.openLegacy(file.path)
  },
  render(file, content) {
    if (
      typeof content !== 'object' ||
      content === null ||
      !('kind' in content) ||
      content.kind !== 'legacy' ||
      content.subKind !== 'har'
    ) {
      return null
    }
    return createElement(LegacyFormatView, {
      key: `${file.path}:${file.size}`,
      file,
      document: content as LegacyDocument
    })
  }
}
