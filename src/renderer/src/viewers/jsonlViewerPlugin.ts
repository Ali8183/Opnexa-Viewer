import { createElement } from 'react'
import type { FileInfo, LegacyDocument, Viewer, ViewerContent } from '../../../shared/types'
import { LegacyFormatView } from './LegacyFormatView'

export const JsonlViewer: Viewer = {
  id: 'jsonl',
  displayName: 'JsonlViewer',
  canHandle(file: FileInfo) {
    const ext = file.extension.toLowerCase()
    return ext === 'jsonl' || ext === 'ndjson' ? 60 : 0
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
      content.subKind !== 'jsonl'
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
