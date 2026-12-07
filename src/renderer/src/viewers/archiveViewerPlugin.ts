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
const specialArchiveExtensions = new Set([
  'epub',
  'cbz',
  'cbr',
  'kmz',
  '3mf',
  'jar',
  'war',
  'apk',
  'npz'
])
const archiveMagicMimes = new Set([
  'application/zip',
  'application/x-7z-compressed',
  'application/vnd.rar',
  'application/x-tar',
  'application/gzip',
  'application/x-bzip2',
  'application/x-xz',
  'application/zstd',
  'application/x-lz4',
  'application/x-lzh-compressed',
  'application/x-arj'
])
const archiveMagicFormats = new Set([
  'zip',
  '7z',
  'rar',
  'tar',
  'gz',
  'bz2',
  'xz',
  'zst',
  'lz4',
  'arj',
  'lzh'
])

export const ArchiveViewer: Viewer = {
  id: 'archive',
  displayName: 'ArchiveViewer',
  canHandle(file) {
    const ext = file.extension.toLowerCase()
    if (specialArchiveExtensions.has(ext) || file.shapefileArchive) {
      return 0
    }
    if (
      (file.mimeType && archiveMagicMimes.has(file.mimeType.toLowerCase())) ||
      (file.detectedFormat && archiveMagicFormats.has(file.detectedFormat.toLowerCase()))
    ) {
      return file.detectionSource === 'magic' ? 100 : 60
    }
    if (/\.(tar\.gz|tgz|tar\.bz2|tbz2|tar\.xz|txz)$/i.test(file.name)) return 60
    if (file.detectionSource === 'magic') return 0
    return archiveExtensions.has(ext) ? 60 : 0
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
