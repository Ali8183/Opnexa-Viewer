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

export interface MetadataItem {
  key: string
  value: string
}

export interface MetadataGroup {
  name: string
  items: MetadataItem[]
}

export interface MediaStreamInfo {
  type: string
  codec: string | null
  width: number | null
  height: number | null
  bitrate: number | null
  sampleRate: number | null
  channels: number | null
}

export interface MediaProbeInfo {
  durationSeconds: number | null
  bitrate: number | null
  streams: MediaStreamInfo[]
}

export interface ConversionProgress {
  jobId: string
  percent: number
}

export interface ConvertedMedia {
  mediaUrl: string
  outputFormat: 'mp3' | 'mp4'
}

export type ToolId = 'ffmpeg' | 'ffprobe' | 'exiftool' | '7z'

export interface ToolStatusSummary {
  id: ToolId
  name: string
  installed: boolean
  version: string | null
  error?: string
}

export type ViewerContent = Uint8Array | string | ArchiveListing

export interface Viewer {
  id: string
  displayName: string
  canHandle(file: FileInfo): number
  maxBytes(file: FileInfo): number
  render(file: FileInfo, content: ViewerContent): ReactNode
}
