import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type { FileInfo } from '../shared/types'

// Custom APIs for renderer
const api = {
  openFile: (): Promise<FileInfo | null> => ipcRenderer.invoke('dialog:openFile'),
  getFileInfo: (path: string): Promise<FileInfo> => ipcRenderer.invoke('file:getInfo', path),
  getPathForFile: (file: File): string => webUtils.getPathForFile(file),
  readFile: (path: string, maxBytes: number): Promise<Uint8Array> =>
    ipcRenderer.invoke('file:read', path, maxBytes),
  readTextFile: (path: string, maxBytes: number): Promise<string> =>
    ipcRenderer.invoke('file:readText', path, maxBytes)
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
