import { createElement } from 'react'
import type { FileInfo, LegacyDocument, Viewer, ViewerContent } from '../../../shared/types'
import { LegacyFormatView } from './LegacyFormatView'

const certExtensions = new Set(['pem', 'crt', 'cer', 'der'])

export const CertificateViewer: Viewer = {
  id: 'certificate',
  displayName: 'CertificateViewer',
  canHandle(file: FileInfo) {
    const ext = file.extension.toLowerCase()
    if (file.detectionSource === 'magic' && file.detectedFormat === 'pem') return 95
    return certExtensions.has(ext) ? 60 : 0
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
      content.subKind !== 'certificate'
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
