import type { ReactNode } from 'react'

export interface FileInfo {
  path: string
  name: string
  extension: string
  size: number
  mimeType?: string
  detectedFormat?: string
  detectionSource?: 'magic' | 'extension' | 'content' | 'unknown'
  mediaUrl?: string
}

export interface ArchiveEntry {
  name: string
  size: number
  modifiedAt: string | null
  isDirectory: boolean
}

export interface ArchiveListing {
  entries: ArchiveEntry[]
  truncated: boolean
}

export type ViewerContent = Uint8Array | string | ArchiveListing

export interface Viewer {
  id: string
  displayName: string
  canHandle(file: FileInfo): number
  maxBytes(file: FileInfo): number
  render(file: FileInfo, content: ViewerContent): ReactNode
}
