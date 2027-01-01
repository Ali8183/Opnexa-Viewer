import { app, shell, BrowserWindow, dialog, ipcMain, Menu, protocol } from 'electron'
import type { OpenDialogOptions, WebContents } from 'electron'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { open, readFile, realpath, stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { basename, dirname, extname, isAbsolute, join, resolve } from 'node:path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { detectFile, getFileErrorMessage } from './detect'
import { decodeText } from './textEncoding'
import { listArchiveEntries } from './archive'
import { readComicPage } from './archive'
import { openEbookFile } from './ebook'
import { MediaRegistry } from './mediaRegistry'
import { ConversionCache } from './convert/cache'
import {
  convertImageFile,
  convertMediaFile,
  probeMediaFile,
  convertibleImageExtensions
} from './convert/service'
import { convertImageMagickFile, imageMagickExtensions } from './imageMagick'
import { extractRawEmbeddedPreview } from './rawPreview'
import { readFileMetadata } from './metadata'
import {
  collectTargetsForFile,
  exportFileToFormat,
  inspectSourceFileForExport
} from './exporter/registry'
import {
  atomicWriteBinaryFile,
  atomicWriteTextFile,
  patchBinaryBytes,
  saveWorkbookFile
} from './editor/fileWriter'
import type { ExporterRuntime } from './exporter/types'
import { getToolStatus, requireToolPath, resolveToolPath } from './tools/registry'
import type { ToolRuntime } from './tools/registry'
import { ComponentManager } from './components/manager'
import type { ComponentProgress } from './components/manager'
import { openOfficeFile } from './office/service'
import { openPostScriptFile } from './ghostscript'
import { readModelAsset, readModelFile } from './modelFiles'
import { inspectGISFile, openGISFile } from './gis'
import {
  openAccessDatabase,
  openParquetDatabase,
  openSqliteDatabase,
  readAccessDatabasePage,
  readSqliteDatabasePage
} from './database'
import { openBlendFile } from './blend'
import { openChmFile, readChmPage } from './chm'
import { openPstFile, readPstFolder, readPstMessage } from './pst'
import { parseExecutableFile } from './executable'
import { openDiskImageFile } from './diskImage'
import { openCadFile } from './cad'
import { tessellateCadFile } from './cadMesh'
import { checkForUpdates, openAllowedReleaseUrl } from './updateCheck'
import { openScientificFile } from './scientific'
import { openLegacyFormatFile } from './legacyFormats'
import { readFolderChildren, resolvePathInsideRoot } from './folder'
import { AppLogger } from './logger'
import { assertSafeForDefaultOpen } from './safeOpen'
import { AppStore } from './store'
import {
  analyzeFileEntropy,
  computeFileHashes,
  extractFileStrings,
  getFileAnalysisInfo,
  readFileChunk,
  searchFileBytes
} from './analysis'
import type {
  AboutInfo,
  AppSettings,
  CadDocument,
  ComponentDownloadProgress,
  ConversionProgress,
  DiskImageDocument,
  EntropyAnalysisResult,
  ExecutableDocument,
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
  LegacyDocument,
  MemoryStats,
  ModelReadProgress,
  OptionalComponentStatus,
  OfficePreview,
  PostScriptPreview,
  RecentEntry,
  ScientificDocument,
  StringsExtractionResult,
  ToolStatusSummary
} from '../shared/types'
import { APP_METADATA } from '../shared/appMetadata'
import { componentRegistry, getPlatformArchKey } from './components/registry'
import type { ComponentDefinition, ComponentId } from './components/registry'

const MAX_FILE_BYTES = 512 * 1024 * 1024
const MAX_CONVERTED_IMAGE_BYTES = 100 * 1024 * 1024
const rawImageExtensions = new Set([
  'arw',
  'cr2',
  'cr3',
  'dng',
  'nef',
  'nrw',
  'orf',
  'pef',
  'raf',
  'rw2',
  'sr2',
  'srf',
  'srw'
])
const authorizedFiles = new Set<string>()
const authorizedFolders = new Set<string>()
const mediaRegistry = new MediaRegistry()
const activeConversions = new Map<
  string,
  { controller: AbortController; sender: WebContents; finished: Promise<void>; finish: () => void }
>()
const activeComponentDownloads = new Map<
  string,
  { controller: AbortController; sender: WebContents; finished: Promise<void>; finish: () => void }
>()
const activeHashJobs = new Map<
  string,
  { controller: AbortController; sender: WebContents; finished: Promise<void>; finish: () => void }
>()
let conversionCache: ConversionCache | null = null
let componentManager: ComponentManager | null = null
let appStore: AppStore | null = null
let appLogger: AppLogger | null = null
let mainWindow: BrowserWindow | null = null
let rendererReady = false
const pendingExternalFiles: string[] = []
let cacheShutdownStarted = false
let cacheShutdownComplete = false

if (process.env.TEST_USER_DATA_DIR) {
  app.setPath('userData', process.env.TEST_USER_DATA_DIR)
}

function hasDisallowedDebugFlags(argv: string[], isPackaged: boolean): boolean {
  if (!isPackaged) return false
  for (const arg of argv.slice(1)) {
    const lower = arg.toLowerCase()
    if (lower === '--inspect-brk' || lower.startsWith('--inspect-brk=')) {
      return true
    }
    if (
      lower === '--remote-debugging-port' ||
      (lower.startsWith('--remote-debugging-port=') && lower !== '--remote-debugging-port=0')
    ) {
      return true
    }
    if (lower === '--inspect' || (lower.startsWith('--inspect=') && lower !== '--inspect=0')) {
      return true
    }
  }
  return false
}

const blockedForDebugFlags = hasDisallowedDebugFlags(process.argv, app.isPackaged)
if (blockedForDebugFlags) {
  app.commandLine.removeSwitch('remote-debugging-port')
  app.commandLine.removeSwitch('inspect')
  app.commandLine.removeSwitch('inspect-brk')
  app.exit(1)
}

function getAppLogger(): AppLogger {
  if (!appLogger) {
    appLogger = new AppLogger(join(app.getPath('userData'), 'logs'))
  }
  return appLogger
}

function getAppStore(): AppStore {
  if (!appStore) {
    const storeDirectory =
      process.env.NODE_ENV === 'test' && !process.env.TEST_USER_DATA_DIR
        ? join(app.getPath('temp'), 'OpnexaViewer', 'test-store')
        : app.getPath('userData')
    appStore = new AppStore(storeDirectory)
  }
  return appStore
}

function extractFilePathsFromArgv(argv: string[]): string[] {
  let appPath: string
  try {
    appPath = resolve(app.getAppPath())
  } catch {
    appPath = ''
  }
  const exePath = resolve(process.execPath)
  const mainScript = resolve(join(__dirname, '../main/index.js'))
  const results: string[] = []
  for (const arg of argv.slice(1)) {
    if (!arg || arg.startsWith('-') || arg === '.') continue
    try {
      const candidate = resolve(arg)
      if (candidate === appPath || candidate === exePath || candidate === mainScript) continue
      if (existsSync(candidate) && statSync(candidate).isFile()) {
        results.push(candidate)
      }
    } catch {
      // Geçersiz argüman yoksayılır
    }
  }
  return results
}

process.on('uncaughtException', (error) => {
  console.error('Yakalanmamış hata:', error)
  void getAppLogger().logError('uncaughtException', error)
})

process.on('unhandledRejection', (reason) => {
  console.error('Yakalanmamış Promise reddi:', reason)
  void getAppLogger().logError('unhandledRejection', reason)
})

const mediaMimeTypes: Record<string, string> = {
  aac: 'audio/aac',
  ac3: 'audio/ac3',
  aif: 'audio/aiff',
  aiff: 'audio/aiff',
  amr: 'audio/amr',
  asf: 'video/x-ms-asf',
  avi: 'video/x-msvideo',
  flv: 'video/x-flv',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  m4v: 'video/x-m4v',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  mp3: 'audio/mpeg',
  mp2: 'audio/mpeg',
  mp4: 'video/mp4',
  mpg: 'video/mpeg',
  mpeg: 'video/mpeg',
  oga: 'audio/ogg',
  ogg: 'audio/ogg',
  ogv: 'video/ogg',
  opus: 'audio/ogg',
  ts: 'video/mp2t',
  vob: 'video/dvd',
  '3g2': 'video/3gpp2',
  '3gp': 'video/3gpp',
  wav: 'audio/wav',
  webm: 'video/webm',
  wma: 'audio/x-ms-wma',
  wmv: 'video/x-ms-wmv'
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app-file',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true }
  }
])

