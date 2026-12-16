import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type {
  AboutInfo,
  AppSettings,
  ArchiveListing,
  BlendDocument,
  CadDocument,
  CadMeshDocument,
  ChmDocument,
  ChmPageContent,
  ComponentDownloadProgress,
  ConversionProgress,
  ConvertedMedia,
  DiskImageDocument,
  EbookDocument,
  EntropyAnalysisResult,
  ExecutableDocument,
  ComicBook,
  ExportTargetOption,
  FileAnalysisMeta,
  FileChunkResult,
  FileHashesResult,
  FileInfo,
  FileSearchResult,
  FolderInfo,
  FolderListing,
  DatabaseDocument,
  DatabasePage,
  GISDocument,
  HashProgress,
  HexBytePatch,
  ImageConversionResult,
  LegacyDocument,
  MediaProbeInfo,
  MemoryStats,
  MetadataGroup,
  ModelReadProgress,
  OfficePreview,
  OptionalComponentId,
  OptionalComponentStatus,
  PostScriptPreview,
  PstDocument,
  PstMessageDetail,
  PstMessageSummary,
  RecentEntry,
  SaveDialogResult,
  SaveFileResult,
  ScientificDocument,
  SpreadsheetSheet,
  StringsExtractionResult,
  ToolStatusSummary,
  UniversalConvertProgress,
  UniversalConvertRequest,
  UniversalConvertResult,
  UpdateCheckResult
} from '../shared/types'

// Custom APIs for renderer
const api = {
  openFile: (): Promise<FileInfo | null> => ipcRenderer.invoke('dialog:openFile'),
  openFiles: (): Promise<FileInfo[]> => ipcRenderer.invoke('dialog:openFiles'),
  openFolder: (): Promise<FolderInfo | null> => ipcRenderer.invoke('dialog:openFolder'),
  readFolderDir: (rootPath: string, dirPath: string): Promise<FolderListing> =>
    ipcRenderer.invoke('folder:readDir', rootPath, dirPath),
  openFolderFile: (rootPath: string, filePath: string): Promise<FileInfo> =>
    ipcRenderer.invoke('folder:openFile', rootPath, filePath),
  getRecents: (): Promise<RecentEntry[]> => ipcRenderer.invoke('recents:list'),
  openRecent: (path: string, kind: 'file' | 'folder'): Promise<FileInfo | FolderInfo> =>
    ipcRenderer.invoke('recents:open', path, kind),
  removeRecent: (path: string): Promise<RecentEntry[]> =>
    ipcRenderer.invoke('recents:remove', path),
  clearRecents: (): Promise<RecentEntry[]> => ipcRenderer.invoke('recents:clear'),
  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch: Partial<AppSettings>): Promise<AppSettings> =>
    ipcRenderer.invoke('settings:update', patch),
  showInFolder: (path: string): Promise<void> => ipcRenderer.invoke('shell:showInFolder', path),
  openWithDefault: (path: string): Promise<void> =>
    ipcRenderer.invoke('shell:openWithDefault', path),
  consumeInitialFiles: (): Promise<FileInfo[]> => ipcRenderer.invoke('app:consumeInitialFiles'),
  getMemoryUsage: (): Promise<MemoryStats> => ipcRenderer.invoke('app:memoryUsage'),
  onOpenExternalFile: (callback: (file: FileInfo) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, file: FileInfo): void => callback(file)
    ipcRenderer.on('app:openExternalFile', listener)
    return () => ipcRenderer.removeListener('app:openExternalFile', listener)
  },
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
  tessellateCad: (path: string): Promise<CadMeshDocument> =>
    ipcRenderer.invoke('cad:tessellate', path),
  openChm: (path: string): Promise<ChmDocument> => ipcRenderer.invoke('chm:open', path),
  readChmPage: (path: string, entryPath: string): Promise<ChmPageContent> =>
    ipcRenderer.invoke('chm:readPage', path, entryPath),
  openPst: (path: string): Promise<PstDocument> => ipcRenderer.invoke('pst:open', path),
  readPstFolder: (path: string, folderId: string): Promise<PstMessageSummary[]> =>
    ipcRenderer.invoke('pst:readFolder', path, folderId),
  readPstMessage: (path: string, messageId: string): Promise<PstMessageDetail> =>
    ipcRenderer.invoke('pst:readMessage', path, messageId),
  openBlend: (path: string): Promise<BlendDocument> => ipcRenderer.invoke('blend:open', path),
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
  openPostScript: (path: string, jobId: string): Promise<PostScriptPreview> =>
    ipcRenderer.invoke('postscript:open', path, jobId),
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
  getToolStatuses: (): Promise<ToolStatusSummary[]> => ipcRenderer.invoke('tools:status'),
  getAboutInfo: (): Promise<AboutInfo> => ipcRenderer.invoke('app:getAboutInfo'),
  checkForUpdates: (): Promise<UpdateCheckResult> => ipcRenderer.invoke('app:checkForUpdates'),
  openReleasePage: (url: string): Promise<void> => ipcRenderer.invoke('app:openReleasePage', url),
  getExportTargets: (path: string): Promise<ExportTargetOption[]> =>
    ipcRenderer.invoke('export:getTargets', path),
  pickExportDestination: (sourcePath: string, targetFormat: string): Promise<SaveDialogResult> =>
    ipcRenderer.invoke('export:pickDestination', sourcePath, targetFormat),
  exportFile: (request: UniversalConvertRequest): Promise<UniversalConvertResult> =>
    ipcRenderer.invoke('export:convert', request),
  cancelExport: (jobId: string): Promise<void> => ipcRenderer.invoke('export:cancel', jobId),
  onExportProgress: (callback: (progress: UniversalConvertProgress) => void): (() => void) => {
    const listener = (
      _event: Electron.IpcRendererEvent,
      progress: UniversalConvertProgress
    ): void => callback(progress)
    ipcRenderer.on('export:progress', listener)
    return () => ipcRenderer.removeListener('export:progress', listener)
  },
  pickSaveAsPath: (sourcePath: string, extension?: string): Promise<SaveDialogResult> =>
    ipcRenderer.invoke('edit:pickSaveAsPath', sourcePath, extension),
  saveTextFile: (path: string, text: string): Promise<SaveFileResult> =>
    ipcRenderer.invoke('edit:saveText', path, text),
  saveBinaryFile: (path: string, bytes: Uint8Array): Promise<SaveFileResult> =>
    ipcRenderer.invoke('edit:saveBinary', path, bytes),
  saveWorkbookFile: (
    path: string,
    sheets: SpreadsheetSheet[],
    format: 'xlsx' | 'ods' | 'csv' | 'tsv'
  ): Promise<SaveFileResult> => ipcRenderer.invoke('edit:saveWorkbook', path, sheets, format),
  patchBinaryFile: (
    sourcePath: string,
    outputPath: string,
    patches: HexBytePatch[]
  ): Promise<SaveFileResult> => ipcRenderer.invoke('edit:patchHex', sourcePath, outputPath, patches)
}

const sandboxedElectronInfo = {
  process: {
    versions: {
      electron: process.versions.electron ?? '',
      chrome: process.versions.chrome ?? '',
      node: process.versions.node ?? ''
    }
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', sandboxedElectronInfo)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  Object.assign(window, { electron: sandboxedElectronInfo, api })
}
