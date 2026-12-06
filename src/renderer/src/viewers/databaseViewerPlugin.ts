import { createElement } from 'react'
import type { DatabaseDocument, FileInfo, Viewer, ViewerContent } from '../../../shared/types'
import { DatabaseViewerView } from './DatabaseViewer'

const sqliteExtensions = new Set([
  'db',
  'db3',
  'gpkg',
  'mbtiles',
  's3db',
  'sl3',
  'sqlite',
  'sqlite3'
])

export const DatabaseViewer: Viewer = {
  id: 'database',
  displayName: 'DatabaseViewer',
  canHandle(file) {
    if (
      file.detectionSource === 'magic' &&
      (file.detectedFormat === 'sqlite' ||
        file.detectedFormat === 'mdb' ||
        file.detectedFormat === 'accdb')
    ) {
      return 100
    }
    const ext = file.extension.toLowerCase()
    if (sqliteExtensions.has(ext) || ext === 'mdb' || ext === 'accdb') return 60
    if (ext === 'parquet') return 60
    return 0
  },
  maxBytes: () => 0,
  async loadContent(file): Promise<ViewerContent> {
    return window.api.openDatabase(file.path)
  },
  render(file: FileInfo, content: ViewerContent) {
    if (!isDatabaseDocument(content)) return null
    return createElement(DatabaseViewerView, {
      key: `${file.path}:${file.size}:${content.previewRows.length}`,
      document: content,
      path: file.path
    })
  }
}

function isDatabaseDocument(content: ViewerContent): content is DatabaseDocument {
  return (
    typeof content === 'object' &&
    content !== null &&
    'kind' in content &&
    content.kind === 'database'
  )
}
