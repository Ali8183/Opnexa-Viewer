import { ElectronAPI } from '@electron-toolkit/preload'
import type {
  ArchiveListing,
  ComponentDownloadProgress,
  ConversionProgress,
  ConvertedMedia,
  EbookDocument,
  ComicBook,
  FileInfo,
  ImageConversionResult,
  MediaProbeInfo,
  MetadataGroup,
  OfficePreview,
  OptionalComponentStatus,
  ToolStatusSummary
} from '../shared/types'

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      openFile(): Promise<FileInfo | null>
      getFileInfo(path: string): Promise<FileInfo>
      getPathForFile(file: File): Promise<string>
      readFile(path: string, maxBytes: number): Promise<Uint8Array>
      readTextFile(path: string, maxBytes: number): Promise<string>
      listArchive(path: string): Promise<ArchiveListing>
      openEbook(path: string): Promise<EbookDocument | ComicBook>
      openOffice(path: string, jobId: string): Promise<OfficePreview>
      getComponentStatuses(): Promise<OptionalComponentStatus[]>
      installComponent(componentId: 'libreoffice', jobId: string): Promise<OptionalComponentStatus>
      cancelComponentInstall(jobId: string): Promise<void>
      removeComponent(componentId: 'libreoffice'): Promise<void>
      onComponentProgress(callback: (progress: ComponentDownloadProgress) => void): () => void
      readComicPage(path: string, pageIndex: number): Promise<{ content: Uint8Array; name: string }>
      convertMedia(path: string, jobId: string): Promise<ConvertedMedia>
      convertImage(path: string, pageIndex: number, jobId: string): Promise<ImageConversionResult>
      cancelConversion(jobId: string): Promise<void>
      onConversionProgress(callback: (progress: ConversionProgress) => void): () => void
      getMediaInfo(path: string): Promise<MediaProbeInfo>
      readMetadata(path: string): Promise<MetadataGroup[]>
      getToolStatuses(): Promise<ToolStatusSummary[]>
    }
  }
}
