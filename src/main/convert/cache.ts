import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readdir, rename, rm, stat, utimes } from 'node:fs/promises'
import { join, resolve } from 'node:path'

export interface CacheIdentity {
  path: string
  mtimeMs: number
  size: number
}

interface CacheEntry {
  path: string
  size: number
  lastAccess: number
}

const CACHE_KEY_PATTERN = /^[a-f0-9]{64}$/
const EXTENSION_PATTERN = /^[a-z0-9]{1,10}$/

export function createCacheKey(identity: CacheIdentity, outputFormat: string): string {
  const canonicalPath = resolve(identity.path)
  return createHash('sha256')
    .update(JSON.stringify([canonicalPath, identity.mtimeMs, identity.size, outputFormat]))
    .digest('hex')
}

export class ConversionCache {
  readonly directory: string

  constructor(
    directory: string,
    readonly maxBytes = 500 * 1024 * 1024
  ) {
    if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0) {
      throw new RangeError('Cache boyut sınırı pozitif bir tam sayı olmalıdır.')
    }
    this.directory = resolve(directory)
  }

  getPath(cacheKey: string, extension: string): string {
    this.validateKeyAndExtension(cacheKey, extension)
    return join(this.directory, `${cacheKey}.${extension}`)
  }

  async find(cacheKey: string, extension: string): Promise<string | null> {
    const path = this.getPath(cacheKey, extension)
    try {
      const info = await stat(path)
      if (!info.isFile()) return null
      await utimes(path, new Date(), info.mtime)
      return path
    } catch (error) {
      if (isMissingFile(error)) return null
      throw error
    }
  }

  async createTempPath(extension: string): Promise<string> {
    this.validateKeyAndExtension('0'.repeat(64), extension)
    await mkdir(this.directory, { recursive: true })
    return join(this.directory, `${randomUUID()}.part.${extension}`)
  }

  async commit(tempPath: string, cacheKey: string, extension: string): Promise<string> {
    const outputPath = this.getPath(cacheKey, extension)
    const info = await stat(tempPath)
    if (!info.isFile() || info.size === 0) {
      throw new Error('Dönüştürülen çıktı boş veya geçersiz.')
    }
    if (info.size > this.maxBytes) {
      await rm(tempPath, { force: true })
      throw new RangeError('Dönüştürülen dosya 500 MB cache sınırını aşıyor.')
    }

    await mkdir(this.directory, { recursive: true })
    try {
      await rename(tempPath, outputPath)
    } catch (error) {
      if (!isAlreadyExists(error)) throw error
      await rm(tempPath, { force: true })
    }
    await this.enforceLimit(outputPath)
    return outputPath
  }

  async enforceLimit(protectedPath?: string): Promise<void> {
    await mkdir(this.directory, { recursive: true })
    const entries = await readdir(this.directory, { withFileTypes: true })
    const files: CacheEntry[] = []
    for (const entry of entries) {
      if (!entry.isFile()) continue
      const path = join(this.directory, entry.name)
      const info = await stat(path)
      files.push({ path, size: info.size, lastAccess: info.atimeMs })
    }

    let totalBytes = files.reduce((total, entry) => total + entry.size, 0)
    files.sort((left, right) => left.lastAccess - right.lastAccess)
    for (const entry of files) {
      if (totalBytes <= this.maxBytes) break
      if (entry.path === protectedPath) continue
      await rm(entry.path, { force: true })
      totalBytes -= entry.size
    }
    if (totalBytes > this.maxBytes && protectedPath) {
      await rm(protectedPath, { force: true })
      throw new RangeError('Dönüştürme cache’i 500 MB sınırının altında tutulamadı.')
    }
  }

  async clear(): Promise<void> {
    await rm(this.directory, { recursive: true, force: true })
  }

  private validateKeyAndExtension(cacheKey: string, extension: string): void {
    if (!CACHE_KEY_PATTERN.test(cacheKey) || !EXTENSION_PATTERN.test(extension)) {
      throw new TypeError('Cache anahtarı veya çıktı uzantısı geçersiz.')
    }
  }
}

function isMissingFile(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT'
}

function isAlreadyExists(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error.code === 'EEXIST' || error.code === 'EPERM')
  )
}
