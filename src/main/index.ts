import { app, shell, BrowserWindow, dialog, ipcMain, protocol } from 'electron'
import type { OpenDialogOptions } from 'electron'
import { createReadStream } from 'node:fs'
import { open, realpath, stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { extname, isAbsolute, join, resolve } from 'node:path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { detectFile, getFileErrorMessage } from './detect'
import { decodeText } from './textEncoding'
import { listArchiveEntries } from './archive'
import { MediaRegistry } from './mediaRegistry'
import type { FileInfo } from '../shared/types'

const MAX_FILE_BYTES = 512 * 1024 * 1024
const authorizedFiles = new Set<string>()
const mediaRegistry = new MediaRegistry()

const mediaMimeTypes: Record<string, string> = {
  aac: 'audio/aac',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  mkv: 'video/x-matroska',
  mp3: 'audio/mpeg',
  mp4: 'video/mp4',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
  webm: 'video/webm'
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
app.whenReady().then(() => {
  protocol.handle('app-file', handleMediaRequest)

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

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
