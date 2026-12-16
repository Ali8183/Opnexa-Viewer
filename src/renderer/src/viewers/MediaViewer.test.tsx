// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FileInfo } from '../../../shared/types'
import { MediaViewerView } from './MediaViewer'

const audioFile: FileInfo = {
  path: '/test/unsupported.mp3',
  name: 'unsupported.mp3',
  extension: 'mp3',
  size: 12,
  mimeType: 'audio/mpeg',
  detectedFormat: 'mp3',
  detectionSource: 'magic',
  mediaUrl: 'app-file://test-token/media'
}

let api: Window['api']

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('probably')
  api = {
    openFile: vi.fn().mockResolvedValue(null),
    openFiles: vi.fn().mockResolvedValue([]),
    openFolder: vi.fn().mockResolvedValue(null),
    readFolderDir: vi.fn(),
    openFolderFile: vi.fn(),
    getRecents: vi.fn().mockResolvedValue([]),
    openRecent: vi.fn(),
    removeRecent: vi.fn().mockResolvedValue([]),
    clearRecents: vi.fn().mockResolvedValue([]),
    getSettings: vi.fn(),
    updateSettings: vi.fn(),
    showInFolder: vi.fn(),
    openWithDefault: vi.fn(),
    consumeInitialFiles: vi.fn().mockResolvedValue([]),
    getMemoryUsage: vi.fn(),
    onOpenExternalFile: vi.fn().mockReturnValue(() => undefined),
    getFileInfo: vi.fn(),
    getPathForFile: vi.fn(),
    readFile: vi.fn(),
    readTextFile: vi.fn(),
    readModelFile: vi.fn(),
    readModelAsset: vi.fn(),
    onModelReadProgress: vi.fn().mockReturnValue(() => undefined),
    openDatabase: vi.fn(),
    readDatabasePage: vi.fn(),
    openGIS: vi.fn(),
    openExecutable: vi.fn(),
    openDiskImage: vi.fn(),
    openCad: vi.fn(),
    tessellateCad: vi.fn(),
    openChm: vi.fn(),
    readChmPage: vi.fn(),
    openPst: vi.fn(),
    readPstFolder: vi.fn(),
    readPstMessage: vi.fn(),
    openBlend: vi.fn(),
    openScientific: vi.fn(),
    openLegacy: vi.fn(),
    readFileChunk: vi.fn(),
    searchFile: vi.fn(),
    extractStrings: vi.fn(),
    analyzeEntropy: vi.fn(),
    getFileAnalysisInfo: vi.fn(),
    computeFileHashes: vi.fn(),
    cancelHashComputation: vi.fn().mockResolvedValue(undefined),
    onHashProgress: vi.fn().mockReturnValue(() => undefined),
    listArchive: vi.fn(),
    openEbook: vi.fn(),
    openOffice: vi.fn(),
    openPostScript: vi.fn(),
    getComponentStatuses: vi.fn().mockResolvedValue([]),
    installComponent: vi.fn(),
    cancelComponentInstall: vi.fn().mockResolvedValue(undefined),
    removeComponent: vi.fn().mockResolvedValue(undefined),
    onComponentProgress: vi.fn().mockReturnValue(() => undefined),
    readComicPage: vi.fn(),
    convertMedia: vi.fn().mockResolvedValue({
      mediaUrl: 'app-file://converted-token/media',
      outputFormat: 'mp3'
    }),
    convertImage: vi.fn(),
    cancelConversion: vi.fn().mockResolvedValue(undefined),
    onConversionProgress: vi.fn().mockReturnValue(() => undefined),
    getMediaInfo: vi.fn().mockResolvedValue({
      durationSeconds: 1,
      bitrate: 128000,
      streams: [
        {
          type: 'audio',
          codec: 'aac',
          width: null,
          height: null,
          bitrate: null,
          sampleRate: 44100,
          channels: 2
        }
      ]
    }),
    readMetadata: vi.fn().mockResolvedValue([]),
    getToolStatuses: vi.fn().mockResolvedValue([]),
    getAboutInfo: vi.fn().mockResolvedValue({
      name: 'Opnexa Viewer',
      version: '1.0.0',
      description: 'Test',
      electronVersion: '44',
      chromiumVersion: '134',
      nodeVersion: '22',
      licensesMarkdown: ''
    }),
    checkForUpdates: vi.fn().mockResolvedValue({
      status: 'not-configured',
      currentVersion: '1.0.0',
      message: 'Depo adresi yapılandırılmadı.'
    }),
    openReleasePage: vi.fn().mockResolvedValue(undefined),
    getExportTargets: vi.fn().mockResolvedValue([]),
    pickExportDestination: vi.fn().mockResolvedValue({ canceled: true }),
    exportFile: vi.fn().mockResolvedValue({
      outputPath: '',
      targetFormat: '',
      bytesWritten: 0,
      engine: 'builtin'
    }),
    cancelExport: vi.fn().mockResolvedValue(undefined),
    onExportProgress: vi.fn().mockReturnValue(() => {}),
    pickSaveAsPath: vi.fn().mockResolvedValue({ canceled: true, filePath: null }),
    saveTextFile: vi.fn().mockResolvedValue({ filePath: '', bytesWritten: 0, modifiedAt: 0 }),
    saveBinaryFile: vi.fn().mockResolvedValue({ filePath: '', bytesWritten: 0, modifiedAt: 0 }),
    saveWorkbookFile: vi.fn().mockResolvedValue({ filePath: '', bytesWritten: 0, modifiedAt: 0 }),
    patchBinaryFile: vi.fn().mockResolvedValue({ filePath: '', bytesWritten: 0, modifiedAt: 0 })
  }
  Object.defineProperty(window, 'api', { configurable: true, value: api })
  Object.defineProperty(window.crypto, 'randomUUID', {
    configurable: true,
    value: () => 'media-job-id'
  })
})

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(window, 'api')
})