async function authorizeFilePath(path: unknown): Promise<string> {
  if (typeof path !== 'string' || path.length === 0 || !isAbsolute(path)) {
    throw new TypeError('Dosya yolu geçersiz.')
  }
  const canonicalPath = await realpath(path)
  const info = await stat(canonicalPath)
  if (!info.isFile()) throw new TypeError('Seçilen yol bir dosya değil.')
  authorizedFiles.add(canonicalPath)
  mediaRegistry.authorize(canonicalPath)
  return canonicalPath
}

function requireAuthorizedPath(path: unknown): string {
  if (typeof path !== 'string' || !authorizedFiles.has(resolve(path))) {
    throw new Error('Dosyaya erişim için önce Dosya Aç veya sürükle-bırak kullanın.')
  }
  return resolve(path)
}

async function getSelectedFileInfo(path: string): Promise<FileInfo> {
  const canonicalPath = await authorizeFilePath(path)
  const info = await detectFile(canonicalPath)
  Object.assign(info, await inspectGISFile(canonicalPath, info))
  const extension = extname(canonicalPath).slice(1).toLowerCase()
  const mimeType = info.mimeType ?? ''
  if (mimeType.startsWith('audio/') || mimeType.startsWith('video/') || mediaMimeTypes[extension]) {
    const { token } = mediaRegistry.authorize(canonicalPath)
    info.mediaUrl = `app-file://${token}/media`
    info.mimeType = mediaMimeTypes[extension] ?? mimeType
  }
  await getAppStore().addRecent(canonicalPath, 'file')
  return info
}

async function authorizeFolderPath(path: unknown): Promise<FolderInfo> {
  if (typeof path !== 'string' || path.length === 0 || !isAbsolute(path)) {
    throw new TypeError('Klasör yolu geçersiz.')
  }
  const canonicalPath = await realpath(path)
  const info = await stat(canonicalPath)
  if (!info.isDirectory()) throw new TypeError('Seçilen yol bir klasör değil.')
  authorizedFolders.add(canonicalPath)
  await getAppStore().addRecent(canonicalPath, 'folder')
  return { path: canonicalPath, name: basename(canonicalPath) || canonicalPath }
}

function requireAuthorizedFolder(path: unknown): string {
  if (typeof path !== 'string' || !authorizedFolders.has(resolve(path))) {
    throw new Error('Klasöre erişim için önce Klasör Aç kullanın.')
  }
  return resolve(path)
}

async function dispatchExternalFile(rawPath: string): Promise<void> {
  try {
    const info = await getSelectedFileInfo(rawPath)
    if (rendererReady && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('app:openExternalFile', info)
    } else {
      pendingExternalFiles.push(info.path)
    }
  } catch (error) {
    void getAppLogger().logError('externalFileOpen', error)
  }
}

async function handleMediaRequest(request: Request): Promise<Response> {
  const path = mediaRegistry.resolveRequest(request.url)
  if (!path) return new Response('Forbidden', { status: 403 })
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405 })
  }

  const range = request.headers.get('range')
  const fileInfo = await stat(path)
  if (!fileInfo.isFile()) return new Response('Not found', { status: 404 })

  let start = 0
  let end = fileInfo.size - 1
  let status = 200
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range)
    if (!match || (!match[1] && !match[2])) {
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${fileInfo.size}` }
      })
    }

    if (!match[1]) {
      const suffixLength = Number(match[2])
      start = Math.max(0, fileInfo.size - suffixLength)
    } else {
      start = Number(match[1])
      if (match[2]) end = Math.min(Number(match[2]), fileInfo.size - 1)
    }
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start > end ||
      start >= fileInfo.size
    ) {
      return new Response(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${fileInfo.size}` }
      })
    }
    status = 206
  }

  const extension = extname(path).slice(1).toLowerCase()
  const headers = new Headers({
    'Accept-Ranges': 'bytes',
    'Content-Length': String(Math.max(0, end - start + 1)),
    'Content-Type': mediaMimeTypes[extension] ?? 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff'
  })
  if (status === 206) headers.set('Content-Range', `bytes ${start}-${end}/${fileInfo.size}`)
  if (request.method === 'HEAD') return new Response(null, { status, headers })
  if (fileInfo.size === 0) return new Response(null, { status, headers })

  const stream = createReadStream(path, { start, end })
  return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, { status, headers })
}

function getToolRuntime(): ToolRuntime {
  return {
    isPackaged: app.isPackaged,
    resourcesPath: process.resourcesPath,
    projectRoot: app.isPackaged ? app.getAppPath() : resolve(__dirname, '../..')
  }
}

async function getToolRuntimeAsync(): Promise<ToolRuntime> {
  const manager = getComponentManager()
  const [componentMagickPath, componentFfmpegPath, componentFfprobePath] = await Promise.all([
    manager.getMagickPath(),
    manager.getFfmpegPath(),
    manager.getFfprobePath()
  ])
  return {
    ...getToolRuntime(),
    componentMagickPath,
    componentFfmpegPath,
    componentFfprobePath
  }
}

