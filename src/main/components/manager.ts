import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises'
import { request as httpRequest, type IncomingMessage, type OutgoingHttpHeaders } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { dirname, join } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { runExecutable } from '../tools/run'
import { componentRegistry } from './registry'
import type { ComponentDefinition, ComponentId } from './registry'

const MAX_REDIRECTS = 5
const MAX_DOWNLOAD_ATTEMPTS = 3
const INSTALL_TIMEOUT_MS = 15 * 60 * 1000
const HASH_PATTERN = /^[a-f0-9]{64}$/
const ID_PATTERN = /^[a-z0-9-]{1,40}$/
const REDIRECT_STATUS_CODES = new Set([301, 302, 303, 307, 308])
const TRANSIENT_NETWORK_CODES = new Set([
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
  'EAI_AGAIN',
  'ENOTFOUND',
  'ECONNABORTED',
  'ERR_STREAM_PREMATURE_CLOSE'
])

export interface ComponentProgress {
  componentId: ComponentId
  percent: number
}

export interface ComponentStatus {
  id: ComponentId
  name: string
  version: string
  sizeBytes: number
  installed: boolean
}

export interface ComponentManagerOptions {
  registry?: Readonly<Partial<Record<ComponentId, ComponentDefinition>>>
  platform?: NodeJS.Platform
  allowHttpLoopbackForTests?: boolean
  sevenZipPath?: string | null
  runInstaller?: (
    archivePath: string,
    targetDirectory: string,
    signal?: AbortSignal,
    definition?: ComponentDefinition
  ) => Promise<void>
}

export class ComponentManager {
  private readonly registry: Readonly<Partial<Record<ComponentId, ComponentDefinition>>>
  private readonly platform: NodeJS.Platform
  private readonly allowHttpLoopbackForTests: boolean
  private readonly sevenZipPath: string | null
  private readonly customRunInstaller?: ComponentManagerOptions['runInstaller']

  constructor(
    readonly componentsDirectory: string,
    options: ComponentManagerOptions = {}
  ) {
    this.registry = options.registry ?? componentRegistry
    this.platform = options.platform ?? process.platform
    this.allowHttpLoopbackForTests = options.allowHttpLoopbackForTests ?? false
    this.sevenZipPath = options.sevenZipPath ?? null
    this.customRunInstaller = options.runInstaller
  }

  async getStatuses(): Promise<ComponentStatus[]> {
    const ids = Object.keys(this.registry) as ComponentId[]
    return Promise.all(ids.map((id) => this.getStatus(id)))
  }

  async getStatus(id: ComponentId): Promise<ComponentStatus> {
    const definition = this.getDefinition(id)
    const installed =
      (await this.findExecutablePath(
        this.getInstallDirectory(definition),
        definition.executableName
      )) !== null
    return {
      id,
      name: definition.name,
      version: definition.version,
      sizeBytes: definition.sizeBytes,
      installed
    }
  }

  async getExecutablePath(id: ComponentId): Promise<string | null> {
    const definition = this.registry[id]
    if (!definition) return null
    return this.findExecutablePath(this.getInstallDirectory(definition), definition.executableName)
  }

  async getSofficePath(): Promise<string | null> {
    return this.getExecutablePath('libreoffice')
  }

  async getMagickPath(): Promise<string | null> {
    return this.getExecutablePath('imagemagick')
  }

  async getGhostscriptPath(): Promise<string | null> {
    return this.getExecutablePath('ghostscript')
  }

