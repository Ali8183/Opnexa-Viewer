import { ElectronAPI } from '@electron-toolkit/preload'
import type { ArchiveListing, FileInfo } from '../shared/types'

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
    }
  }
}
