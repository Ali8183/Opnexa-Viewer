import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Server } from 'node:http'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { runExecutable } from '../tools/run'
import { ComponentManager } from './manager'
import {
  componentRegistry,
  type ComponentArtifactDefinition,
  type ComponentDefinition
} from './registry'

const payload = Buffer.from('fake LibreOffice package payload')
const require = createRequire(import.meta.url)
const sevenZipPath = (require('7zip-bin') as { path7za?: string }).path7za ?? null

describe('ComponentManager', () => {
  let server: Server
  let root: string
  let url: string
  let respond: (
    request: import('node:http').IncomingMessage,
    response: import('node:http').ServerResponse
  ) => void

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'components-test-'))
    respond = (_request, response) => {
      response.writeHead(200, { 'content-length': payload.length })
      response.end(payload)
    }
    server = createServer((request, response) => respond(request, response))
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address() as AddressInfo
    url = `http://127.0.0.1:${address.port}/libreoffice.msi`
  })

  afterEach(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    )
    await rm(root, { recursive: true, force: true })
  })

  function definition(overrides: Partial<ComponentArtifactDefinition> = {}): ComponentDefinition {
    return {
      id: 'libreoffice',
      name: 'LibreOffice test',
      installationFolderName: 'libreoffice',
      platforms: {
        'win32-x64': {
          version: 'test',
          url,
          sha256: createHash('sha256').update(payload).digest('hex'),
          sizeBytes: payload.length,
          archiveType: 'msi',
          executableName: 'soffice.exe',
          allowedHosts: ['127.0.0.1'],
          ...overrides
        }
      }
    }
  }

  function manager(
    component: ComponentDefinition = definition(),
    runInstaller = async (_msi: string, target: string): Promise<void> => {
      const programDirectory = join(target, 'program')
      await mkdir(programDirectory, { recursive: true })
      await writeFile(join(programDirectory, 'soffice.exe'), 'test executable')
    },
    allowHttpLoopbackForTests = true
  ): ComponentManager {
    return new ComponentManager(root, {
      registry: { libreoffice: component },
      platform: 'win32',
      arch: 'x64',
      allowHttpLoopbackForTests,
      runInstaller
    })
  }

  it('downloads, verifies, installs, reports status and removes the component', async () => {
    const progress: number[] = []
    const componentManager = manager()

    const status = await componentManager.install('libreoffice', undefined, (update) => {
      progress.push(update.percent)
    })

    expect(status.installed).toBe(true)
    expect(status.configured).toBe(true)
    expect(progress.at(-1)).toBe(100)
    expect(await componentManager.getSofficePath()).toContain('soffice.exe')
    await componentManager.remove('libreoffice')
    expect((await componentManager.getStatus('libreoffice')).installed).toBe(false)
  })

  it('rejects a mismatched SHA-256 and removes partial installation files', async () => {
    const componentManager = manager(definition({ sha256: '0'.repeat(64) }))

    await expect(componentManager.install('libreoffice')).rejects.toThrow(/SHA-256/)
    expect(await componentManager.getSofficePath()).toBeNull()
    await expect(readdir(root)).resolves.toEqual([])
  })

  it('cancels an active download and removes its staging data', async () => {
    respond = (_request, response) => {
      response.writeHead(200, { 'content-length': payload.length })
      response.write(payload.subarray(0, 4))
      setTimeout(() => response.end(payload.subarray(4)), 500)
    }
    const controller = new AbortController()
    const install = manager().install('libreoffice', controller.signal)
    await new Promise((resolve) => setTimeout(resolve, 50))
    controller.abort()

    await expect(install).rejects.toThrow()
    await expect(readdir(root)).resolves.toEqual([])
  })

  it('rejects an interrupted response and cleans the temporary download', async () => {
    respond = (_request, response) => {
      response.writeHead(200, { 'content-length': payload.length + 20 })
      response.write(payload.subarray(0, 4))
      response.destroy()
    }

    await expect(manager().install('libreoffice')).rejects.toThrow()
    await expect(readdir(root)).resolves.toEqual([])
  })

  it('rejects non-allowlisted and production HTTP URLs before connecting', async () => {
    const blocked = manager(definition({ url: 'http://example.invalid/component.msi' }))
    await expect(blocked.install('libreoffice')).rejects.toThrow(/HTTPS\/izin verilen alan adı/)

    const productionHttp = manager(definition(), undefined, false)
    await expect(productionHttp.install('libreoffice')).rejects.toThrow(
      /HTTPS\/izin verilen alan adı/
    )
  })

  it('rejects redirects to hosts outside the allowlist', async () => {
    respond = (_request, response) => {
      response.writeHead(302, { location: 'https://example.invalid/payload' })
      response.end()
    }
    await expect(manager().install('libreoffice')).rejects.toThrow(/HTTPS\/izin verilen alan adı/)
  })

  it('validates all built-in component registry definitions across platforms', () => {
    expect(Object.keys(componentRegistry).sort()).toEqual([
      'ffmpeg',
      'ghostscript',
      'imagemagick',
      'libreoffice'
    ])
    for (const entry of Object.values(componentRegistry)) {
      const artifacts = Object.values(entry.platforms)
      expect(artifacts.length).toBeGreaterThan(0)
      for (const artifact of artifacts) {
        const parsedUrl = new URL(artifact.url)
        expect(parsedUrl.protocol).toBe('https:')
        expect(artifact.allowedHosts).toContain(parsedUrl.hostname.toLowerCase())
        expect(artifact.sha256).toMatch(/^[a-f0-9]{64}$/)
        expect(artifact.sizeBytes).toBeGreaterThan(0)
        expect(artifact.executableName).toBeTruthy()
        expect(['msi', '7z', 'zip', 'tar.xz']).toContain(artifact.archiveType)
      }
    }
    expect(componentRegistry.imagemagick.platforms['win32-x64']?.archiveType).toBe('7z')
    expect(componentRegistry.imagemagick.platforms['win32-x64']?.executableName).toBe('magick.exe')
    expect(componentRegistry.ffmpeg.platforms['win32-x64']?.executableName).toBe('ffmpeg.exe')
    expect(componentRegistry.ffmpeg.platforms['win32-x64']?.probeExecutableName).toBe('ffprobe.exe')
  })

  it('reports configured=false cleanly on unconfigured platforms like macOS', async () => {
    const macManager = new ComponentManager(root, { platform: 'darwin', arch: 'arm64' })
    const statuses = await macManager.getStatuses()
    expect(statuses.every((item) => item.configured === false && item.installed === false)).toBe(
      true
    )
    expect(await macManager.getFfmpegPath()).toBeNull()
    expect(await macManager.getSofficePath()).toBeNull()
    await expect(macManager.install('ffmpeg')).rejects.toThrow(/yapılandırılmadı/)
  })

  it('downloads and extracts a 7z/zip component such as ImageMagick and FFmpeg', async () => {
    if (!sevenZipPath) throw new Error('7za.exe test fixture is unavailable.')
    const sourceDir = join(root, 'archive-src')
    const archivePath = join(root, 'ffmpeg.zip')
    await mkdir(sourceDir, { recursive: true })
    await writeFile(join(sourceDir, 'ffmpeg.exe'), 'fake ffmpeg binary')
    await writeFile(join(sourceDir, 'ffprobe.exe'), 'fake ffprobe binary')
    await runExecutable(sevenZipPath, [
      'a',
      '-y',
      archivePath,
      join(sourceDir, 'ffmpeg.exe'),
      join(sourceDir, 'ffprobe.exe')
    ])
    const archiveBytes = await readFile(archivePath)

    respond = (_request, response) => {
      response.writeHead(200, { 'content-length': archiveBytes.length })
      response.end(archiveBytes)
    }

    const component: ComponentDefinition = {
      id: 'ffmpeg',
      name: 'FFmpeg test',
      installationFolderName: 'ffmpeg',
      platforms: {
        'win32-x64': {
          version: '8.1.4',
          url: url.replace('/libreoffice.msi', '/ffmpeg.zip'),
          sha256: createHash('sha256').update(archiveBytes).digest('hex'),
          sizeBytes: archiveBytes.length,
          archiveType: 'zip',
          executableName: 'ffmpeg.exe',
          probeExecutableName: 'ffprobe.exe',
          allowedHosts: ['127.0.0.1']
        }
      }
    }
    const componentManager = new ComponentManager(root, {
      registry: { ffmpeg: component },
      platform: 'win32',
      arch: 'x64',
      allowHttpLoopbackForTests: true,
      sevenZipPath
    })

    const status = await componentManager.install('ffmpeg')
    expect(status.installed).toBe(true)
    expect(await componentManager.getFfmpegPath()).toContain('ffmpeg.exe')
    expect(await componentManager.getFfprobePath()).toContain('ffprobe.exe')
    await componentManager.remove('ffmpeg')
    expect(await componentManager.getFfmpegPath()).toBeNull()
  })

  it('retries up to 3 times on transient network interruptions and succeeds', async () => {
    let calls = 0
    respond = (_request, response) => {
      calls += 1
      if (calls === 1) {
        response.writeHead(200, { 'content-length': payload.length })
        response.write(payload.subarray(0, 4))
        response.destroy()
        return
      }
      response.writeHead(200, { 'content-length': payload.length })
      response.end(payload)
    }

    const status = await manager().install('libreoffice')
    expect(status.installed).toBe(true)
    expect(calls).toBe(2)
  })

  it('resumes interrupted downloads with HTTP Range (206 Partial Content) and verifies full SHA-256', async () => {
    const seenRanges: Array<string | undefined> = []
    respond = (request, response) => {
      const rangeHeader = request.headers.range
      seenRanges.push(rangeHeader)
      if (!rangeHeader) {
        response.writeHead(200, {
          'content-length': payload.length,
          'accept-ranges': 'bytes'
        })
        response.write(payload.subarray(0, 10))
        setTimeout(() => response.destroy(), 20)
        return
      }
      const match = /^bytes=(\d+)-$/.exec(rangeHeader)
      const start = match ? Number(match[1]) : 0
      const slice = payload.subarray(start)
      response.writeHead(206, {
        'content-length': slice.length,
        'content-range': `bytes ${start}-${payload.length - 1}/${payload.length}`
      })
      response.end(slice)
    }

    const status = await manager().install('libreoffice')
    expect(status.installed).toBe(true)
    expect(seenRanges).toEqual([undefined, 'bytes=10-'])
    await expect(readdir(root)).resolves.toEqual(['libreoffice'])
  })
})