  async install(
    id: ComponentId,
    signal?: AbortSignal,
    onProgress: (progress: ComponentProgress) => void = () => undefined
  ): Promise<ComponentStatus> {
    const definition = this.getDefinition(id)
    this.validateDefinition(definition)
    if (this.platform !== 'win32' || process.arch !== 'x64') {
      throw new Error(`${definition.name} bileşeni yalnızca Windows x64 için yapılandırıldı.`)
    }
    if (signal?.aborted) throw abortError(signal)
    if ((await this.getStatus(id)).installed) return this.getStatus(id)

    await mkdir(this.componentsDirectory, { recursive: true })
    const stagingDirectory = join(this.componentsDirectory, `.staging-${randomUUID()}`)
    const archiveFilename = definition.archiveType === '7z' ? 'component.7z' : 'component.msi'
    const archivePath = join(stagingDirectory, archiveFilename)
    const payloadDirectory = join(stagingDirectory, 'payload')

    try {
      await mkdir(payloadDirectory, { recursive: true })
      await this.download(definition, archivePath, signal, onProgress)
      if (signal?.aborted) throw abortError(signal)
      onProgress({ componentId: id, percent: 90 })
      await this.extractArchive(archivePath, payloadDirectory, definition, signal)
      if (signal?.aborted) throw abortError(signal)
      if (!(await this.findExecutablePath(payloadDirectory, definition.executableName))) {
        throw new Error(
          `${definition.name} çıkarıldı ancak ${definition.executableName} bulunamadı.`
        )
      }

      const installDirectory = this.getInstallDirectory(definition)
      await mkdir(dirname(installDirectory), { recursive: true })
      await rm(installDirectory, { recursive: true, force: true })
      await rename(payloadDirectory, installDirectory)
      onProgress({ componentId: id, percent: 100 })
      return this.getStatus(id)
    } finally {
      await rm(stagingDirectory, { recursive: true, force: true })
    }
  }

  async remove(id: ComponentId): Promise<void> {
    const definition = this.getDefinition(id)
    await rm(this.getInstallDirectory(definition), { recursive: true, force: true })
  }

  private async extractArchive(
    archivePath: string,
    targetDirectory: string,
    definition: ComponentDefinition,
    signal?: AbortSignal
  ): Promise<void> {
    if (this.customRunInstaller) {
      await this.customRunInstaller(archivePath, targetDirectory, signal, definition)
      return
    }
    if (definition.archiveType === '7z') {
      await extractWithSevenZip(archivePath, targetDirectory, this.sevenZipPath, signal)
      return
    }
    await installWithMsiExec(archivePath, targetDirectory, signal)
  }

