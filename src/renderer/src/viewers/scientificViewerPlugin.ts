import { createElement } from 'react'
import type { FileInfo, ScientificDocument, Viewer, ViewerContent } from '../../../shared/types'
import { ScientificViewerView } from './ScientificViewer'

const scientificExtensions = new Set([
  'h5',
  'hdf5',
  'hdf',
  'nc',
  'cdf',
  'fits',
  'fit',
  'fts',
  'dcm',
  'dicom',
  'npy',
  'npz',
  'pkl',
  'pickle',
  'mat'
])

const scientificMagicFormats = new Set(['hdf5', 'netcdf', 'fits', 'dcm', 'npy', 'mat'])

export const ScientificViewer: Viewer = {
  id: 'scientific',
  displayName: 'ScientificViewer',
  canHandle(file: FileInfo) {
    const ext = file.extension.toLowerCase()
    if (file.detectionSource === 'magic') {
      if (file.detectedFormat && scientificMagicFormats.has(file.detectedFormat)) return 95
      if (file.detectedFormat === 'zip' && ext === 'npz') return 100
    }
    return scientificExtensions.has(ext) ? 60 : 0
  },
  maxBytes: () => 0,
  async loadContent(file): Promise<ViewerContent> {
    return window.api.openScientific(file.path)
  },
  render(file: FileInfo, content: ViewerContent, context) {
    if (!isScientificDocument(content)) return null
    return createElement(ScientificViewerView, {
      key: `${file.path}:${file.size}`,
      file,
      document: content,
      context
    })
  }
}

function isScientificDocument(content: ViewerContent): content is ScientificDocument {
  return (
    typeof content === 'object' &&
    content !== null &&
    'kind' in content &&
    content.kind === 'scientific'
  )
}
