import { createElement } from 'react'
import type { FileInfo, LegacyDocument, Viewer, ViewerContent } from '../../../shared/types'
import { LegacyFormatView } from './LegacyFormatView'

export const CalendarContactViewer: Viewer = {
  id: 'calendar-contact',
  displayName: 'CalendarContactViewer',
  canHandle(file: FileInfo) {
    const ext = file.extension.toLowerCase()
    if (ext !== 'ics' && ext !== 'vcf') return 0
    if (
      file.detectionSource === 'magic' &&
      (file.detectedFormat === 'ics' ||
        file.detectedFormat === 'vcf' ||
        file.mimeType === 'text/calendar' ||
        file.mimeType === 'text/vcard')
    ) {
      return 100
    }
    return 60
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
      (content.subKind !== 'calendar' && content.subKind !== 'contact')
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
