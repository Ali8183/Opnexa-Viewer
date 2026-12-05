import { createElement } from 'react'
import type { DiskImageDocument, FileInfo, Viewer, ViewerContent } from '../../../shared/types'
import { DiskImageViewerView } from './DiskImageViewer'

const diskImageExtensions = new Set([
  'iso',
  'img',
  'vhd',
  'vhdx',
  'vmdk',
  'dmg',
  'wim',
  'squashfs',
  'cab',
  'msi',
  'deb',
  'rpm'
])

const diskImageMagicFormats = new Set([
  'iso',
  'cab',
  'deb',
  'rpm',
  'dmg',
  'wim',
  'squashfs',
  'vhdx',
  'vmdk'
])

export const DiskImageViewer: Viewer = {
  id: 'disk-image',
  displayName: 'DiskImageViewer',
  canHandle(file: FileInfo) {
    const extension = file.extension.toLowerCase()
    if (file.detectionSource === 'magic') {
      if (file.detectedFormat && diskImageMagicFormats.has(file.detectedFormat)) return 95
      if (file.detectedFormat === 'cfb' && extension === 'msi') return 95
    }
    return diskImageExtensions.has(extension) ? 60 : 0
  },
  maxBytes: () => 0,
  async loadContent(file): Promise<ViewerContent> {
    return window.api.openDiskImage(file.path)
  },
  render(file: FileInfo, content: ViewerContent) {
    if (!isDiskImageDocument(content)) return null
    return createElement(DiskImageViewerView, {
      key: `${file.path}:${file.size}`,
      file,
      document: content
    })
  }
}

function isDiskImageDocument(content: ViewerContent): content is DiskImageDocument {
  return (
    typeof content === 'object' &&
    content !== null &&
    'kind' in content &&
    content.kind === 'disk-image'
  )
}
