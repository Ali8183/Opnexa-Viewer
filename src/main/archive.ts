import { createReadStream } from 'node:fs'
import { createGunzip } from 'node:zlib'
import { spawn } from 'node:child_process'
import { extname } from 'node:path'
import { path7za } from '7zip-bin'
import tar from 'tar-stream'
import yauzl from 'yauzl'
import type { ArchiveEntry, ArchiveListing } from '../shared/types'
import { ensureExecutablePermission, runBinaryExecutable } from './tools/run'

export const MAX_ARCHIVE_ENTRIES = 10_000
export const MAX_COMIC_PAGE_BYTES = 50 * 1024 * 1024
const comicImageExtensions = new Set(['avif', 'bmp', 'gif', 'jpeg', 'jpg', 'png', 'webp'])

export function getComicImageEntries(listing: ArchiveListing): ArchiveEntry[] {
  return listing.entries.filter(
    (entry) =>
      !entry.isDirectory && comicImageExtensions.has(extname(entry.name).slice(1).toLowerCase())
  )
}

export async function readComicPage(
  path: string,
  archiveFormat: 'zip' | 'rar',
  pageIndex: number,
  binaryPath = path7za
): Promise<{ content: Uint8Array; name: string }> {
  if (!Number.isSafeInteger(pageIndex) || pageIndex < 0 || pageIndex >= MAX_ARCHIVE_ENTRIES) {
    throw new RangeError('Çizgi roman sayfa numarası geçersiz.')
  }
  const listing = await listArchiveEntries(path, archiveFormat)
  const pages = getComicImageEntries(listing)
  const page = pages[pageIndex]
  if (!page) throw new RangeError('Çizgi roman sayfası bulunamadı.')
  if (page.size > MAX_COMIC_PAGE_BYTES) {
    throw new RangeError('Çizgi roman görseli 50 MB sınırını aşıyor.')
  }
  const { stdout } = await runBinaryExecutable(
    binaryPath,
    ['x', '-so', '-y', '--', path, page.name],
    { timeoutMs: 60_000, maxOutputBytes: MAX_COMIC_PAGE_BYTES }
  )
  if (stdout.length === 0) throw new Error('Çizgi roman sayfası boş.')
  return { content: new Uint8Array(stdout), name: page.name }
}

function isDirectoryName(name: string): boolean {
  return name.endsWith('/') || name.endsWith('\\')
}

export function listZipEntries(
  path: string,
  maxEntries = MAX_ARCHIVE_ENTRIES
): Promise<ArchiveListing> {
  return new Promise((resolve, reject) => {
    yauzl.open(path, { lazyEntries: true, autoClose: true }, (error, zipFile) => {
      if (error || !zipFile) {
        reject(error ?? new Error('ZIP arşivi açılamadı.'))
        return
      }

      const entries: ArchiveEntry[] = []
      let completed = false
      const finish = (listing: ArchiveListing): void => {
        if (completed) return
        completed = true
        resolve(listing)
      }

      zipFile.on('error', reject)
      zipFile.on('end', () => finish({ entries, truncated: false }))
      zipFile.on('entry', (entry) => {
        if (entries.length >= maxEntries) {
          zipFile.close()
          finish({ entries, truncated: true })
          return
        }

        entries.push({
          name: entry.fileName,
          size: entry.uncompressedSize,
          modifiedAt: entry.getLastModDate().toISOString(),
          isDirectory: isDirectoryName(entry.fileName)
        })
        zipFile.readEntry()
      })
      zipFile.readEntry()
    })
  })
}

export async function readZipEntry(
  path: string,
  name: string,
  maxBytes: number
): Promise<Uint8Array> {
  if (!name || name.length > 1024 || name.includes('\0')) {
    throw new TypeError('ZIP girdisinin adı geçersiz.')
  }
  const listing = await listZipEntries(path)
  const entry = listing.entries.find(
    (candidate) => candidate.name === name && !candidate.isDirectory
  )
  if (!entry) throw new Error('İstenen ZIP girdisi bulunamadı.')
  if (entry.size > maxBytes) throw new RangeError('ZIP girdisi okuma sınırını aşıyor.')

  return new Promise((resolve, reject) => {
    yauzl.open(path, { lazyEntries: true, autoClose: true }, (error, zipFile) => {
      if (error || !zipFile) {
        reject(error ?? new Error('ZIP arşivi açılamadı.'))
        return
      }
      let found = false
      zipFile.on('error', reject)
      zipFile.on('entry', (zipEntry) => {
        if (zipEntry.fileName !== name) {
          zipFile.readEntry()
          return
        }
        found = true
        zipFile.openReadStream(zipEntry, (streamError, stream) => {
          if (streamError || !stream) {
            reject(streamError ?? new Error('ZIP girdisi okunamadı.'))
            zipFile.close()
            return
          }
          const chunks: Buffer[] = []
          let length = 0
          stream.on('data', (chunk: Buffer) => {
            length += chunk.length
            if (length > maxBytes) {
              stream.destroy(new RangeError('ZIP girdisi okuma sınırını aşıyor.'))
              return
            }
            chunks.push(chunk)
          })
          stream.on('error', reject)
          stream.on('end', () => resolve(new Uint8Array(Buffer.concat(chunks))))
        })
      })
      zipFile.on('end', () => {
        if (!found) reject(new Error('İstenen ZIP girdisi bulunamadı.'))
      })
      zipFile.readEntry()
    })
  })
}

