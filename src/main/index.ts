import { app, shell, BrowserWindow, dialog, ipcMain, protocol } from 'electron'
import type { OpenDialogOptions, WebContents } from 'electron'
import { createReadStream } from 'node:fs'
import { open, readFile, realpath, stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { extname, isAbsolute, join, resolve } from 'node:path'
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
import { getToolStatus, requireToolPath, resolveToolPath } from './tools/registry'
import type { ToolRuntime } from './tools/registry'
import { ComponentManager } from './components/manager'
import type { ComponentProgress } from './components/manager'
import { openOfficeFile } from './office/service'
import { readModelAsset, readModelFile } from './modelFiles'
import { inspectGISFile, openGISFile } from './gis'
import { openParquetDatabase, openSqliteDatabase, readSqliteDatabasePage } from './database'
import { parseExecutableFile } from './executable'
import { openDiskImageFile } from './diskImage'
import { openCadFile } from './cad'
import { openScientificFile } from './scientific'
import { openLegacyFormatFile } from './legacyFormats'
import {
  analyzeFileEntropy,
  computeFileHashes,
  extractFileStrings,
  getFileAnalysisInfo,
  readFileChunk,
  searchFileBytes
} from './analysis'
import type {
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
  DatabaseDocument,
  DatabasePage,
  GISDocument,
  HashProgress,
  LegacyDocument,
  ModelReadProgress,
  OptionalComponentStatus,
  OfficePreview,
  ScientificDocument,
  StringsExtractionResult,
  ToolStatusSummary
} from '../shared/types'
import { componentRegistry } from './components/registry'
import type { ComponentDefinition, ComponentId } from './components/registry'

const MAX_FILE_BYTES = 512 * 1024 * 1024
const MAX_CONVERTED_IMAGE_BYTES = 100 * 1024 * 1024
const rawImageExtensions = new Set([
  'arw',
  'cr2',
  'cr3',
  'dng',
  'nef',
  'orf',
  'pef',
  'raf',
  'rw2',
  'srw'
])
const authorizedFiles = new Set<string>()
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
let cacheShutdownStarted = false
let cacheShutdownComplete = false

const mediaMimeTypes: Record<string, string> = {
  aac: 'audio/aac',
  ac3: 'audio/ac3',
  amr: 'audio/amr',
  avi: 'video/x-msvideo',
  flv: 'video/x-flv',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  mp3: 'audio/mpeg',
  mp2: 'audio/mpeg',
  mp4: 'video/mp4',
  mpg: 'video/mpeg',
  mpeg: 'video/mpeg',
  ogg: 'audio/ogg',
  opus: 'audio/ogg',
  ts: 'video/mp2t',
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
  return info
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
  return {
    ...getToolRuntime(),
    componentMagickPath: await getComponentManager().getMagickPath()
  }
}

function buildComponentManager(componentDirectory: string): ComponentManager {
  const sevenZipPath = resolveToolPath('7z', getToolRuntime())
  const testUrl = process.env.TEST_IMAGEMAGICK_COMPONENT_URL
  const testSha = process.env.TEST_IMAGEMAGICK_COMPONENT_SHA256
  const testSize = Number(process.env.TEST_IMAGEMAGICK_COMPONENT_SIZE)

  if (
    process.env.NODE_ENV === 'test' &&
    testUrl &&
    testSha &&
    Number.isSafeInteger(testSize) &&
    testSize > 0
  ) {
    const registry: Record<ComponentId, ComponentDefinition> = {
      ...componentRegistry,
      imagemagick: {
        ...componentRegistry.imagemagick,
        url: testUrl,
        sha256: testSha,
        sizeBytes: testSize,
        allowedHosts: ['127.0.0.1', 'localhost']
      }
    }
    return new ComponentManager(componentDirectory, {
      registry,
      sevenZipPath,
      allowHttpLoopbackForTests: true
    })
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
  if (value !== 'libreoffice' && value !== 'imagemagick') {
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

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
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

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app
  .whenReady()
  .then(() => {
    protocol.handle('app-file', handleMediaRequest)
    conversionCache = new ConversionCache(
      join(app.getPath('temp'), 'EveryFileTypeOpen', 'conversion-cache')
    )
    const componentDirectory =
      process.env.NODE_ENV === 'test'
        ? join(app.getPath('temp'), 'EveryFileTypeOpen', 'test-components')
        : join(app.getPath('userData'), 'components')
    componentManager = buildComponentManager(componentDirectory)

    // Set app user model id for windows
    electronApp.setAppUserModelId('com.electron')

    // Default open or close DevTools by F12 in development
    // and ignore CommandOrControl + R in production.
    // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
    app.on('browser-window-created', (_, window) => {
      optimizer.watchWindowShortcuts(window)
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
      if (['db', 'db3', 's3db', 'sl3', 'sqlite', 'sqlite3'].includes(extension)) {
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
        if (
          !['db', 'db3', 's3db', 'sl3', 'sqlite', 'sqlite3'].includes(
            extname(authorizedPath).slice(1).toLowerCase()
          )
        ) {
          throw new TypeError('Sayfalı satır okuma yalnızca SQLite için desteklenir.')
        }
        return readSqliteDatabasePage(authorizedPath, tableName, page, search)
      }
    )

    ipcMain.handle('gis:open', async (event, path: unknown): Promise<GISDocument> => {
      requireApplicationWindow(event.sender)
      const authorizedPath = requireAuthorizedPath(path)
      return openGISFile(authorizedPath)
    })

    ipcMain.handle('executable:open', async (event, path: unknown): Promise<ExecutableDocument> => {
      requireApplicationWindow(event.sender)
      const authorizedPath = requireAuthorizedPath(path)
      return parseExecutableFile(authorizedPath)
    })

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

    ipcMain.handle('scientific:open', async (event, path: unknown): Promise<ScientificDocument> => {
      requireApplicationWindow(event.sender)
      const authorizedPath = requireAuthorizedPath(path)
      return openScientificFile(authorizedPath)
    })

    ipcMain.handle('legacy:open', async (event, path: unknown): Promise<LegacyDocument> => {
      requireApplicationWindow(event.sender)
      const authorizedPath = requireAuthorizedPath(path)
      return openLegacyFormatFile(authorizedPath)
    })

    ipcMain.handle(
      'analysis:readChunk',
      async (event, path: unknown, offset: unknown, length: unknown): Promise<FileChunkResult> => {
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

    ipcMain.handle('components:list', async (event): Promise<OptionalComponentStatus[]> => {
      requireApplicationWindow(event.sender)
      return getComponentManager().getStatuses()
    })

    ipcMain.handle('components:install', async (event, rawId: unknown, rawJobId: unknown) => {
      const componentId = validateComponentId(rawId)
      const jobId = validateJobId(rawJobId)
      const job = startComponentDownload(event.sender, jobId)
      try {
        return await getComponentManager().install(componentId, job.controller.signal, (progress) =>
          reportComponentProgress(event.sender, jobId, progress)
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
      const ffprobePath = requireToolPath('ffprobe', getToolRuntime())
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
        const converted = await convertMediaFile(authorizedPath, {
          cache: getConversionCache(),
          binaryPath: requireToolPath('ffmpeg', getToolRuntime()),
          ffprobePath: resolveToolPath('ffprobe', getToolRuntime()) ?? undefined,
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

    createWindow()

    app.on('activate', function () {
      // On macOS it's common to re-create a window in the app when the
      // dock icon is clicked and there are no other windows open.
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
  .catch((error: unknown) => {
    console.error('Uygulama başlatılamadı:', error)
    app.quit()
  })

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
