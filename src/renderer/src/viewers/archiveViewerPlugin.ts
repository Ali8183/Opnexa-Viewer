import { createElement } from 'react'
import type { ArchiveListing, FileInfo, Viewer } from '../../../shared/types'
import { ArchiveViewerView } from './ArchiveViewer'

const archiveExtensions = new Set([
  'zip',
  'tar',
  'tgz',
  'gz',
  'bz2',
  'tbz2',
  'xz',
  'txz',
  'zst',
  'lz4',
  'arj',
  'lzh',
  'msix',
  'appx',
  '7z',
  'rar'
])
const specialArchiveExtensions = new Set(['epub', 'cbz', 'cbr', 'kmz', '3mf', 'jar', 'war', 'apk'])

export const ArchiveViewer: Viewer = {
  id: 'archive',
  displayName: 'ArchiveViewer',
  canHandle(file) {
    if (specialArchiveExtensions.has(file.extension.toLowerCase()) || file.shapefileArchive) {
      return 0
    }
    if (
      file.mimeType === 'application/zip' ||
      file.mimeType === 'application/x-7z-compressed' ||
      file.mimeType === 'application/vnd.rar'
    ) {
      return file.detectionSource === 'magic' ? 100 : 60
    }
    if (/\.tar\.gz$/i.test(file.name)) return 60
    if (file.detectionSource === 'magic') return 0
    return archiveExtensions.has(file.extension.toLowerCase()) ? 60 : 0
  },
  maxBytes: () => 0,
  render(file: FileInfo, content) {
    if (!isArchiveListing(content)) return null
    return createElement(ArchiveViewerView, { file, listing: content })
  }
}

function isArchiveListing(content: unknown): content is ArchiveListing {
  return (
    typeof content === 'object' &&
    content !== null &&
    'entries' in content &&
    Array.isArray(content.entries)
  )
}
