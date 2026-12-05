import { createElement } from 'react'
import type { FileInfo, Viewer } from '../../../shared/types'
import { OfficeViewerView } from './OfficeViewer'

const officeExtensions = new Set([
  'doc',
  'docx',
  'rtf',
  'odt',
  'ods',
  'odp',
  'ppt',
  'pptx',
  'xls',
  'xlsx',
  'xlsm',
  'vsd',
  'pub',
  'wpd',
  'wps',
  'pages',
  'key',
  'numbers',
  'csv',
  'tsv'
])

export const OfficeViewer: Viewer = {
  id: 'office',
  displayName: 'OfficeViewer',
  canHandle(file: FileInfo) {
    const extension = file.extension.toLowerCase()
    if (!officeExtensions.has(extension)) return 0
    if (file.detectedFormat === 'zip' && file.detectionSource === 'magic') return 100
    if (file.detectionSource === 'magic' && file.detectedFormat === 'cfb') return 90
    return 60
  },
  maxBytes: () => 0,
  render(file, _content, context) {
    return createElement(OfficeViewerView, { file, context, key: file.path })
  }
}