  private getDefinition(id: ComponentId): ComponentDefinition {
    if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
      throw new TypeError('Bileşen kimliği geçersiz.')
    }
    const definition = this.registry[id as ComponentId]
    if (!definition) throw new TypeError('Bileşen bulunamadı.')
    return definition
  }

  private getInstallDirectory(definition: ComponentDefinition): string {
    if (
      !ID_PATTERN.test(definition.installationFolderName) ||
      !/^[a-zA-Z0-9._-]{1,32}$/.test(definition.version)
    ) {
      throw new TypeError('Bileşen kurulum klasörü veya sürümü geçersiz.')
    }
    return join(this.componentsDirectory, definition.installationFolderName, definition.version)
  }

  private validateDefinition(definition: ComponentDefinition): void {
    if (
      !HASH_PATTERN.test(definition.sha256) ||
      !Number.isSafeInteger(definition.sizeBytes) ||
      definition.sizeBytes < 1
    ) {
      throw new TypeError('Bileşen doğrulama bilgileri geçersiz.')
    }
    this.validateUrl(new URL(definition.url), definition)
  }

  private validateUrl(url: URL, definition: ComponentDefinition): void {
    const isHttps = url.protocol === 'https:'
    const isTestLoopback =
      this.allowHttpLoopbackForTests &&
      url.protocol === 'http:' &&
      (url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '[::1]')
    if (
      url.username ||
      url.password ||
      url.hash ||
      (!isHttps && !isTestLoopback) ||
      (isHttps && !definition.allowedHosts.includes(url.hostname.toLowerCase()))
    ) {
      throw new Error('Bileşen indirme adresi HTTPS/izin verilen alan adı koşulunu sağlamıyor.')
    }
  }

  private async download(
    definition: ComponentDefinition,
    targetPath: string,
    signal: AbortSignal | undefined,
    onProgress: (progress: ComponentProgress) => void
  ): Promise<void> {
    const downloadsDir = join(this.componentsDirectory, '.downloads')
    const partPath = join(downloadsDir, `${definition.id}-${definition.version}.part`)
    await mkdir(downloadsDir, { recursive: true })
    let lastError: unknown
    try {
      for (let attempt = 1; attempt <= MAX_DOWNLOAD_ATTEMPTS; attempt += 1) {
        if (signal?.aborted) throw abortError(signal)
        try {
          await this.downloadOnce(definition, partPath, targetPath, signal, onProgress)
          return
        } catch (error) {
          lastError = error
          if (
            signal?.aborted ||
            !isRetryableDownloadError(error) ||
            attempt === MAX_DOWNLOAD_ATTEMPTS
          ) {
            await rm(partPath, { force: true })
            throw error
          }
          const delayMs = this.allowHttpLoopbackForTests ? 50 * attempt : 1000 * attempt
          await sleepWithAbort(delayMs, signal)
        }
      }
      throw lastError
    } finally {
      await rm(partPath, { force: true }).catch(() => undefined)
      await rm(downloadsDir, { recursive: true, force: true }).catch(() => undefined)
    }
  }

  private async downloadOnce(
    definition: ComponentDefinition,
    partPath: string,
    targetPath: string,
    signal: AbortSignal | undefined,
    onProgress: (progress: ComponentProgress) => void
  ): Promise<void> {
    let existingBytes = await getExistingFileSize(partPath)
    if (existingBytes > definition.sizeBytes) {
      await rm(partPath, { force: true })
      existingBytes = 0
    }

    if (existingBytes < definition.sizeBytes) {
      const requestHeaders: OutgoingHttpHeaders =
        existingBytes > 0 ? { Range: `bytes=${existingBytes}-` } : {}
      let response = await this.request(
        new URL(definition.url),
        definition,
        signal,
        0,
        requestHeaders
      )

      if (response.statusCode === 416 && existingBytes > 0) {
        response.resume()
        await rm(partPath, { force: true })
        existingBytes = 0
        response = await this.request(new URL(definition.url), definition, signal, 0)
      }

      if (response.statusCode !== 200 && response.statusCode !== 206) {
        response.resume()
        throw new Error(`Bileşen indirme isteği HTTP ${response.statusCode ?? 'hatası'} döndürdü.`)
      }

      const isPartial = existingBytes > 0 && response.statusCode === 206
      if (isPartial) {
        const contentRange = response.headers['content-range']
        const rangeMatch =
          typeof contentRange === 'string'
            ? /^bytes\s+(\d+)-(\d+)\/(\d+|\*)$/i.exec(contentRange)
            : null
        if (!rangeMatch || Number(rangeMatch[1]) !== existingBytes) {
          response.destroy()
          await rm(partPath, { force: true })
          throw new Error('Bileşen devam ettirme yanıtında geçersiz Content-Range başlığı var.')
        }
      } else {
        existingBytes = 0
      }

      const declaredLength = Number(response.headers['content-length'])
      if (
        Number.isFinite(declaredLength) &&
        existingBytes + declaredLength > definition.sizeBytes
      ) {
        response.destroy()
        await rm(partPath, { force: true })
        throw new RangeError('Bileşen indirme boyutu izin verilen sınırı aşıyor.')
      }

      let receivedBytes = existingBytes
      const progress = new Transform({
        transform: (chunk: Buffer, _encoding, callback) => {
          receivedBytes += chunk.length
          if (receivedBytes > definition.sizeBytes) {
            callback(new RangeError('Bileşen indirme boyutu izin verilen sınırı aşıyor.'))
            return
          }
          const percent = Math.min(89, Math.floor((receivedBytes / definition.sizeBytes) * 89))
          onProgress({ componentId: definition.id, percent })
          callback(null, chunk)
        }
      })

      await pipeline(
        response,
        progress,
        createWriteStream(partPath, { flags: isPartial ? 'a' : 'w' }),
        { signal }
      )
      if (receivedBytes !== definition.sizeBytes) {
        throw new Error('Bileşen indirme tamamlanmadı; alınan boyut beklenenle eşleşmiyor.')
      }
    }

    const digest = await computeFileSha256(partPath)
    if (digest !== definition.sha256) {
      await rm(partPath, { force: true })
      throw new Error('Bileşen SHA-256 doğrulaması başarısız oldu; indirme silindi.')
    }
    await rename(partPath, targetPath)
  }

  private async request(
    url: URL,
    definition: ComponentDefinition,
    signal: AbortSignal | undefined,
    redirects: number,
    headers: OutgoingHttpHeaders = {}
  ): Promise<IncomingMessage> {
    this.validateUrl(url, definition)
    if (redirects > MAX_REDIRECTS) throw new Error('Bileşen indirmesi çok fazla yönlendirildi.')
    if (signal?.aborted) throw abortError(signal)

    const response = await new Promise<IncomingMessage>((resolve, reject) => {
      const request =
        url.protocol === 'https:'
          ? httpsRequest(url, { headers, signal }, resolve)
          : httpRequest(url, { headers, signal }, resolve)
      request.setTimeout(30_000, () => {
        request.destroy(
          Object.assign(new Error('Bileşen indirme soket zaman aşımı.'), { code: 'ETIMEDOUT' })
        )
      })
      request.once('error', reject)
      request.end()
    })

    if (!response.statusCode || !REDIRECT_STATUS_CODES.has(response.statusCode)) return response
    const location = response.headers.location
    response.resume()
    if (!location) throw new Error('Bileşen indirme yönlendirmesi hedef belirtmedi.')
    return this.request(new URL(location, url), definition, signal, redirects + 1, headers)
  }

  private async findExecutablePath(
    root: string,
    executableName: string,
    depth = 4
  ): Promise<string | null> {
    if (depth < 0) return null
    let entries
    try {
      entries = await readdir(root, { withFileTypes: true })
    } catch (error) {
      if (isMissingFile(error)) return null
      throw error
    }
    const targetName = executableName.toLowerCase()
    for (const entry of entries) {
      const path = join(root, entry.name)
      if (entry.isFile() && entry.name.toLowerCase() === targetName) return path
      if (entry.isDirectory()) {
        const nested = await this.findExecutablePath(path, executableName, depth - 1)
        if (nested) return nested
      }
    }
    return null
  }
}