function buildComponentManager(componentDirectory: string): ComponentManager {
  const sevenZipPath = resolveToolPath('7z', getToolRuntime())
  const platformKey = getPlatformArchKey()
  if (process.env.NODE_ENV === 'test' && platformKey) {
    const registry: Record<ComponentId, ComponentDefinition> = { ...componentRegistry }
    let hasOverride = false

    const magickUrl = process.env.TEST_IMAGEMAGICK_COMPONENT_URL
    const magickSha = process.env.TEST_IMAGEMAGICK_COMPONENT_SHA256
    const magickSize = Number(process.env.TEST_IMAGEMAGICK_COMPONENT_SIZE)
    const magickArtifact = componentRegistry.imagemagick.platforms[platformKey]
    if (
      magickUrl &&
      magickSha &&
      Number.isSafeInteger(magickSize) &&
      magickSize > 0 &&
      magickArtifact
    ) {
      hasOverride = true
      registry.imagemagick = {
        ...componentRegistry.imagemagick,
        platforms: {
          ...componentRegistry.imagemagick.platforms,
          [platformKey]: {
            ...magickArtifact,
            url: magickUrl,
            sha256: magickSha,
            sizeBytes: magickSize,
            allowedHosts: ['127.0.0.1', 'localhost']
          }
        }
      }
    }

    const ffmpegUrl = process.env.TEST_FFMPEG_COMPONENT_URL
    const ffmpegSha = process.env.TEST_FFMPEG_COMPONENT_SHA256
    const ffmpegSize = Number(process.env.TEST_FFMPEG_COMPONENT_SIZE)
    const ffmpegArtifact = componentRegistry.ffmpeg.platforms[platformKey]
    if (
      ffmpegUrl &&
      ffmpegSha &&
      Number.isSafeInteger(ffmpegSize) &&
      ffmpegSize > 0 &&
      ffmpegArtifact
    ) {
      hasOverride = true
      registry.ffmpeg = {
        ...componentRegistry.ffmpeg,
        platforms: {
          ...componentRegistry.ffmpeg.platforms,
          [platformKey]: {
            ...ffmpegArtifact,
            archiveType: '7z',
            url: ffmpegUrl,
            sha256: ffmpegSha,
            sizeBytes: ffmpegSize,
            allowedHosts: ['127.0.0.1', 'localhost']
          }
        }
      }
    }

    if (hasOverride) {
      return new ComponentManager(componentDirectory, {
        registry,
        sevenZipPath,
        allowHttpLoopbackForTests: true
      })
    }
  }

  return new ComponentManager(componentDirectory, { sevenZipPath })
}

function getConversionCache(): ConversionCache {
  if (!conversionCache) throw new Error('Dönüştürme servisi henüz hazır değil.')
  return conversionCache
}

function getComponentManager(): ComponentManager {
  if (!componentManager) throw new Error('Bileşen yöneticisi henüz hazır değil.')
  return componentManager
}

function validateJobId(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(value)) {
    throw new TypeError('Dönüştürme işlem kimliği geçersiz.')
  }
  return value
}

function validateComponentId(value: unknown): ComponentId {
  if (
    value !== 'libreoffice' &&
    value !== 'imagemagick' &&
    value !== 'ghostscript' &&
    value !== 'ffmpeg'
  ) {
    throw new TypeError('Bileşen kimliği geçersiz.')
  }
  return value
}

function requireApplicationWindow(sender: WebContents): void {
  if (!BrowserWindow.fromWebContents(sender)) {
    throw new Error('Bu pencere uygulama işlemine yetkili değil.')
  }
}

function startConversion(
  sender: WebContents,
  jobId: string
): {
  controller: AbortController
  finished: Promise<void>
  finish: () => void
} {
  if (!BrowserWindow.fromWebContents(sender)) {
    throw new Error('Bu pencere dönüştürme başlatmaya yetkili değil.')
  }
  if (activeConversions.has(jobId)) {
    throw new Error('Bu dönüştürme işlem kimliği zaten kullanımda.')
  }
  let finish = (): void => undefined
  const finished = new Promise<void>((resolveFinished) => {
    finish = resolveFinished
  })
  const job = { controller: new AbortController(), sender, finished, finish }
  activeConversions.set(jobId, job)
  return job
}

function startComponentDownload(
  sender: WebContents,
  jobId: string
): {
  controller: AbortController
  finished: Promise<void>
  finish: () => void
} {
  if (!BrowserWindow.fromWebContents(sender)) {
    throw new Error('Bu pencere bileşen indirmeye yetkili değil.')
  }
  if (activeComponentDownloads.has(jobId)) {
    throw new Error('Bu bileşen indirme kimliği zaten kullanımda.')
  }
  let finish = (): void => undefined
  const finished = new Promise<void>((resolveFinished) => {
    finish = resolveFinished
  })
  const job = { controller: new AbortController(), sender, finished, finish }
  activeComponentDownloads.set(jobId, job)
  return job
}

function reportConversionProgress(sender: WebContents, jobId: string, percent: number): void {
  if (sender.isDestroyed()) return
  const progress: ConversionProgress = {
    jobId,
    percent: Math.min(100, Math.max(0, Math.round(percent)))
  }
  sender.send('conversion:progress', progress)
}

function reportComponentProgress(
  sender: WebContents,
  jobId: string,
  progress: ComponentProgress
): void {
  if (sender.isDestroyed()) return
  const update: ComponentDownloadProgress = {
    jobId,
    componentId: progress.componentId,
    percent: Math.min(100, Math.max(0, Math.round(progress.percent)))
  }
  sender.send('components:progress', update)
}

