import { app, shell, BrowserWindow, dialog, ipcMain } from 'electron'
import type { OpenDialogOptions } from 'electron'
import { open } from 'node:fs/promises'
import { join } from 'node:path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { detectFile, getFileErrorMessage } from './detect'
import { decodeText } from './textEncoding'

const MAX_FILE_BYTES = 512 * 1024 * 1024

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

    return detectFile(result.filePaths[0])
  })

  ipcMain.handle('file:getInfo', async (_event, path: string) => {
    if (typeof path !== 'string' || path.length === 0) {
      throw new TypeError('Dosya yolu geçersiz.')
    }
    return detectFile(path)
  })

  ipcMain.handle('file:read', async (_event, path: string, maxBytes: number) => {
    if (typeof path !== 'string' || !Number.isInteger(maxBytes) || maxBytes < 0) {
      throw new TypeError('Dosya yolu veya okunacak bayt sayısı geçersiz.')
    }
    if (maxBytes > MAX_FILE_BYTES) {
      throw new RangeError('Dosya 512 MB okuma sınırını aşıyor.')
    }

    try {
      const file = await open(path, 'r')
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
      const file = await open(path, 'r')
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
