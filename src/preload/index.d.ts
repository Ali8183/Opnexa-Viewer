import { ElectronAPI } from '@electron-toolkit/preload'
import type { FileInfo } from '../shared/types'

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      openFile(): Promise<FileInfo | null>
      readFile(path: string, maxBytes: number): Promise<Uint8Array>
    }
  }
}
