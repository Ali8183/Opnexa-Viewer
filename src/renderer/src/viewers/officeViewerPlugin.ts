import { createElement } from 'react'
import type { FileInfo, Viewer } from '../../../shared/types'
import { OfficeViewerView } from './OfficeViewer'

const officeExtensions = new Set([
  'doc',
  'dot',
  'docx',
  'docm',
  'dotx',
  'rtf',
  'odt',
  'ods',
  'odp',
  'odg',
  'ppt',
  'pps',
  'pptx',
  'pptm',
  'xls',
  'xlt',
  'xlsx',
  'xlsm',
  'xlsb',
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
