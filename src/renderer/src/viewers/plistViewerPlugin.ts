import { createElement } from 'react'
import type { FileInfo, LegacyDocument, Viewer, ViewerContent } from '../../../shared/types'
import { LegacyFormatView } from './LegacyFormatView'

export const PlistViewer: Viewer = {
  id: 'plist',
  displayName: 'PlistViewer',
  canHandle(file: FileInfo) {
    const ext = file.extension.toLowerCase()
    if (file.detectionSource === 'magic' && file.detectedFormat === 'bplist') return 100
    if (ext === 'plist' && file.detectionSource === 'magic' && file.detectedFormat === 'xml') {
      return 100
    }
    return ext === 'plist' ? 60 : 0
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
      content.subKind !== 'plist'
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