describe('MediaViewerView', () => {
  it('shows stream details and offers conversion for an unsupported codec', async () => {
    render(<MediaViewerView file={audioFile} />)

    const audio = screen.getByTestId('audio-player')
    expect(audio.getAttribute('src')).toBe(audioFile.mediaUrl)
    await waitFor(() => expect(api.getMediaInfo).toHaveBeenCalledWith(audioFile.path))

    fireEvent.error(audio)
    expect(screen.getByRole('alert').textContent).toBe(
      'Bu format doğrudan oynatılamıyor, dönüştürme gerekir.'
    )
    expect(screen.getByText('Süre: 1.00 sn')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Dönüştürerek aç' })).toBeTruthy()
  })

  it('loads the converted stream after the conversion action', async () => {
    render(<MediaViewerView file={audioFile} />)
    fireEvent.error(screen.getByTestId('audio-player'))
    fireEvent.click(screen.getByRole('button', { name: 'Dönüştürerek aç' }))

    await waitFor(() =>
      expect(api.convertMedia).toHaveBeenCalledWith(audioFile.path, 'media-job-id')
    )
    await waitFor(() =>
      expect(screen.getByTestId('audio-player').getAttribute('src')).toBe(
        'app-file://converted-token/media'
      )
    )
  })

  it('offers conversion proactively when Chromium does not support the MIME type', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('')
    const file: FileInfo = {
      ...audioFile,
      path: '/test/unsupported.avi',
      name: 'unsupported.avi',
      extension: 'avi',
      mimeType: 'video/x-msvideo',
      detectedFormat: 'avi',
      mediaUrl: 'app-file://avi-token/media'
    }

    render(<MediaViewerView file={file} />)

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(
        'Bu format doğrudan oynatılamıyor, dönüştürme gerekir.'
      )
    })
    expect(screen.getByRole('button', { name: 'Dönüştürerek aç' })).toBeTruthy()
  })

  it('prompts to download FFmpeg when unplayable and configured=true, or shows Hex fallback when unconfigured', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('')
    ;(api.getComponentStatuses as ReturnType<typeof vi.fn>).mockResolvedValueOnce([
      {
        id: 'ffmpeg',
        name: 'FFmpeg (LGPL)',
        version: '8.1.4',
        sizeBytes: 81_596_952,
        installed: false,
        configured: true
      }
    ])
    const openAsHex = vi.fn()
    render(
      <MediaViewerView
        file={{ ...audioFile, extension: 'avi', mimeType: 'video/x-msvideo' }}
        context={{ openAsHex } as unknown as import('../../../shared/types').ViewerRenderContext}
      />
    )

    await waitFor(() =>
      expect(screen.getByText(/FFmpeg bileşeni gerekli \(~78 MB\)\. İndirilsin mi\?/)).toBeTruthy()
    )
    expect(screen.getByRole('button', { name: 'İndir' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Hex olarak aç' }))
    expect(openAsHex).toHaveBeenCalledTimes(1)

    cleanup()
    ;(api.getComponentStatuses as ReturnType<typeof vi.fn>).mockResolvedValueOnce([
      {
        id: 'ffmpeg',
        name: 'FFmpeg (LGPL)',
        version: 'yapılandırılmadı',
        sizeBytes: 0,
        installed: false,
        configured: false
      }
    ])
    render(
      <MediaViewerView file={{ ...audioFile, extension: 'avi', mimeType: 'video/x-msvideo' }} />
    )
    await waitFor(() =>
      expect(
        screen.getByText('FFmpeg (LGPL) bileşeni bu platform için yapılandırılmadı.')
      ).toBeTruthy()
    )
  })
})