async function installWithMsiExec(
  msiPath: string,
  targetDirectory: string,
  signal?: AbortSignal
): Promise<void> {
  const systemRoot = process.env.SystemRoot ?? process.env.WINDIR
  const executable = systemRoot ? join(systemRoot, 'System32', 'msiexec.exe') : 'msiexec.exe'
  await runExecutable(executable, ['/a', msiPath, '/qn', `TARGETDIR=${targetDirectory}`], {
    timeoutMs: INSTALL_TIMEOUT_MS,
    maxOutputBytes: 1024 * 1024,
    signal
  })
}

async function extractWithSevenZip(
  archivePath: string,
  targetDirectory: string,
  sevenZipPath: string | null,
  signal?: AbortSignal
): Promise<void> {
  if (!sevenZipPath) {
    throw new Error('7-Zip aracı bulunamadığından bileşen arşivi açılamadı.')
  }
  await runExecutable(sevenZipPath, ['x', '-y', `-o${targetDirectory}`, archivePath], {
    timeoutMs: INSTALL_TIMEOUT_MS,
    maxOutputBytes: 1024 * 1024,
    signal
  })
}

function abortError(signal: AbortSignal): Error {
  return signal.reason instanceof Error
    ? signal.reason
    : new DOMException('Bileşen indirmesi iptal edildi.', 'AbortError')
}

function isRetryableDownloadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  if (error.name === 'AbortError' || error instanceof RangeError) return false
  if (/SHA-256|HTTP \d+|HTTPS\/izin/.test(error.message)) return false
  const code = 'code' in error && typeof error.code === 'string' ? error.code : ''
  if (TRANSIENT_NETWORK_CODES.has(code)) return true
  return /tamamlanmadı|socket hang up|aborted|ECONNRESET/i.test(error.message)
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolveSleep, rejectSleep) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolveSleep()
    }, ms)
    const onAbort = (): void => {
      clearTimeout(timer)
      rejectSleep(abortError(signal!))
    }
    if (signal) {
      if (signal.aborted) {
        onAbort()
        return
      }
      signal.addEventListener('abort', onAbort, { once: true })
    }
  })
}

function isMissingFile(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT'
}

async function getExistingFileSize(path: string): Promise<number> {
  try {
    return (await stat(path)).size
  } catch (error) {
    if (isMissingFile(error)) return 0
    throw error
  }
}

function computeFileSha256(path: string): Promise<string> {
  return new Promise((resolveHash, rejectHash) => {
    const hash = createHash('sha256')
    const stream = createReadStream(path)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', rejectHash)
    stream.on('end', () => resolveHash(hash.digest('hex')))
  })
}
