import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  ArchiveListing,
  CadDocument,
  ComponentDownloadProgress,
  ConversionProgress,
  ConvertedMedia,
  DiskImageDocument,
  EbookDocument,
  EntropyAnalysisResult,
  ExecutableDocument,
  ComicBook,
  FileAnalysisMeta,
  FileChunkResult,
  FileHashesResult,
  FileInfo,
  FileSearchResult,
  DatabaseDocument,
  DatabasePage,
  GISDocument,
  HashProgress,
  ImageConversionResult,
  LegacyDocument,
  MediaProbeInfo,
  MetadataGroup,
  ModelReadProgress,
  OfficePreview,
  OptionalComponentId,
  OptionalComponentStatus,
  ScientificDocument,
  StringsExtractionResult,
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
  readModelFile: (path: string, jobId: string): Promise<Uint8Array> =>
    ipcRenderer.invoke('model:read', path, jobId),
  readModelAsset: (path: string, assetName: string): Promise<Uint8Array> =>
    ipcRenderer.invoke('model:readAsset', path, assetName),
  onModelReadProgress: (callback: (progress: ModelReadProgress) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: ModelReadProgress): void =>
      callback(progress)
    ipcRenderer.on('model:readProgress', listener)
    return () => ipcRenderer.removeListener('model:readProgress', listener)
  },
  openDatabase: (path: string): Promise<DatabaseDocument> =>
    ipcRenderer.invoke('database:open', path),
  readDatabasePage: (
    path: string,
    tableName: string,
    page: number,
    search: string
  ): Promise<DatabasePage> => ipcRenderer.invoke('database:page', path, tableName, page, search),
  openGIS: (path: string): Promise<GISDocument> => ipcRenderer.invoke('gis:open', path),
  openExecutable: (path: string): Promise<ExecutableDocument> =>
    ipcRenderer.invoke('executable:open', path),
  openDiskImage: (path: string): Promise<DiskImageDocument> =>
    ipcRenderer.invoke('diskImage:open', path),
  openCad: (path: string): Promise<CadDocument> => ipcRenderer.invoke('cad:open', path),
  openScientific: (path: string): Promise<ScientificDocument> =>
    ipcRenderer.invoke('scientific:open', path),
  openLegacy: (path: string): Promise<LegacyDocument> => ipcRenderer.invoke('legacy:open', path),
  readFileChunk: (path: string, offset: number, length: number): Promise<FileChunkResult> =>
    ipcRenderer.invoke('analysis:readChunk', path, offset, length),
  searchFile: (
    path: string,
    query: string,
    mode: 'hex' | 'text',
    startOffset: number
  ): Promise<FileSearchResult> =>
    ipcRenderer.invoke('analysis:search', path, query, mode, startOffset),
  extractStrings: (path: string, minLength?: number): Promise<StringsExtractionResult> =>
    ipcRenderer.invoke('analysis:strings', path, minLength),
  analyzeEntropy: (path: string): Promise<EntropyAnalysisResult> =>
    ipcRenderer.invoke('analysis:entropy', path),
  getFileAnalysisInfo: (path: string): Promise<FileAnalysisMeta> =>
    ipcRenderer.invoke('analysis:info', path),
  computeFileHashes: (path: string, jobId: string): Promise<FileHashesResult> =>
    ipcRenderer.invoke('analysis:hashes', path, jobId),
  cancelHashComputation: (jobId: string): Promise<void> =>
    ipcRenderer.invoke('analysis:cancelHash', jobId),
  onHashProgress: (callback: (progress: HashProgress) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: HashProgress): void =>
      callback(progress)
    ipcRenderer.on('analysis:hashProgress', listener)
    return () => ipcRenderer.removeListener('analysis:hashProgress', listener)
  },
  listArchive: (path: string): Promise<ArchiveListing> => ipcRenderer.invoke('archive:list', path),
  openEbook: (path: string): Promise<EbookDocument | ComicBook> =>
    ipcRenderer.invoke('ebook:open', path),
  openOffice: (path: string, jobId: string): Promise<OfficePreview> =>
    ipcRenderer.invoke('office:open', path, jobId),
  getComponentStatuses: (): Promise<OptionalComponentStatus[]> =>
    ipcRenderer.invoke('components:list'),
  installComponent: (
    componentId: OptionalComponentId,
    jobId: string
  ): Promise<OptionalComponentStatus> =>
    ipcRenderer.invoke('components:install', componentId, jobId),
  cancelComponentInstall: (jobId: string): Promise<void> =>
    ipcRenderer.invoke('components:cancel', jobId),
  removeComponent: (componentId: OptionalComponentId): Promise<void> =>
    ipcRenderer.invoke('components:remove', componentId),
  onComponentProgress: (callback: (progress: ComponentDownloadProgress) => void): (() => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      progress: ComponentDownloadProgress
    ): void => callback(progress)
    ipcRenderer.on('components:progress', listener)
    return () => ipcRenderer.removeListener('components:progress', listener)
  },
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
