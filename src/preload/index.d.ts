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
  ExportTargetOption,
  ComicBook,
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

declare global {
  interface Window {
    electron: {
      process: {
        versions: Record<string, string | undefined>
      }
    }
    api: {
      openFile(): Promise<FileInfo | null>
      openFiles(): Promise<FileInfo[]>
      openFolder(): Promise<FolderInfo | null>
      readFolderDir(rootPath: string, dirPath: string): Promise<FolderListing>
      openFolderFile(rootPath: string, filePath: string): Promise<FileInfo>
      getRecents(): Promise<RecentEntry[]>
      openRecent(path: string, kind: 'file' | 'folder'): Promise<FileInfo | FolderInfo>
      removeRecent(path: string): Promise<RecentEntry[]>
      clearRecents(): Promise<RecentEntry[]>
      getSettings(): Promise<AppSettings>
      updateSettings(patch: Partial<AppSettings>): Promise<AppSettings>
      showInFolder(path: string): Promise<void>
      openWithDefault(path: string): Promise<void>
      consumeInitialFiles(): Promise<FileInfo[]>
      getMemoryUsage(): Promise<MemoryStats>
      onOpenExternalFile(callback: (file: FileInfo) => void): () => void
      getFileInfo(path: string): Promise<FileInfo>
      getPathForFile(file: File): Promise<string>
      readFile(path: string, maxBytes: number): Promise<Uint8Array>
      readTextFile(path: string, maxBytes: number): Promise<string>
      readModelFile(path: string, jobId: string): Promise<Uint8Array>
      readModelAsset(path: string, assetName: string): Promise<Uint8Array>
      onModelReadProgress(callback: (progress: ModelReadProgress) => void): () => void
      openDatabase(path: string): Promise<DatabaseDocument>
      readDatabasePage(
        path: string,
        tableName: string,
        page: number,
        search: string
      ): Promise<DatabasePage>
      openGIS(path: string): Promise<GISDocument>
      openExecutable(path: string): Promise<ExecutableDocument>
      openDiskImage(path: string): Promise<DiskImageDocument>
      openCad(path: string): Promise<CadDocument>
      tessellateCad(path: string): Promise<CadMeshDocument>
      openChm(path: string): Promise<ChmDocument>
      readChmPage(path: string, entryPath: string): Promise<ChmPageContent>
      openPst(path: string): Promise<PstDocument>
      readPstFolder(path: string, folderId: string): Promise<PstMessageSummary[]>
      readPstMessage(path: string, messageId: string): Promise<PstMessageDetail>
      openBlend(path: string): Promise<BlendDocument>
      openScientific(path: string): Promise<ScientificDocument>
      openLegacy(path: string): Promise<LegacyDocument>
      readFileChunk(path: string, offset: number, length: number): Promise<FileChunkResult>
      searchFile(
        path: string,
        query: string,
        mode: 'hex' | 'text',
        startOffset: number
      ): Promise<FileSearchResult>
      extractStrings(path: string, minLength?: number): Promise<StringsExtractionResult>
      analyzeEntropy(path: string): Promise<EntropyAnalysisResult>
      getFileAnalysisInfo(path: string): Promise<FileAnalysisMeta>
      computeFileHashes(path: string, jobId: string): Promise<FileHashesResult>
      cancelHashComputation(jobId: string): Promise<void>
      onHashProgress(callback: (progress: HashProgress) => void): () => void
      listArchive(path: string): Promise<ArchiveListing>
      openEbook(path: string): Promise<EbookDocument | ComicBook>
      openOffice(path: string, jobId: string): Promise<OfficePreview>
      openPostScript(path: string, jobId: string): Promise<PostScriptPreview>
      getComponentStatuses(): Promise<OptionalComponentStatus[]>
      installComponent(
        componentId: OptionalComponentId,
        jobId: string
      ): Promise<OptionalComponentStatus>
      cancelComponentInstall(jobId: string): Promise<void>
      removeComponent(componentId: OptionalComponentId): Promise<void>
      onComponentProgress(callback: (progress: ComponentDownloadProgress) => void): () => void
      readComicPage(path: string, pageIndex: number): Promise<{ content: Uint8Array; name: string }>
      convertMedia(path: string, jobId: string): Promise<ConvertedMedia>
      convertImage(path: string, pageIndex: number, jobId: string): Promise<ImageConversionResult>
      cancelConversion(jobId: string): Promise<void>
      onConversionProgress(callback: (progress: ConversionProgress) => void): () => void
      getMediaInfo(path: string): Promise<MediaProbeInfo>
      readMetadata(path: string): Promise<MetadataGroup[]>
      getToolStatuses(): Promise<ToolStatusSummary[]>
      getAboutInfo(): Promise<AboutInfo>
      checkForUpdates(): Promise<UpdateCheckResult>
      openReleasePage(url: string): Promise<void>
      getExportTargets(path: string): Promise<ExportTargetOption[]>
      pickExportDestination(sourcePath: string, targetFormat: string): Promise<SaveDialogResult>
      exportFile(request: UniversalConvertRequest): Promise<UniversalConvertResult>
      cancelExport(jobId: string): Promise<void>
      onExportProgress(callback: (progress: UniversalConvertProgress) => void): () => void
      pickSaveAsPath(sourcePath: string, extension?: string): Promise<SaveDialogResult>
      saveTextFile(path: string, text: string): Promise<SaveFileResult>
      saveBinaryFile(path: string, bytes: Uint8Array): Promise<SaveFileResult>
      saveWorkbookFile(
        path: string,
        sheets: SpreadsheetSheet[],
        format: 'xlsx' | 'ods' | 'csv' | 'tsv'
      ): Promise<SaveFileResult>
      patchBinaryFile(
        sourcePath: string,
        outputPath: string,
        patches: HexBytePatch[]
      ): Promise<SaveFileResult>
    }
  }
}
