import { createElement } from 'react'
import type { FileInfo, LegacyDocument, Viewer, ViewerContent } from '../../../shared/types'
import { LegacyFormatView } from './LegacyFormatView'

const subtitleExtensions = new Set(['srt', 'vtt', 'ass', 'ssa', 'sub'])

export const SubtitleViewer: Viewer = {
  id: 'subtitle',
  displayName: 'SubtitleViewer',
  canHandle(file: FileInfo) {
    const ext = file.extension.toLowerCase()
    if (!subtitleExtensions.has(ext)) return 0
    if (
      file.detectionSource === 'magic' &&
      (file.detectedFormat === 'vtt' || file.mimeType === 'text/vtt')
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
      content.subKind !== 'subtitle'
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
