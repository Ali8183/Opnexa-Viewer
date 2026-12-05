import { ElectronAPI } from '@electron-toolkit/preload'
import type {
  ArchiveListing,
  ConversionProgress,
  ConvertedMedia,
  FileInfo,
  MediaProbeInfo,
  MetadataGroup,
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
      convertMedia(path: string, jobId: string): Promise<ConvertedMedia>
      convertImage(path: string, jobId: string): Promise<Uint8Array>
      cancelConversion(jobId: string): Promise<void>
      onConversionProgress(callback: (progress: ConversionProgress) => void): () => void
      getMediaInfo(path: string): Promise<MediaProbeInfo>
      readMetadata(path: string): Promise<MetadataGroup[]>
      getToolStatuses(): Promise<ToolStatusSummary[]>
    }
  }
}
