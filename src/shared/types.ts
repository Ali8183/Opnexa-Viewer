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
  format: 'sqlite' | 'parquet' | 'access'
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

export type OptionalComponentId = 'libreoffice' | 'imagemagick' | 'ghostscript' | 'ffmpeg'

export interface OptionalComponentStatus {
  id: OptionalComponentId
  name: string
  version: string
  sizeBytes: number
  installed: boolean
  configured: boolean
}

export interface ComponentDownloadProgress {
  jobId: string
  componentId: OptionalComponentId
  percent: number
}

export type OfficePreview =
  | { kind: 'docx'; html: string }
  | { kind: 'workbook'; sheets: SpreadsheetSheet[]; truncated: boolean }
  | { kind: 'pptx'; slides: OfficeSlide[]; truncated: boolean }
  | { kind: 'pdf'; content: Uint8Array }
  | {
      kind: 'requires-component'
      component: Pick<OptionalComponentStatus, 'id' | 'name' | 'sizeBytes' | 'configured'>
    }

export type PostScriptPreview =
  | { kind: 'pdf'; content: Uint8Array }
  | {
      kind: 'requires-component'
      component: Pick<OptionalComponentStatus, 'id' | 'name' | 'sizeBytes' | 'configured'>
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

export interface ExecutableSection {
  name: string
  virtualAddress: string
  virtualSize: number
  rawSize: number
  entropy: number
  flags: string[]
}

export interface ExecutableImport {
  library: string
  symbol: string
}

export interface ExecutableExport {
  name: string
  ordinal?: number
  address?: string
}

export interface ExecutableResource {
  type: string
  name: string
  language: string
  size: number
}

export interface ExecutableDocument {
  kind: 'executable'
  format: 'PE' | 'ELF' | 'Mach-O' | 'WASM' | 'Java Class' | 'JAR' | 'DEX' | 'APK'
  architecture: string
  subsystem: string
  compileTime: string | null
  entryPoint: string | null
  isDotNet: boolean
  hasDigitalSignature: boolean
  signatureDetails: string | null
  packerHints: string[]
  sections: ExecutableSection[]
  imports: ExecutableImport[]
  importsTruncated: boolean
  exports: ExecutableExport[]
  exportsTruncated: boolean
  resources: ExecutableResource[]
  resourcesTruncated: boolean
  warnings: string[]
}

export interface PartitionEntry {
  index: number
  type: string
  bootable: boolean
  startLba: number
  sectorCount: number
  sizeBytes: number
  name?: string
}

export interface PartitionTableInfo {
  type: 'MBR' | 'GPT'
  diskGuid?: string
  entries: PartitionEntry[]
}

export interface FilesystemSignatureInfo {
  type: string
  offset: number
  label: string | null
  details: string | null
}

export interface DiskImageDocument {
  kind: 'disk-image'
  mode: 'listing' | 'header'
  format: string
  listing: ArchiveListing | null
  partitionTable: PartitionTableInfo | null
  filesystemSignature: FilesystemSignatureInfo | null
  fallbackReason: string | null
}

export interface FileChunkResult {
  offset: number
  totalSize: number
  bytes: Uint8Array
}

export interface FileSearchResult {
  found: boolean
  offset: number | null
}

export interface ExtractedString {
  offset: number
  encoding: 'ASCII' | 'UTF-16LE'
  value: string
}

export interface StringsExtractionResult {
  strings: ExtractedString[]
  truncated: boolean
  scannedBytes: number
}

export interface EntropyBlock {
  offset: number
  size: number
  entropy: number
  highEntropy: boolean
}

export interface EntropyAnalysisResult {
  blocks: EntropyBlock[]
  overallEntropy: number
  highEntropyBlockCount: number
  totalSize: number
}

export interface FileAnalysisMeta {
  size: number
  magicBytesHex: string
  createdAt: string | null
  modifiedAt: string | null
}

export interface FileHashesResult {
  md5: string
  sha1: string
  sha256: string
}

export interface HashProgress {
  jobId: string
  percent: number
}

export interface CadMetadataEntry {
  key: string
  value: string
}

export interface CadMeshPart {
  name: string
  color: [number, number, number] | null
  positions: Float32Array
  normals: Float32Array | null
  indices: Uint32Array | null
}

export interface CadMeshDocument {
  meshes: CadMeshPart[]
  triangleCount: number
}

export type CadDocument =
  | {
      kind: 'cad'
      format: 'DWG' | 'STEP' | 'IGES' | 'BREP'
      version: string | null
      notice: string | null
      fields: CadMetadataEntry[]
      metadataGroups: MetadataGroup[]
      thumbnailDataUrl: string | null
    }
  | {
      kind: 'cad-dxf'
      dxf: unknown
    }

export interface ScientificAttribute {
  name: string
  value: string
}

export interface ScientificTreeNode {
  path: string
  name: string
  nodeType: 'group' | 'dataset' | 'variable'
  shape: number[]
  dtype: string | null
  attributes: ScientificAttribute[]
  previewValues: Array<string | number | boolean | null>
  totalValues?: number
}

export interface FitsHeaderCard {
  key: string
  value: string
  comment: string
}

export interface FitsHduInfo {
  index: number
  name: string
  bitpix: number | null
  naxis: number[]
  cards: FitsHeaderCard[]
}

export interface FitsImagePreview {
  width: number
  height: number
  min: number
  max: number
  zMin: number
  zMax: number
  data: number[]
}

export interface DicomTagEntry {
  tag: string
  vr: string
  name: string
  value: string
  unmaskedValue?: string
  sensitive: boolean
}

export interface DicomImagePreview {
  width: number
  height: number
  samplesPerPixel: number
  pixels: Uint8Array
}

export interface NumpyArraySummary {
  name: string
  dtype: string
  shape: number[]
  fortranOrder: boolean
  previewValues: Array<string | number | boolean | null>
  totalElements: number
  warning?: string
}

export interface MatlabVariableSummary {
  name: string
  className: string
  dimensions: number[]
  previewValues: Array<string | number | boolean | null>
}

export type ScientificDocument =
  | {
      kind: 'scientific'
      format: 'HDF5' | 'NetCDF'
      version: string | null
      nodes: ScientificTreeNode[]
      truncated: boolean
      globalAttributes: ScientificAttribute[]
    }
  | {
      kind: 'scientific'
      format: 'FITS'
      hdus: FitsHduInfo[]
      image: FitsImagePreview | null
      truncated: boolean
    }
  | {
      kind: 'scientific'
      format: 'DICOM'
      tags: DicomTagEntry[]
      truncated: boolean
      hasSensitiveTags: boolean
      image: DicomImagePreview | null
    }
  | {
      kind: 'scientific'
      format: 'NumPy'
      arrays: NumpyArraySummary[]
      truncated: boolean
    }
  | {
      kind: 'scientific'
      format: 'Pickle'
      blocked: true
      blockReason: string
    }
  | {
      kind: 'scientific'
      format: 'MATLAB'
      version: string
      description: string | null
      variables: MatlabVariableSummary[]
      hdf5Nodes?: ScientificTreeNode[]
      truncated: boolean
    }

export interface LegacyKeyValue {
  key: string
  value: string
}

export interface LegacyTableData {
  columns: string[]
  rows: string[][]
  truncated?: boolean
}

export interface LegacyAttachment {
  filename: string
  mimeType: string
  size: number
}

export type LegacyDocument =
  | {
      kind: 'legacy'
      subKind:
        | 'torrent'
        | 'calendar'
        | 'contact'
        | 'plist'
        | 'registry'
        | 'shortcut'
        | 'certificate'
        | 'har'
        | 'jsonl'
        | 'subtitle'
        | 'playlist'
        | 'email-archive'
      title: string
      summary: LegacyKeyValue[]
      table?: LegacyTableData
      rawJson?: string
      warnings: string[]
    }
  | {
      kind: 'legacy'
      subKind: 'email'
      title: string
      headers: LegacyKeyValue[]
      textBody: string | null
      htmlBody: string | null
      attachments: LegacyAttachment[]
      warnings: string[]
    }

export interface ChmTocNode {
  title: string
  path: string | null
  children: ChmTocNode[]
}

export interface ChmDocument {
  kind: 'chm'
  title: string
  defaultPage: string | null
  toc: ChmTocNode[]
  pages: string[]
  truncated: boolean
  warnings: string[]
}

export interface ChmPageContent {
  path: string
  html: string
  plainText: string
}

export interface PstFolderNode {
  id: string
  name: string
  emailCount: number
  unreadCount: number
  children: PstFolderNode[]
}

export interface PstMessageSummary {
  id: string
  subject: string
  sender: string
  sentAt: string | null
  hasAttachments: boolean
  sizeBytes: number
}

export interface PstAttachmentInfo {
  name: string
  mimeType: string
  sizeBytes: number
}

export interface PstMessageDetail {
  id: string
  subject: string
  sender: string
  recipients: string
  cc: string
  sentAt: string | null
  bodyText: string | null
  bodyHtml: string | null
  attachments: PstAttachmentInfo[]
}

export interface PstDocument {
  kind: 'pst'
  format: 'PST' | 'OST'
  fileTypeLabel: string
  rootName: string
  folders: PstFolderNode[]
  initialFolderId: string | null
  initialMessages: PstMessageSummary[]
  truncated: boolean
  warnings: string[]
}

export interface BlendBlockSummary {
  code: string
  name: string
  address: string
  count: number
  size: number
}

export interface BlendDocument {
  kind: 'blend'
  version: string
  pointerSizeBits: 32 | 64
  endianness: 'little' | 'big'
  compression: 'none' | 'gzip' | 'zstd'
  thumbnailDataUrl: string | null
  sdnaStructCount: number
  totalBlocks: number
  blockCounts: Record<string, number>
  idBlocks: BlendBlockSummary[]
  truncated: boolean
  warnings: string[]
}

export type ViewerContent =
  | Uint8Array
  | string
  | ArchiveListing
  | EbookDocument
  | ComicBook
  | DatabaseDocument
  | GISDocument
  | ExecutableDocument
  | DiskImageDocument
  | CadDocument
  | ScientificDocument
  | LegacyDocument
  | ChmDocument
  | PstDocument
  | BlendDocument

export type ThemeMode = 'dark' | 'light' | 'system'
export type AppLanguage = 'tr' | 'en'

export interface AppSettings {
  theme: ThemeMode
  language: AppLanguage
  defaultStringsMinLength: number
  textFontSize: number
}

export interface RecentEntry {
  path: string
  name: string
  kind: 'file' | 'folder'
  extension: string
  openedAt: string
}

export interface FolderInfo {
  path: string
  name: string
}

export interface FolderEntry {
  name: string
  path: string
  isDirectory: boolean
  isSymlink: boolean
  isSymlinkLoop: boolean
  size: number
  extension: string
}

export interface FolderListing {
  directory: string
  entries: FolderEntry[]
  truncated: boolean
  error?: string
}

export interface MemoryStats {
  rss: number
  heapTotal: number
  heapUsed: number
  external: number
}

export interface AboutInfo {
  name: string
  version: string
  description: string
  electronVersion: string
  chromiumVersion: string
  nodeVersion: string
  licensesMarkdown: string
}

export type UpdateCheckResult =
  | {
      status: 'not-configured'
      currentVersion: string
      message: string
    }
  | {
      status: 'up-to-date'
      currentVersion: string
      latestVersion: string
      releaseUrl: string
    }
  | {
      status: 'no-published-release'
      currentVersion: string
      releaseUrl: string
    }
  | {
      status: 'update-available'
      currentVersion: string
      latestVersion: string
      releaseNotes: string
      releaseUrl: string
    }
  | {
      status: 'error'
      currentVersion: string
      message: string
    }

export interface TabViewState {
  zoom?: number
  scrollTop?: number
  scrollLeft?: number
}

export interface ViewerRenderContext {
  updateFileInfo?(changes: Partial<FileInfo>): void
  openAsHex?(): void
  openAsText?(): void
  settings?: AppSettings
  resolvedTheme?: 'dark' | 'light'
  viewState?: TabViewState
  onViewStateChange?(patch: TabViewState): void
  onDirtyChange?(dirty: boolean): void
  onFileSaved?(result: SaveFileResult, updatedContent?: ViewerContent): void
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

export type ExportTargetCategory =
  'image' | 'document' | 'spreadsheet' | 'data' | 'media' | 'archive' | 'gis' | '3d' | 'text'

export type ExportEngineKind = 'builtin' | 'ffmpeg' | 'imagemagick' | 'libreoffice' | 'ghostscript'

export interface ExportTargetOption {
  targetFormat: string
  label: string
  category: ExportTargetCategory
  extensions: string[]
  mimeType: string
  engine: ExportEngineKind
  requiresComponent?: OptionalComponentId
  componentInstalled?: boolean
  componentConfigured?: boolean
  lossless?: boolean
  description?: string
}

export interface UniversalConvertOptions {
  quality?: number
  pretty?: boolean
  pageIndex?: number
  delimiter?: ',' | ';' | '\t'
}

export interface UniversalConvertRequest {
  sourcePath: string
  outputPath: string
  targetFormat: string
  jobId: string
  options?: UniversalConvertOptions
}

export interface UniversalConvertResult {
  outputPath: string
  targetFormat: string
  bytesWritten: number
  verified: boolean
  warnings: string[]
}

export interface UniversalConvertProgress {
  jobId: string
  percent: number
  stage?: string
}

export interface SaveDialogResult {
  canceled: boolean
  filePath: string | null
}

export interface SaveFileResult {
  filePath: string
  bytesWritten: number
  modifiedAt: number
}

export interface HexBytePatch {
  offset: number
  value: number
}
