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
  previewSource?: 'embedded' | 'imagemagick'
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

export interface EbookChapter {
  id: string
  title: string
  html: string
}

export interface EbookDocument {
  kind: 'ebook'
  title: string
  chapters: EbookChapter[]
  tableOfContents: string[]
  truncated: boolean
}

export interface ComicPage {
  index: number
  name: string
}

export interface ComicBook {
  kind: 'comic'
  pages: ComicPage[]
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

export interface ImageConversionResult {
  content: Uint8Array
  pageCount: number
  pageIndex: number
  mimeType: 'image/png' | 'image/jpeg'
  previewSource?: 'embedded' | 'imagemagick'
}

export type ToolId = 'ffmpeg' | 'ffprobe' | 'exiftool' | '7z' | 'magick'

export interface ToolStatusSummary {
  id: ToolId
  name: string
  installed: boolean
  version: string | null
  error?: string
}

export type ViewerContent = Uint8Array | string | ArchiveListing | EbookDocument | ComicBook

export interface ViewerRenderContext {
  updateFileInfo?(changes: Partial<FileInfo>): void
}

export interface Viewer {
  id: string
  displayName: string
  canHandle(file: FileInfo): number
  maxBytes(file: FileInfo): number
  render(file: FileInfo, content: ViewerContent, context?: ViewerRenderContext): ReactNode
}
