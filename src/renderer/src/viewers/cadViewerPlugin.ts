import { createElement } from 'react'
import type { CadDocument, FileInfo, Viewer, ViewerContent } from '../../../shared/types'
import { CadViewerView } from './CadViewer'
import { parseDxfDocument } from './dxfParser'

const cadExtensions = new Set(['dxf', 'dwg', 'stp', 'step', 'igs', 'iges', 'brep'])
const MAX_DXF_TEXT_BYTES = 20 * 1024 * 1024

export const CadViewer: Viewer = {
  id: 'cad',
  displayName: 'CadViewer',
  canHandle(file: FileInfo) {
    const ext = file.extension.toLowerCase()
    if (
      file.detectionSource === 'magic' &&
      (file.detectedFormat === 'dwg' ||
        file.detectedFormat === 'step' ||
        file.detectedFormat === 'dxf')
    ) {
      return 100
    }
    return cadExtensions.has(ext) ? 60 : 0
  },
  maxBytes: () => MAX_DXF_TEXT_BYTES,
  async loadContent(file): Promise<ViewerContent> {
    if (file.extension.toLowerCase() === 'dxf') {
      const text = await window.api.readTextFile(file.path, MAX_DXF_TEXT_BYTES)
      return { kind: 'cad-dxf', dxf: parseDxfDocument(text) }
    }
    return window.api.openCad(file.path)
  },
  render(file: FileInfo, content: ViewerContent) {
    if (!isCadContent(content)) return null
    return createElement(CadViewerView, {
      key: `${file.path}:${file.size}`,
      file,
      content
    })
  }
}

function isCadContent(content: ViewerContent): content is CadDocument {
  return (
    typeof content === 'object' &&
    content !== null &&
    'kind' in content &&
    (content.kind === 'cad' || content.kind === 'cad-dxf')
  )
}