function createMacApplicationMenu(): void {
  if (process.platform !== 'darwin') return
  const template: Electron.MenuItemConstructorOptions[] = [
    { role: 'appMenu' },
    { role: 'fileMenu' },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function createWindow(): void {
  // Create the browser window.
  mainWindow = new BrowserWindow({
    width: 1120,
    height: 760,
    title: APP_METADATA.name,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      devTools: !app.isPackaged
    }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
    rendererReady = false
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.webContents.setWindowOpenHandler(() => {
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

const skipSingleInstanceLock = process.env.SKIP_SINGLE_INSTANCE_LOCK === '1'
const gotSingleInstanceLock = blockedForDebugFlags
  ? false
  : skipSingleInstanceLock
    ? true
    : app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('open-file', (event, filePath) => {
    event.preventDefault()
    if (app.isReady()) {
      void dispatchExternalFile(filePath)
    } else {
      pendingExternalFiles.push(filePath)
    }
  })

  app.on('second-instance', (_event, argv) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
    for (const filePath of extractFilePathsFromArgv(argv)) {
      void dispatchExternalFile(filePath)
    }
  })
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
if (gotSingleInstanceLock) {
  app
    .whenReady()
    .then(() => {
      for (const filePath of extractFilePathsFromArgv(process.argv)) {
        pendingExternalFiles.push(filePath)
      }
      protocol.handle('app-file', handleMediaRequest)
      conversionCache = new ConversionCache(
        join(app.getPath('temp'), 'OpnexaViewer', 'conversion-cache')
      )
      const componentDirectory =
        process.env.TEST_COMPONENTS_DIR ||
        (process.env.NODE_ENV === 'test'
          ? join(app.getPath('temp'), 'OpnexaViewer', 'test-components')
          : join(app.getPath('userData'), 'components'))
      componentManager = buildComponentManager(componentDirectory)

      // Set app user model id for windows
      if (process.platform === 'win32') {
        electronApp.setAppUserModelId(APP_METADATA.appId)
      }
      createMacApplicationMenu()

      // Default open or close DevTools by F12 in development
      // and ignore CommandOrControl + R in production.
      // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
      app.on('browser-window-created', (_, window) => {
        optimizer.watchWindowShortcuts(window)
        if (app.isPackaged) {
          window.webContents.on('before-input-event', (event, input) => {
            if (
              input.type === 'keyDown' &&
              (input.code === 'F12' ||
                (input.code === 'KeyI' &&
                  ((input.control && input.shift) || (input.meta && input.alt))))
            ) {
              event.preventDefault()
            }
          })
          window.webContents.on('devtools-opened', () => {
            window.webContents.closeDevTools()
          })
        }
      })

      ipcMain.handle('dialog:openFile', async () => {
        const options: OpenDialogOptions = {
          properties: ['openFile']
        }
        const focusedWindow = BrowserWindow.getFocusedWindow()
        const result = focusedWindow
          ? await dialog.showOpenDialog(focusedWindow, options)
          : await dialog.showOpenDialog(options)

        if (result.canceled || result.filePaths.length === 0) {
          return null
        }

        return getSelectedFileInfo(result.filePaths[0])
      })

      ipcMain.handle('dialog:openFiles', async (event): Promise<FileInfo[]> => {
        requireApplicationWindow(event.sender)
        const options: OpenDialogOptions = {
          properties: ['openFile', 'multiSelections']
        }
        const focusedWindow = BrowserWindow.getFocusedWindow()
        const result = focusedWindow
          ? await dialog.showOpenDialog(focusedWindow, options)
          : await dialog.showOpenDialog(options)

        if (result.canceled || result.filePaths.length === 0) {
          return []
        }
        return Promise.all(result.filePaths.map((filePath) => getSelectedFileInfo(filePath)))
      })

      ipcMain.handle('dialog:openFolder', async (event): Promise<FolderInfo | null> => {
        requireApplicationWindow(event.sender)
        const options: OpenDialogOptions = {
          properties: ['openDirectory']
        }
        const focusedWindow = BrowserWindow.getFocusedWindow()
        const result = focusedWindow
          ? await dialog.showOpenDialog(focusedWindow, options)
          : await dialog.showOpenDialog(options)

        if (result.canceled || result.filePaths.length === 0) {
          return null
        }
        return authorizeFolderPath(result.filePaths[0])
      })

      ipcMain.handle(
        'folder:readDir',
        async (event, rootPath: unknown, dirPath: unknown): Promise<FolderListing> => {
          requireApplicationWindow(event.sender)
          const authorizedRoot = requireAuthorizedFolder(rootPath)
          if (typeof dirPath !== 'string' || !isAbsolute(dirPath)) {
            throw new TypeError('Klasör yolu geçersiz.')
          }
          return readFolderChildren(authorizedRoot, dirPath)
        }
      )

      ipcMain.handle(
        'folder:openFile',
        async (event, rootPath: unknown, filePath: unknown): Promise<FileInfo> => {
          requireApplicationWindow(event.sender)
          const authorizedRoot = requireAuthorizedFolder(rootPath)
          if (typeof filePath !== 'string' || !isAbsolute(filePath)) {
            throw new TypeError('Dosya yolu geçersiz.')
          }
          const safePath = await resolvePathInsideRoot(authorizedRoot, filePath)
          return getSelectedFileInfo(safePath)
        }
      )

      ipcMain.handle('recents:list', async (event): Promise<RecentEntry[]> => {
        requireApplicationWindow(event.sender)
        return getAppStore().getRecents()
      })

      ipcMain.handle(
        'recents:open',
        async (event, path: unknown, kind: unknown): Promise<FileInfo | FolderInfo> => {
          requireApplicationWindow(event.sender)
          if (typeof path !== 'string' || (kind !== 'file' && kind !== 'folder')) {
            throw new TypeError('Geçmiş öğesi geçersiz.')
          }
          return kind === 'folder' ? authorizeFolderPath(path) : getSelectedFileInfo(path)
        }
      )

      ipcMain.handle('recents:remove', async (event, path: unknown): Promise<RecentEntry[]> => {
        requireApplicationWindow(event.sender)
        if (typeof path !== 'string') throw new TypeError('Geçmiş yolu geçersiz.')
        return getAppStore().removeRecent(path)
      })

      ipcMain.handle('recents:clear', async (event): Promise<RecentEntry[]> => {
        requireApplicationWindow(event.sender)
        return getAppStore().clearRecents()
      })

      ipcMain.handle('settings:get', async (event): Promise<AppSettings> => {
        requireApplicationWindow(event.sender)
        return getAppStore().getSettings()
      })

      ipcMain.handle('settings:update', async (event, patch: unknown): Promise<AppSettings> => {
        requireApplicationWindow(event.sender)
        if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) {
          throw new TypeError('Ayar güncellemesi geçersiz.')
        }
        return getAppStore().updateSettings(patch as Partial<AppSettings>)
      })

      ipcMain.handle('shell:showInFolder', async (event, path: unknown): Promise<void> => {
        requireApplicationWindow(event.sender)
        const authorizedPath = requireAuthorizedPath(path)
        shell.showItemInFolder(authorizedPath)
      })

      ipcMain.handle('shell:openWithDefault', async (event, path: unknown): Promise<void> => {
        requireApplicationWindow(event.sender)
        const authorizedPath = requireAuthorizedPath(path)
        await assertSafeForDefaultOpen(authorizedPath)
        const openError = await shell.openPath(authorizedPath)
        if (openError) throw new Error(openError)
      })

      ipcMain.handle('app:consumeInitialFiles', async (event): Promise<FileInfo[]> => {
        requireApplicationWindow(event.sender)
        rendererReady = true
        const paths = pendingExternalFiles.splice(0, pendingExternalFiles.length)
        const infos: FileInfo[] = []
        for (const filePath of paths) {
          try {
            infos.push(await getSelectedFileInfo(filePath))
          } catch (error) {
            void getAppLogger().logError('initialCliOpen', error)
          }
        }
        return infos
      })

      ipcMain.handle('app:memoryUsage', async (event): Promise<MemoryStats> => {
        requireApplicationWindow(event.sender)
        const usage = process.memoryUsage()
        return {
          rss: usage.rss,
          heapTotal: usage.heapTotal,
          heapUsed: usage.heapUsed,
          external: usage.external
        }
      })

      ipcMain.handle('app:getAboutInfo', async (event): Promise<AboutInfo> => {
        requireApplicationWindow(event.sender)
        const licensePath = app.isPackaged
          ? join(process.resourcesPath, 'THIRD_PARTY_LICENSES.md')
          : resolve(__dirname, '../../docs/THIRD_PARTY_LICENSES.md')
        let licensesMarkdown = 'Üçüncü taraf lisans dosyası bulunamadı.'
        try {
          licensesMarkdown = await readFile(licensePath, 'utf8')
        } catch {
          // Dev/paket yolları okunamazsa varsayılan mesaj korunur
        }
        return {
          name: APP_METADATA.name,
          version: APP_METADATA.version,
          description: APP_METADATA.description,
          electronVersion: process.versions.electron ?? '',
          chromiumVersion: process.versions.chrome ?? '',
          nodeVersion: process.versions.node ?? '',
          licensesMarkdown
        }
      })

      ipcMain.handle('app:checkForUpdates', async (event) => {
        requireApplicationWindow(event.sender)
        if (process.env.NODE_ENV === 'test' && process.env.TEST_UPDATE_CHECK_API_URL) {
          return checkForUpdates({
            apiBaseUrl: process.env.TEST_UPDATE_CHECK_API_URL,
            allowedHosts: new Set(['127.0.0.1'])
          })
        }
        return checkForUpdates()
      })

      ipcMain.handle('app:openReleasePage', async (event, rawUrl: unknown) => {
        requireApplicationWindow(event.sender)
        if (typeof rawUrl !== 'string') {
          throw new TypeError('Geçersiz indirme sayfası adresi.')
        }
        await openAllowedReleaseUrl(rawUrl)
      })

      ipcMain.handle('file:authorizeDrop', async (event, path: unknown) => {
        if (!BrowserWindow.fromWebContents(event.sender)) {
          throw new Error('Bu pencere dosya seçmeye yetkili değil.')
        }
        return authorizeFilePath(path)
      })

      ipcMain.handle('file:getInfo', async (_event, path: string) => {
        if (typeof path !== 'string' || path.length === 0) {
          throw new TypeError('Dosya yolu geçersiz.')
        }
        return getSelectedFileInfo(requireAuthorizedPath(path))
      })

      ipcMain.handle('file:read', async (_event, path: string, maxBytes: number) => {
        if (typeof path !== 'string' || !Number.isInteger(maxBytes) || maxBytes < 0) {
          throw new TypeError('Dosya yolu veya okunacak bayt sayısı geçersiz.')
        }
        if (maxBytes > MAX_FILE_BYTES) {
          throw new RangeError('Dosya 512 MB okuma sınırını aşıyor.')
        }

        try {
          const file = await open(requireAuthorizedPath(path), 'r')
          try {
            const buffer = Buffer.alloc(Math.min(maxBytes, MAX_FILE_BYTES))
            const { bytesRead } = await file.read(buffer, 0, buffer.length, 0)
            return new Uint8Array(buffer.subarray(0, bytesRead))
          } finally {
            await file.close()
          }
        } catch (error) {
          throw new Error(getFileErrorMessage(error), { cause: error })
        }
      })

      ipcMain.handle('file:readText', async (_event, path: string, maxBytes: number) => {
        if (typeof path !== 'string' || !Number.isInteger(maxBytes) || maxBytes < 0) {
          throw new TypeError('Dosya yolu veya okunacak bayt sayısı geçersiz.')
        }

        try {
          const file = await open(requireAuthorizedPath(path), 'r')
          try {
            const buffer = Buffer.alloc(Math.min(maxBytes, 5 * 1024 * 1024))
            const { bytesRead } = await file.read(buffer, 0, buffer.length, 0)
            return decodeText(buffer.subarray(0, bytesRead)).text
          } finally {
            await file.close()
          }
        } catch (error) {
          throw new Error(getFileErrorMessage(error), { cause: error })
        }
      })

      ipcMain.handle('model:read', async (event, path: unknown, rawJobId: unknown) => {
        const authorizedPath = requireAuthorizedPath(path)
        const jobId = validateJobId(rawJobId)
        requireApplicationWindow(event.sender)
        return readModelFile(authorizedPath, (percent) => {
          if (event.sender.isDestroyed()) return
          const progress: ModelReadProgress = { jobId, percent }
          event.sender.send('model:readProgress', progress)
        })
      })

      ipcMain.handle('model:readAsset', async (event, path: unknown, assetName: unknown) => {
        requireApplicationWindow(event.sender)
        return readModelAsset(requireAuthorizedPath(path), assetName)
      })

      ipcMain.handle('database:open', async (event, path: unknown): Promise<DatabaseDocument> => {
        requireApplicationWindow(event.sender)
        const authorizedPath = requireAuthorizedPath(path)
        const extension = extname(authorizedPath).slice(1).toLowerCase()
        if (extension === 'parquet') return openParquetDatabase(authorizedPath)
        if (extension === 'mdb' || extension === 'accdb') return openAccessDatabase(authorizedPath)
        if (
          ['db', 'db3', 'gpkg', 'mbtiles', 's3db', 'sl3', 'sqlite', 'sqlite3'].includes(extension)
        ) {
          return openSqliteDatabase(authorizedPath)
        }
        throw new TypeError('Desteklenen veritabanı biçimi değil.')
      })

      ipcMain.handle(
        'database:page',
        async (
          event,
          path: unknown,
          tableName: unknown,
          page: unknown,
          search: unknown
        ): Promise<DatabasePage> => {
          requireApplicationWindow(event.sender)
          const authorizedPath = requireAuthorizedPath(path)
          const extension = extname(authorizedPath).slice(1).toLowerCase()
          if (extension === 'mdb' || extension === 'accdb') {
            return readAccessDatabasePage(authorizedPath, tableName, page, search)
          }
          if (
            !['db', 'db3', 'gpkg', 'mbtiles', 's3db', 'sl3', 'sqlite', 'sqlite3'].includes(
              extension
            )
          ) {
            throw new TypeError('Sayfalı satır okuma yalnızca SQLite ve Access için desteklenir.')
          }
          return readSqliteDatabasePage(authorizedPath, tableName, page, search)
        }
      )

      ipcMain.handle('gis:open', async (event, path: unknown): Promise<GISDocument> => {
        requireApplicationWindow(event.sender)
        const authorizedPath = requireAuthorizedPath(path)
        return openGISFile(authorizedPath)
      })

      ipcMain.handle(
        'executable:open',
        async (event, path: unknown): Promise<ExecutableDocument> => {
          requireApplicationWindow(event.sender)
          const authorizedPath = requireAuthorizedPath(path)
          return parseExecutableFile(authorizedPath)
        }
      )

      ipcMain.handle('diskImage:open', async (event, path: unknown): Promise<DiskImageDocument> => {
        requireApplicationWindow(event.sender)
        const authorizedPath = requireAuthorizedPath(path)
        return openDiskImageFile(authorizedPath, requireToolPath('7z', getToolRuntime()))
      })

      ipcMain.handle('cad:open', async (event, path: unknown): Promise<CadDocument> => {
        requireApplicationWindow(event.sender)
        const authorizedPath = requireAuthorizedPath(path)
        return openCadFile(authorizedPath, resolveToolPath('exiftool', getToolRuntime()))
      })

      ipcMain.handle('cad:tessellate', async (event, path: unknown) => {
        requireApplicationWindow(event.sender)
        return tessellateCadFile(requireAuthorizedPath(path))
      })

      ipcMain.handle('chm:open', async (event, path: unknown) => {
        requireApplicationWindow(event.sender)
        return openChmFile(requireAuthorizedPath(path))
      })

      ipcMain.handle('chm:readPage', async (event, path: unknown, entryPath: unknown) => {
        requireApplicationWindow(event.sender)
        return readChmPage(requireAuthorizedPath(path), entryPath)
      })

      ipcMain.handle('pst:open', async (event, path: unknown) => {
        requireApplicationWindow(event.sender)
        return openPstFile(requireAuthorizedPath(path))
      })

      ipcMain.handle('pst:readFolder', async (event, path: unknown, folderId: unknown) => {
        requireApplicationWindow(event.sender)
        return readPstFolder(requireAuthorizedPath(path), folderId)
      })

      ipcMain.handle('pst:readMessage', async (event, path: unknown, messageId: unknown) => {
        requireApplicationWindow(event.sender)
        return readPstMessage(requireAuthorizedPath(path), messageId)
      })

      ipcMain.handle('blend:open', async (event, path: unknown) => {
        requireApplicationWindow(event.sender)
        return openBlendFile(requireAuthorizedPath(path))
      })

      ipcMain.handle(
        'scientific:open',
        async (event, path: unknown): Promise<ScientificDocument> => {
          requireApplicationWindow(event.sender)
          const authorizedPath = requireAuthorizedPath(path)
          return openScientificFile(authorizedPath)
        }
      )

      ipcMain.handle('legacy:open', async (event, path: unknown): Promise<LegacyDocument> => {
        requireApplicationWindow(event.sender)
        const authorizedPath = requireAuthorizedPath(path)
        return openLegacyFormatFile(authorizedPath)
      })

      ipcMain.handle(
        'analysis:readChunk',
        async (
          event,
          path: unknown,
          offset: unknown,
          length: unknown
        ): Promise<FileChunkResult> => {
          requireApplicationWindow(event.sender)
          const authorizedPath = requireAuthorizedPath(path)
          if (typeof offset !== 'number' || typeof length !== 'number') {
            throw new TypeError('Geçersiz okuma parametreleri.')
          }
          return readFileChunk(authorizedPath, offset, length)
        }
      )

      ipcMain.handle(
        'analysis:search',
        async (
          event,
          path: unknown,
          query: unknown,
          mode: unknown,
          startOffset: unknown
        ): Promise<FileSearchResult> => {
          requireApplicationWindow(event.sender)
          const authorizedPath = requireAuthorizedPath(path)
          if (
            typeof query !== 'string' ||
            (mode !== 'hex' && mode !== 'text') ||
            typeof startOffset !== 'number'
          ) {
            throw new TypeError('Arama parametreleri geçersiz.')
          }
          return searchFileBytes(authorizedPath, query, mode, startOffset)
        }
      )

      ipcMain.handle(
        'analysis:strings',
        async (event, path: unknown, minLength: unknown): Promise<StringsExtractionResult> => {
          requireApplicationWindow(event.sender)
          const authorizedPath = requireAuthorizedPath(path)
          const normalizedMin = minLength === undefined ? 5 : minLength
          if (typeof normalizedMin !== 'number') {
            throw new TypeError('En az metin uzunluğu geçersiz.')
          }
          return extractFileStrings(authorizedPath, { minLength: normalizedMin })
        }
      )

      ipcMain.handle(
        'analysis:entropy',
        async (event, path: unknown): Promise<EntropyAnalysisResult> => {
          requireApplicationWindow(event.sender)
          const authorizedPath = requireAuthorizedPath(path)
          return analyzeFileEntropy(authorizedPath)
        }
      )

      ipcMain.handle('analysis:info', async (event, path: unknown): Promise<FileAnalysisMeta> => {
        requireApplicationWindow(event.sender)
        const authorizedPath = requireAuthorizedPath(path)
        return getFileAnalysisInfo(authorizedPath)
      })

      ipcMain.handle(
        'analysis:hashes',
        async (event, path: unknown, rawJobId: unknown): Promise<FileHashesResult> => {
          requireApplicationWindow(event.sender)
          const authorizedPath = requireAuthorizedPath(path)
          const jobId = validateJobId(rawJobId)
          if (activeHashJobs.has(jobId)) {
            throw new Error('Bu hash işlem kimliği zaten kullanımda.')
          }
          let finish = (): void => undefined
          const finished = new Promise<void>((resolveFinished) => {
            finish = resolveFinished
          })
          const job = { controller: new AbortController(), sender: event.sender, finished, finish }
          activeHashJobs.set(jobId, job)
          try {
            return await computeFileHashes(
              authorizedPath,
              (percent) => {
                if (event.sender.isDestroyed()) return
                const update: HashProgress = { jobId, percent }
                event.sender.send('analysis:hashProgress', update)
              },
              job.controller.signal
            )
          } finally {
            activeHashJobs.delete(jobId)
            job.finish()
          }
        }
      )

      ipcMain.handle('analysis:cancelHash', async (event, rawJobId: unknown) => {
        const jobId = validateJobId(rawJobId)
        const job = activeHashJobs.get(jobId)
        if (job && job.sender.id === event.sender.id) job.controller.abort()
      })

      ipcMain.handle('archive:list', async (_event, path: unknown) => {
        const authorizedPath = requireAuthorizedPath(path)
        const fileInfo = await stat(authorizedPath)
        if (fileInfo.size > 512 * 1024 * 1024) {
          throw new RangeError('Arşiv 512 MB listeleme sınırını aşıyor.')
        }
        const name = authorizedPath.toLowerCase()
        const extension = name.endsWith('.tar.gz')
          ? 'tar.gz'
          : extname(authorizedPath).slice(1).toLowerCase()
        return listArchiveEntries(authorizedPath, extension)
      })

      ipcMain.handle('ebook:open', async (_event, path: unknown) => {
        const authorizedPath = requireAuthorizedPath(path)
        return openEbookFile(authorizedPath, getConversionCache())
      })

      ipcMain.handle(
        'office:open',
        async (event, path: unknown, rawJobId: unknown): Promise<OfficePreview> => {
          const authorizedPath = requireAuthorizedPath(path)
          const jobId = validateJobId(rawJobId)
          const job = startConversion(event.sender, jobId)
          try {
            return await openOfficeFile(authorizedPath, {
              components: getComponentManager(),
              cache: getConversionCache(),
              signal: job.controller.signal,
              onProgress: (percent) => reportConversionProgress(event.sender, jobId, percent)
            })
          } finally {
            activeConversions.delete(jobId)
            job.finish()
          }
        }
      )

      ipcMain.handle(
        'postscript:open',
        async (event, path: unknown, rawJobId: unknown): Promise<PostScriptPreview> => {
          const authorizedPath = requireAuthorizedPath(path)
          const jobId = validateJobId(rawJobId)
          const job = startConversion(event.sender, jobId)
          try {
            return await openPostScriptFile(authorizedPath, {
              components: getComponentManager(),
              cache: getConversionCache(),
              signal: job.controller.signal
            })
          } finally {
            activeConversions.delete(jobId)
            job.finish()
          }
        }
      )

      ipcMain.handle('components:list', async (event): Promise<OptionalComponentStatus[]> => {
        requireApplicationWindow(event.sender)
        return getComponentManager().getStatuses()
      })

      ipcMain.handle('components:install', async (event, rawId: unknown, rawJobId: unknown) => {
        const componentId = validateComponentId(rawId)
        const jobId = validateJobId(rawJobId)
        const job = startComponentDownload(event.sender, jobId)
        try {
          return await getComponentManager().install(
            componentId,
            job.controller.signal,
            (progress) => reportComponentProgress(event.sender, jobId, progress)
          )
        } finally {
          activeComponentDownloads.delete(jobId)
          job.finish()
        }
      })

      ipcMain.handle('components:cancel', async (event, rawJobId: unknown) => {
        const jobId = validateJobId(rawJobId)
        const job = activeComponentDownloads.get(jobId)
        if (job && job.sender.id === event.sender.id) job.controller.abort()
      })

      ipcMain.handle('components:remove', async (event, rawId: unknown) => {
        requireApplicationWindow(event.sender)
        await getComponentManager().remove(validateComponentId(rawId))
      })

      ipcMain.handle(
        'archive:readComicPage',
        async (_event, path: unknown, rawPageIndex: unknown) => {
          const authorizedPath = requireAuthorizedPath(path)
          const extension = extname(authorizedPath).slice(1).toLowerCase()
          if (extension !== 'cbz' && extension !== 'cbr') {
            throw new TypeError('Yalnızca CBZ/CBR çizgi roman arşivleri okunabilir.')
          }
          if (
            typeof rawPageIndex !== 'number' ||
            !Number.isSafeInteger(rawPageIndex) ||
            rawPageIndex < 0 ||
            rawPageIndex >= 10_000
          ) {
            throw new TypeError('Çizgi roman sayfa numarası geçersiz.')
          }
          return readComicPage(
            authorizedPath,
            extension === 'cbz' ? 'zip' : 'rar',
            rawPageIndex,
            requireToolPath('7z', getToolRuntime())
          )
        }
      )

      ipcMain.handle('tools:status', async (): Promise<ToolStatusSummary[]> => {
        const toolIds = ['ffmpeg', 'ffprobe', 'exiftool', '7z', 'magick'] as const
        const runtime = await getToolRuntimeAsync()
        const statuses = await Promise.all(toolIds.map((id) => getToolStatus(id, runtime)))
        return statuses.map(({ id, name, installed, version, error }) => ({
          id,
          name,
          installed,
          version,
          ...(error ? { error } : {})
        }))
      })

      ipcMain.handle('media:probe', async (_event, path: unknown) => {
        const authorizedPath = requireAuthorizedPath(path)
        const ffprobePath = requireToolPath('ffprobe', await getToolRuntimeAsync())
        return probeMediaFile(authorizedPath, ffprobePath)
      })

      ipcMain.handle('metadata:read', async (_event, path: unknown) => {
        const authorizedPath = requireAuthorizedPath(path)
        const exifToolPath = requireToolPath('exiftool', getToolRuntime())
        return readFileMetadata(authorizedPath, exifToolPath)
      })

      ipcMain.handle('conversion:media', async (event, path: unknown, rawJobId: unknown) => {
        const authorizedPath = requireAuthorizedPath(path)
        const jobId = validateJobId(rawJobId)
        const job = startConversion(event.sender, jobId)
        try {
          const runtime = await getToolRuntimeAsync()
          const converted = await convertMediaFile(authorizedPath, {
            cache: getConversionCache(),
            binaryPath: requireToolPath('ffmpeg', runtime),
            ffprobePath: resolveToolPath('ffprobe', runtime) ?? undefined,
            signal: job.controller.signal,
            onProgress: (percent) => reportConversionProgress(event.sender, jobId, percent)
          })
          const { token } = mediaRegistry.authorize(converted.path)
          return {
            mediaUrl: `app-file://${token}/media`,
            outputFormat: converted.outputFormat
          }
        } finally {
          activeConversions.delete(jobId)
          job.finish()
        }
      })

      ipcMain.handle(
        'conversion:image',
        async (event, path: unknown, rawPageIndex: unknown, rawJobId: unknown) => {
          const authorizedPath = requireAuthorizedPath(path)
          const extension = extname(authorizedPath).slice(1).toLowerCase()
          if (!imageMagickExtensions.has(extension) && !convertibleImageExtensions.has(extension)) {
            throw new TypeError('Bu görsel biçimi için dönüştürme desteklenmiyor.')
          }
          if (
            typeof rawPageIndex !== 'number' ||
            !Number.isSafeInteger(rawPageIndex) ||
            rawPageIndex < 0 ||
            rawPageIndex >= 100
          ) {
            throw new TypeError('Görsel sayfa numarası geçersiz.')
          }
          const pageIndex = rawPageIndex
          const jobId = validateJobId(rawJobId)
          const job = startConversion(event.sender, jobId)
          try {
            reportConversionProgress(event.sender, jobId, 0)
            if (rawImageExtensions.has(extension) && pageIndex === 0) {
              const preview = await extractRawEmbeddedPreview(
                authorizedPath,
                requireToolPath('exiftool', getToolRuntime()),
                job.controller.signal
              )
              if (preview) {
                reportConversionProgress(event.sender, jobId, 100)
                return {
                  content: preview.content,
                  pageCount: 1,
                  pageIndex: 0,
                  mimeType: 'image/jpeg' as const,
                  previewSource: 'embedded' as const
                }
              }
            }

            const runtime = await getToolRuntimeAsync()
            if (resolveToolPath('magick', runtime) && imageMagickExtensions.has(extension)) {
              try {
                const converted = await convertImageMagickFile(authorizedPath, pageIndex, {
                  cache: getConversionCache(),
                  runtime,
                  signal: job.controller.signal
                })
                const info = await stat(converted.path)
                if (info.size > MAX_CONVERTED_IMAGE_BYTES) {
                  throw new RangeError('Dönüştürülen görsel 100 MB renderer sınırını aşıyor.')
                }
                const content = new Uint8Array(await readFile(converted.path))
                reportConversionProgress(event.sender, jobId, 100)
                return {
                  content,
                  pageCount: converted.pageCount,
                  pageIndex: converted.pageIndex,
                  mimeType: 'image/png' as const,
                  previewSource: 'imagemagick' as const
                }
              } catch (error) {
                if (rawImageExtensions.has(extension)) {
                  throw new Error(
                    'Bu RAW formatı için gömülü JPEG önizlemesi bulunamadı ve ImageMagick bu dosyayı çözemedi.',
                    { cause: error }
                  )
                }
                throw error
              }
            }

            if (rawImageExtensions.has(extension)) {
              throw new Error(
                'Bu RAW formatı için önizleme bulunamadı; Hex görünümü ve metadata kullanılabilir.'
              )
            }
            if (!convertibleImageExtensions.has(extension)) {
              throw new Error('Bu görsel biçimini açmak için ImageMagick bulunamadı.')
            }
            if (pageIndex > 0)
              throw new RangeError('FFmpeg dönüşümünde sayfa gezinme desteklenmiyor.')
            const converted = await convertImageFile(authorizedPath, {
              cache: getConversionCache(),
              binaryPath: requireToolPath('ffmpeg', runtime),
              signal: job.controller.signal,
              onProgress: (percent) => reportConversionProgress(event.sender, jobId, percent)
            })
            const info = await stat(converted.path)
            if (info.size > MAX_CONVERTED_IMAGE_BYTES) {
              throw new RangeError('Dönüştürülen görsel 100 MB renderer sınırını aşıyor.')
            }
            const content = new Uint8Array(await readFile(converted.path))
            reportConversionProgress(event.sender, jobId, 100)
            return { content, pageCount: 1, pageIndex: 0, mimeType: 'image/png' as const }
          } finally {
            activeConversions.delete(jobId)
            job.finish()
          }
        }
      )

      ipcMain.handle('conversion:cancel', async (event, rawJobId: unknown) => {
        const jobId = validateJobId(rawJobId)
        const job = activeConversions.get(jobId)
        if (job && job.sender.id === event.sender.id) job.controller.abort()
      })

      const getExporterRuntime = async (): Promise<ExporterRuntime> => {
        const manager = getComponentManager()
        const [toolRuntime, componentStatuses, sofficePath, gsPath] = await Promise.all([
          getToolRuntimeAsync(),
          manager.getStatuses(),
          manager.getSofficePath(),
          manager.getGhostscriptPath()
        ])
        return {
          toolRuntime,
          componentStatuses,
          tempRoot: join(app.getPath('temp'), 'OpnexaViewer', 'export-staging'),
          sofficePath,
          gsPath
        }
      }

      ipcMain.handle('export:getTargets', async (event, path: unknown) => {
        requireApplicationWindow(event.sender)
        const authorizedPath = requireAuthorizedPath(path)
        const [sourceFile, runtime] = await Promise.all([
          inspectSourceFileForExport(authorizedPath),
          getExporterRuntime()
        ])
        return collectTargetsForFile(sourceFile, runtime)
      })

      ipcMain.handle(
        'export:pickDestination',
        async (event, rawSourcePath: unknown, rawTargetFormat: unknown) => {
          const window = BrowserWindow.fromWebContents(event.sender)
          if (!window) throw new Error('Bu pencere kaydetme penceresi açmaya yetkili değil.')
          const sourcePath = requireAuthorizedPath(rawSourcePath)
          if (typeof rawTargetFormat !== 'string' || !/^[a-z0-9.]{1,16}$/i.test(rawTargetFormat)) {
            throw new TypeError('Hedef format uzantısı geçersiz.')
          }
          const cleanExt = rawTargetFormat.toLowerCase().replace(/^\./, '')
          const sourceBase = basename(sourcePath).replace(/\.[^.]+$/, '') || 'converted'
          const defaultPath = join(dirname(sourcePath), `${sourceBase}.${cleanExt}`)
          const result = await dialog.showSaveDialog(window, {
            title: 'Dönüştürülen Dosyayı Kaydet',
            defaultPath,
            filters: [{ name: cleanExt.toUpperCase(), extensions: [cleanExt] }]
          })
          return {
            canceled: result.canceled,
            filePath: result.canceled ? null : result.filePath || null
          }
        }
      )

      ipcMain.handle('export:convert', async (event, rawRequest: unknown) => {
        requireApplicationWindow(event.sender)
        if (typeof rawRequest !== 'object' || rawRequest === null) {
          throw new TypeError('Dönüştürme isteği geçersiz.')
        }
        const req = rawRequest as Record<string, unknown>
        const sourcePath = requireAuthorizedPath(req.sourcePath)
        if (
          typeof req.outputPath !== 'string' ||
          req.outputPath.length === 0 ||
          req.outputPath.includes('\0') ||
          !isAbsolute(req.outputPath)
        ) {
          throw new TypeError('Geçerli bir mutlak çıktı dosya yolu gereklidir.')
        }
        if (typeof req.targetFormat !== 'string' || !/^[a-z0-9.]{1,16}$/i.test(req.targetFormat)) {
          throw new TypeError('Hedef format geçersiz.')
        }
        const jobId = validateJobId(req.jobId)
        const job = startConversion(event.sender, jobId)
        try {
          const runtime = await getExporterRuntime()
          const result = await exportFileToFormat({
            sourcePath,
            outputPath: resolve(req.outputPath),
            targetFormat: req.targetFormat,
            runtime,
            options:
              typeof req.options === 'object' && req.options !== null
                ? (req.options as Record<string, unknown>)
                : {},
            signal: job.controller.signal,
            onProgress: (percent, stage) => {
              if (event.sender.isDestroyed()) return
              event.sender.send('export:progress', { jobId, percent, stage })
            }
          })
          const authorizedOutputPath = await authorizeFilePath(result.outputPath)
          return { ...result, outputPath: authorizedOutputPath }
        } finally {
          activeConversions.delete(jobId)
          job.finish()
        }
      })

      ipcMain.handle('export:cancel', async (event, rawJobId: unknown) => {
        const jobId = validateJobId(rawJobId)
        const job = activeConversions.get(jobId)
        if (job && job.sender.id === event.sender.id) job.controller.abort()
      })

      ipcMain.handle(
        'edit:pickSaveAsPath',
        async (event, rawSourcePath: unknown, rawExtension: unknown) => {
          const window = BrowserWindow.fromWebContents(event.sender)
          if (!window) throw new Error('Bu pencere kaydetme penceresi açmaya yetkili değil.')
          const sourcePath = requireAuthorizedPath(rawSourcePath)
          const cleanExt =
            typeof rawExtension === 'string' && /^[a-z0-9.]{1,16}$/i.test(rawExtension)
              ? rawExtension.toLowerCase().replace(/^\./, '')
              : extname(sourcePath).slice(1).toLowerCase()
          const result = await dialog.showSaveDialog(window, {
            title: 'Farklı Kaydet',
            defaultPath: sourcePath,
            filters: cleanExt
              ? [{ name: cleanExt.toUpperCase(), extensions: [cleanExt] }]
              : undefined
          })
          if (result.canceled || !result.filePath) {
            return { canceled: true, filePath: null }
          }
          const authorizedPath = await authorizeFilePath(result.filePath)
          return { canceled: false, filePath: authorizedPath }
        }
      )

      ipcMain.handle('edit:saveText', async (event, rawPath: unknown, rawText: unknown) => {
        requireApplicationWindow(event.sender)
        const filePath = requireAuthorizedPath(rawPath)
        if (typeof rawText !== 'string') throw new TypeError('Geçersiz metin içeriği.')
        return atomicWriteTextFile(filePath, rawText)
      })

      ipcMain.handle('edit:saveBinary', async (event, rawPath: unknown, rawBytes: unknown) => {
        requireApplicationWindow(event.sender)
        const filePath = requireAuthorizedPath(rawPath)
        if (!(rawBytes instanceof Uint8Array)) {
          throw new TypeError('Geçersiz ikili içerik.')
        }
        return atomicWriteBinaryFile(filePath, rawBytes)
      })

      ipcMain.handle(
        'edit:saveWorkbook',
        async (event, rawPath: unknown, rawSheets: unknown, rawFormat: unknown) => {
          requireApplicationWindow(event.sender)
          const filePath = requireAuthorizedPath(rawPath)
          if (!Array.isArray(rawSheets)) throw new TypeError('Geçersiz tablo verisi.')
          if (
            rawFormat !== 'xlsx' &&
            rawFormat !== 'ods' &&
            rawFormat !== 'csv' &&
            rawFormat !== 'tsv'
          ) {
            throw new TypeError('Desteklenmeyen tablo kayıt biçimi.')
          }
          return saveWorkbookFile(filePath, rawSheets, rawFormat)
        }
      )

      ipcMain.handle(
        'edit:patchHex',
        async (event, rawSourcePath: unknown, rawOutputPath: unknown, rawPatches: unknown) => {
          requireApplicationWindow(event.sender)
          const sourcePath = requireAuthorizedPath(rawSourcePath)
          const outputPath = requireAuthorizedPath(rawOutputPath)
          if (!Array.isArray(rawPatches)) throw new TypeError('Geçersiz byte yama listesi.')
          return patchBinaryBytes(sourcePath, outputPath, rawPatches)
        }
      )

      createWindow()

      app.on('activate', function () {
        // On macOS it's common to re-create a window in the app when the
        // dock icon is clicked and there are no other windows open.
        if (BrowserWindow.getAllWindows().length === 0) createWindow()
      })
    })
    .catch((error: unknown) => {
      console.error('Uygulama başlatılamadı:', error)
      void getAppLogger().logError('startup', error)
      app.quit()
    })
}

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', (event) => {
  if (!conversionCache || cacheShutdownComplete) return
  event.preventDefault()
  if (cacheShutdownStarted) return
  cacheShutdownStarted = true
  const jobs = [
    ...activeConversions.values(),
    ...activeComponentDownloads.values(),
    ...activeHashJobs.values()
  ]
  for (const job of jobs) job.controller.abort()
  void Promise.all(jobs.map((job) => job.finished))
    .then(() => conversionCache?.clear())
    .catch((error: unknown) => {
      console.error('Dönüştürme cache’i temizlenemedi:', error)
    })
    .finally(() => {
      cacheShutdownComplete = true
      app.quit()
    })
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
