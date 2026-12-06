import { createElement } from 'react'
import type { FileInfo, LegacyDocument, Viewer, ViewerContent } from '../../../shared/types'
import { LegacyFormatView } from './LegacyFormatView'

const shortcutExtensions = new Set(['reg', 'lnk', 'url', 'desktop'])

export const ShortcutConfigViewer: Viewer = {
  id: 'shortcut-config',
  displayName: 'ShortcutConfigViewer',
  canHandle(file: FileInfo) {
    const ext = file.extension.toLowerCase()
    if (file.detectionSource === 'magic' && file.detectedFormat === 'lnk') return 95
    return shortcutExtensions.has(ext) ? 60 : 0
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
      (content.subKind !== 'registry' && content.subKind !== 'shortcut')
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