export function listTarEntries(
  path: string,
  compressed: boolean,
  maxEntries = MAX_ARCHIVE_ENTRIES
): Promise<ArchiveListing> {
  return new Promise((resolve, reject) => {
    const extractor = tar.extract()
    const input = createReadStream(path)
    const stream = compressed ? input.pipe(createGunzip()) : input
    const entries: ArchiveEntry[] = []
    let completed = false
    let truncated = false

    const finish = (error?: Error): void => {
      if (completed) return
      completed = true
      if (error) reject(error)
      else resolve({ entries, truncated })
    }

    input.on('error', (error) => finish(error))
    if (compressed) stream.on('error', (error) => finish(error))
    extractor.on('error', (error) => finish(error))
    extractor.on('finish', () => finish())
    extractor.on('entry', (header, entryStream, next) => {
      if (entries.length >= maxEntries) {
        truncated = true
        input.destroy()
        if (compressed) stream.destroy()
        extractor.destroy()
        finish()
        return
      }

      entries.push({
        name: header.name,
        size: header.size ?? 0,
        modifiedAt: header.mtime?.toISOString() ?? null,
        isDirectory: header.type === 'directory'
      })
      entryStream.resume()
      entryStream.on('end', next)
    })

    stream.pipe(extractor)
  })
}

export function listSevenZipEntries(
  path: string,
  maxEntries = MAX_ARCHIVE_ENTRIES,
  binaryPath = path7za
): Promise<ArchiveListing> {
  return new Promise((resolve, reject) => {
    try {
      ensureExecutablePermission(binaryPath)
    } catch (error) {
      reject(error)
      return
    }
    const process = spawn(binaryPath, ['l', '-slt', '-ba', '-sccUTF-8', '--', path], {
      windowsHide: true
    })
    const entries: ArchiveEntry[] = []
    let outputBuffer = ''
    let current: Record<string, string> = {}
    let truncated = false
    let stderr = ''

    const flushEntry = (): void => {
      if (!current.Path || current.Path === path) {
        current = {}
        return
      }
      if (entries.length >= maxEntries) {
        truncated = true
        process.kill()
        return
      }
      entries.push({
        name: current.Path,
        size: Number.parseInt(current.Size ?? '0', 10) || 0,
        modifiedAt: current['Modified'] ? new Date(current['Modified']).toISOString() : null,
        isDirectory: current.Folder === '+'
      })
      current = {}
    }

    const consumeLine = (line: string): void => {
      if (line.length === 0) {
        flushEntry()
        return
      }
      const separator = line.indexOf(' = ')
      if (separator > 0) current[line.slice(0, separator)] = line.slice(separator + 3)
    }

    process.stdout.setEncoding('utf8')
    process.stdout.on('data', (chunk: string) => {
      outputBuffer += chunk
      const lines = outputBuffer.split(/\r?\n/)
      outputBuffer = lines.pop() ?? ''
      for (const line of lines) consumeLine(line)
    })
    process.stderr.setEncoding('utf8')
    process.stderr.on('data', (chunk: string) => {
      stderr += chunk
      if (stderr.length > 4096) stderr = stderr.slice(-4096)
    })
    process.on('error', reject)
    process.on('close', (code) => {
      if (outputBuffer) consumeLine(outputBuffer)
      flushEntry()
      if (code !== 0 && !truncated) {
        reject(new Error(stderr.trim() || `Arşiv listeleme işlemi ${code} koduyla başarısız oldu.`))
        return
      }
      resolve({ entries, truncated })
    })
  })
}

export async function listArchiveEntries(
  path: string,
  extension: string,
  maxEntries = MAX_ARCHIVE_ENTRIES
): Promise<ArchiveListing> {
  if (!Number.isInteger(maxEntries) || maxEntries < 1 || maxEntries > MAX_ARCHIVE_ENTRIES) {
    throw new RangeError(`Arşiv girdisi sınırı 1-${MAX_ARCHIVE_ENTRIES} arasında olmalıdır.`)
  }

  const normalizedExtension = extension.toLowerCase()
  if (
    normalizedExtension === 'zip' ||
    normalizedExtension === 'msix' ||
    normalizedExtension === 'appx'
  ) {
    return listZipEntries(path, maxEntries)
  }
  if (normalizedExtension === 'tar') return listTarEntries(path, false, maxEntries)
  if (normalizedExtension === 'tgz' || normalizedExtension === 'tar.gz') {
    return listTarEntries(path, true, maxEntries)
  }
  if (
    ['gz', 'bz2', 'tbz2', 'xz', 'txz', 'zst', 'lz4', 'arj', 'lzh', '7z', 'rar'].includes(
      normalizedExtension
    )
  ) {
    return listSevenZipEntries(path, maxEntries)
  }
  throw new Error(`Desteklenmeyen arşiv uzantısı: ${extension}`)
}
