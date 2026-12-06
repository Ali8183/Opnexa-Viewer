import { createElement } from 'react'
import type { FileInfo, LegacyDocument, Viewer, ViewerContent } from '../../../shared/types'
import { LegacyFormatView } from './LegacyFormatView'

export const EmailViewer: Viewer = {
  id: 'email',
  displayName: 'EmailViewer',
  canHandle(file: FileInfo) {
    const ext = file.extension.toLowerCase()
    if (file.detectionSource === 'magic' && file.detectedFormat === 'cfb' && ext === 'msg') {
      return 95
    }
    if (ext === 'eml' || ext === 'msg') return 60
    return 0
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
      content.subKind !== 'email'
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
