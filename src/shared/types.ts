import type { ReactNode } from 'react'
import type { Feature, Geometry } from 'geojson'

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
  geoJsonFeatureCollection?: boolean
  shapefileArchive?: boolean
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

export interface DatabaseColumn {
  name: string
  type: string
}

export type DatabaseCell = string | number | boolean | null
export type DatabaseRow = Record<string, DatabaseCell>

export interface DatabaseTable {
  name: string
  columns: DatabaseColumn[]
  rowCount: number
}

export interface DatabaseDocument {
  kind: 'database'
  format: 'sqlite' | 'parquet'
  tables: DatabaseTable[]
  selectedTable: string
  previewRows: DatabaseRow[]
  totalRows: number
}

export interface DatabasePage {
  rows: DatabaseRow[]
  page: number
  pageSize: number
  totalRows: number
}

export interface GISDocument {
  kind: 'gis'
  sourceFormat: string
  features: Feature<Geometry | null>[]
  bounds: [number, number, number, number] | null
  crs: string | null
  truncated: boolean
}

export interface ModelReadProgress {
  jobId: string
  percent: number
}

export type SpreadsheetCell = string | number | boolean | null

export interface SpreadsheetSheet {
  name: string
  rows: SpreadsheetCell[][]
  truncated: boolean
}

export interface OfficeSlide {
  number: number
  text: string[]
  notes: string[]
}

export interface OptionalComponentStatus {
  id: 'libreoffice'
  name: string
  version: string
  sizeBytes: number
  installed: boolean
}

export interface ComponentDownloadProgress {
  jobId: string
  componentId: 'libreoffice'
  percent: number
}

export type OfficePreview =
  | { kind: 'docx'; html: string }
  | { kind: 'workbook'; sheets: SpreadsheetSheet[]; truncated: boolean }
  | { kind: 'pptx'; slides: OfficeSlide[]; truncated: boolean }
  | { kind: 'pdf'; content: Uint8Array }
  | {
      kind: 'requires-component'
      component: Pick<OptionalComponentStatus, 'id' | 'name' | 'sizeBytes'>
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

export type ViewerContent =
  Uint8Array | string | ArchiveListing | EbookDocument | ComicBook | DatabaseDocument | GISDocument

export interface ViewerRenderContext {
  updateFileInfo?(changes: Partial<FileInfo>): void
  openAsHex?(): void
  openAsText?(): void
}

export interface ViewerLoadContext {
  onProgress?(percent: number): void
}

export interface Viewer {
  id: string
  displayName: string
  canHandle(file: FileInfo): number
  maxBytes(file: FileInfo): number
  render(file: FileInfo, content: ViewerContent, context?: ViewerRenderContext): ReactNode
  loadContent?(file: FileInfo, context?: ViewerLoadContext): Promise<ViewerContent>
}
