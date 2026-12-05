import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  ArchiveListing,
  ConversionProgress,
  ConvertedMedia,
  EbookDocument,
  ComicBook,
  FileInfo,
  ImageConversionResult,
  MediaProbeInfo,
  MetadataGroup,
  ToolStatusSummary
} from '../shared/types'

// Custom APIs for renderer
const api = {
  openFile: (): Promise<FileInfo | null> => ipcRenderer.invoke('dialog:openFile'),
  getFileInfo: (path: string): Promise<FileInfo> => ipcRenderer.invoke('file:getInfo', path),
  getPathForFile: async (file: File): Promise<string> =>
    ipcRenderer.invoke('file:authorizeDrop', webUtils.getPathForFile(file)),
  readFile: (path: string, maxBytes: number): Promise<Uint8Array> =>
    ipcRenderer.invoke('file:read', path, maxBytes),
  readTextFile: (path: string, maxBytes: number): Promise<string> =>
    ipcRenderer.invoke('file:readText', path, maxBytes),
  listArchive: (path: string): Promise<ArchiveListing> => ipcRenderer.invoke('archive:list', path),
  openEbook: (path: string): Promise<EbookDocument | ComicBook> =>
    ipcRenderer.invoke('ebook:open', path),
  readComicPage: (
    path: string,
    pageIndex: number
  ): Promise<{ content: Uint8Array; name: string }> =>
    ipcRenderer.invoke('archive:readComicPage', path, pageIndex),
  convertMedia: (path: string, jobId: string): Promise<ConvertedMedia> =>
    ipcRenderer.invoke('conversion:media', path, jobId),
  convertImage: (path: string, pageIndex: number, jobId: string): Promise<ImageConversionResult> =>
    ipcRenderer.invoke('conversion:image', path, pageIndex, jobId),
  cancelConversion: (jobId: string): Promise<void> =>
    ipcRenderer.invoke('conversion:cancel', jobId),
  onConversionProgress: (callback: (progress: ConversionProgress) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: ConversionProgress): void =>
      callback(progress)
    ipcRenderer.on('conversion:progress', listener)
    return () => ipcRenderer.removeListener('conversion:progress', listener)
  },
  getMediaInfo: (path: string): Promise<MediaProbeInfo> => ipcRenderer.invoke('media:probe', path),
  readMetadata: (path: string): Promise<MetadataGroup[]> =>
    ipcRenderer.invoke('metadata:read', path),
  getToolStatuses: (): Promise<ToolStatusSummary[]> => ipcRenderer.invoke('tools:status')
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  Object.assign(window, { electron: electronAPI, api })
}
