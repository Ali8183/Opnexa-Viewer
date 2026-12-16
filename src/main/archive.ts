import { createReadStream } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { createGunzip } from 'node:zlib'
import * as zlib from 'node:zlib'
import { spawn } from 'node:child_process'
import { basename, extname, normalize, sep } from 'node:path'
import { path7za } from '7zip-bin'
import tar from 'tar-stream'
import yauzl from 'yauzl'
import type { ArchiveEntry, ArchiveListing } from '../shared/types'
import { resolvePackagedBinaryPath } from './tools/registry'
import { ensureExecutablePermission, runBinaryExecutable } from './tools/run'

const MAX_COMPRESSED_STREAM_READ_BYTES = 64 * 1024 * 1024
const MAX_DECOMPRESSED_SCAN_BYTES = 128 * 1024 * 1024

export function resolveArchiveBinaryPath(binaryPath: string): string {
  if (
    binaryPath === path7za &&
    process.resourcesPath &&
    normalize(binaryPath).includes(`${sep}app.asar${sep}`)
  ) {
    return resolvePackagedBinaryPath(binaryPath, process.resourcesPath) ?? binaryPath
  }
  return binaryPath
}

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
  const resolvedBinary = resolveArchiveBinaryPath(binaryPath)
  const { stdout } = await runBinaryExecutable(
    resolvedBinary,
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
  const resolvedBinary = resolveArchiveBinaryPath(binaryPath)
  return new Promise((resolve, reject) => {
    try {
      ensureExecutablePermission(resolvedBinary)
    } catch (error) {
      reject(error)
      return
    }
    const process = spawn(resolvedBinary, ['l', '-slt', '-ba', '-sccUTF-8', '--', path], {
      windowsHide: true
    })
    const entries: ArchiveEntry[] = []
    let outputBuffer = ''
    let current: Record<string, string> = {}
    let truncated = false
    let stderr = ''
    let sawExplicitPath = false

    const flushEntry = (): void => {
      const hasStreamMetadata = 'Size' in current || 'Packed Size' in current || 'Method' in current
      if (current.Path) sawExplicitPath = true
      const entryName =
        current.Path ||
        (hasStreamMetadata ? basename(path).replace(/\.(gz|bz2|xz)$/i, '') || 'data' : '')
      if (!entryName || entryName === path) {
        current = {}
        return
      }
      if (entries.length >= maxEntries) {
        truncated = true
        process.kill()
        return
      }
      entries.push({
        name: entryName,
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
      if (!truncated && entries.length > 0 && !sawExplicitPath) {
        // Adı olmayan tek akışlı arşivlerde (örn. bz2/xz) kesik veri tespiti için bütünlük doğrulaması yap
        void runBinaryExecutable(resolvedBinary, ['t', '-y', '--', path], {
          timeoutMs: 60_000,
          maxOutputBytes: 1024 * 1024
        })
          .then(() => resolve({ entries, truncated }))
          .catch(reject)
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
  if (normalizedExtension === 'zst') {
    return listZstdEntries(path, maxEntries)
  }
  if (normalizedExtension === 'lz4') {
    return listLz4Entries(path, maxEntries)
  }
  if (
    normalizedExtension === 'bz2' ||
    normalizedExtension === 'tbz2' ||
    normalizedExtension === 'xz' ||
    normalizedExtension === 'txz'
  ) {
    return listSingleStreamWithSevenZip(path, normalizedExtension, maxEntries)
  }
  if (['gz', 'arj', 'lzh', '7z', 'rar'].includes(normalizedExtension)) {
    return listSevenZipEntries(path, maxEntries)
  }
  throw new Error(`Desteklenmeyen arşiv uzantısı: ${extension}`)
}

async function listSingleStreamWithSevenZip(
  path: string,
  extension: 'bz2' | 'tbz2' | 'xz' | 'txz',
  maxEntries: number,
  binaryPath = path7za
): Promise<ArchiveListing> {
  const fileStat = await stat(path)
  if (fileStat.size > MAX_COMPRESSED_STREAM_READ_BYTES) {
    throw new RangeError('Sıkıştırılmış arşiv listeleme boyut sınırını aşıyor.')
  }
  if (fileStat.size === 0) {
    throw new Error('Sıkıştırılmış arşiv dosyası boş.')
  }
  const resolvedBinary = resolveArchiveBinaryPath(binaryPath)
  const { stdout } = await runBinaryExecutable(resolvedBinary, ['x', '-so', '-y', '--', path], {
    timeoutMs: 60_000,
    maxOutputBytes: MAX_DECOMPRESSED_SCAN_BYTES
  })
  if (isTarBuffer(stdout)) {
    return listTarFromBuffer(stdout, maxEntries)
  }
  const innerName =
    extension === 'tbz2' || extension === 'txz'
      ? basename(path).replace(new RegExp(`\\.${extension}$`, 'i'), '.tar')
      : basename(path).replace(new RegExp(`\\.${extension}$`, 'i'), '') || 'data'
  return {
    entries: [
      {
        name: innerName,
        size: stdout.length,
        modifiedAt: fileStat.mtime.toISOString(),
        isDirectory: false
      }
    ],
    truncated: false
  }
}

function isTarBuffer(buffer: Buffer): boolean {
  return buffer.length >= 263 && buffer.subarray(257, 262).toString('ascii') === 'ustar'
}

function listTarFromBuffer(buffer: Buffer, maxEntries: number): Promise<ArchiveListing> {
  return new Promise((resolve, reject) => {
    const extractor = tar.extract()
    const entries: ArchiveEntry[] = []
    let completed = false
    let truncated = false
    const finish = (): void => {
      if (completed) return
      completed = true
      resolve({ entries, truncated })
    }
    extractor.on('entry', (header, entryStream, next) => {
      entryStream.resume()
      if (entries.length >= maxEntries) {
        truncated = true
        extractor.destroy()
        finish()
        return
      }
      entries.push({
        name: header.name,
        size: header.size ?? 0,
        modifiedAt: header.mtime ? header.mtime.toISOString() : null,
        isDirectory: header.type === 'directory' || isDirectoryName(header.name)
      })
      next()
    })
    extractor.on('finish', finish)
    extractor.on('error', (error) => {
      if (!completed) {
        completed = true
        reject(error)
      }
    })
    extractor.end(buffer)
  })
}

function validateZstdFrames(buf: Buffer): void {
  if (buf.length < 4) {
    throw new Error('Geçerli Zstandard (.zst) başlığı bulunamadı.')
  }
  let cursor = 0
  while (cursor < buf.length) {
    if (cursor + 4 > buf.length) {
      throw new Error('Zstandard çerçeve başlığı kesik.')
    }
    const magic = buf.readUInt32LE(cursor)
    if ((magic & 0xfffffff0) >>> 0 === 0x184d2a50) {
      if (cursor + 8 > buf.length) throw new Error('Zstandard atlanabilir çerçeve başlığı kesik.')
      const frameSize = buf.readUInt32LE(cursor + 4)
      cursor += 8
      if (frameSize > buf.length - cursor) {
        throw new Error('Zstandard atlanabilir çerçeve verisi kesik.')
      }
      cursor += frameSize
      continue
    }
    if (magic !== 0xfd2fb528) {
      throw new Error('Geçerli Zstandard (.zst) imzası bulunamadı.')
    }
    cursor += 4
    if (cursor >= buf.length) throw new Error('Zstandard çerçeve tanımlayıcısı eksik.')
    const fhd = buf[cursor++]
    if ((fhd & 0x08) !== 0) throw new Error('Zstandard ayrılmış başlık biti geçersiz.')

    const fcsFlag = fhd >> 6
    const singleSegment = (fhd & 0x20) !== 0
    const contentChecksum = (fhd & 0x04) !== 0
    const dictIdSize = [0, 1, 2, 4][fhd & 0x03]
    const fcsSize = fcsFlag === 0 ? (singleSegment ? 1 : 0) : [0, 2, 4, 8][fcsFlag]
    const headerTailBytes = (singleSegment ? 0 : 1) + dictIdSize + fcsSize
    if (headerTailBytes > buf.length - cursor) {
      throw new Error('Zstandard çerçeve başlığı kesik.')
    }
    cursor += headerTailBytes

    let lastBlock = false
    while (!lastBlock) {
      if (cursor + 3 > buf.length) throw new Error('Zstandard blok başlığı kesik.')
      const blockHeader = buf[cursor] | (buf[cursor + 1] << 8) | (buf[cursor + 2] << 16)
      cursor += 3
      lastBlock = (blockHeader & 1) !== 0
      const blockType = (blockHeader >> 1) & 3
      if (blockType === 3) throw new Error('Geçersiz Zstandard blok türü.')
      const blockSize = blockHeader >> 3
      const streamBytes = blockType === 1 ? 1 : blockSize
      if (streamBytes > buf.length - cursor) {
        throw new Error('Zstandard veri bloğu kesik.')
      }
      cursor += streamBytes
    }
    if (contentChecksum) {
      if (cursor + 4 > buf.length) throw new Error('Zstandard içerik sağlama toplamı kesik.')
      cursor += 4
    }
  }
}

async function listZstdEntries(path: string, maxEntries: number): Promise<ArchiveListing> {
  const fileStat = await stat(path)
  if (fileStat.size > MAX_COMPRESSED_STREAM_READ_BYTES) {
    throw new RangeError('Zstandard arşivi listeleme boyut sınırını aşıyor.')
  }
  const rawBuffer = await readFile(path)
  // Node'un libzstd sarmalayıcısı erken EOF'ta hata vermeyebildiği için RFC 8878 çerçeve bütünlüğünü doğrula
  validateZstdFrames(rawBuffer)

  const zstdDecompress = (
    zlib as typeof zlib & {
      zstdDecompress?: (
        buf: Buffer,
        options: { maxOutputLength?: number },
        cb: (error: Error | null, result: Buffer) => void
      ) => void
    }
  ).zstdDecompress
  if (typeof zstdDecompress !== 'function') {
    return listSevenZipEntries(path, maxEntries)
  }
  const decompressed = await new Promise<Buffer>((resolve, reject) => {
    zstdDecompress(rawBuffer, { maxOutputLength: MAX_DECOMPRESSED_SCAN_BYTES }, (error, result) => {
      if (error) {
        if (
          error.message.includes('maxOutputLength') ||
          ('code' in error && error.code === 'ERR_BUFFER_TOO_LARGE')
        ) {
          reject(new RangeError('Zstandard açılmış boyutu 128 MB tarama sınırını aşıyor.'))
          return
        }
        reject(error)
        return
      }
      resolve(result)
    })
  })
  if (isTarBuffer(decompressed)) {
    return listTarFromBuffer(decompressed, maxEntries)
  }
  const innerName = basename(path).replace(/\.zst$/i, '') || 'data'
  return {
    entries: [
      {
        name: innerName,
        size: decompressed.length,
        modifiedAt: fileStat.mtime.toISOString(),
        isDirectory: false
      }
    ],
    truncated: false
  }
}

interface Lz4OutputTracker {
  totalBytes: number
  history: Uint8Array
  tarCandidate: boolean | null
  prefixChunks: Buffer[]
  prefixLength: number
  tarChunks: Buffer[]
}

function createLz4Tracker(): Lz4OutputTracker {
  return {
    totalBytes: 0,
    history: new Uint8Array(65536),
    tarCandidate: null,
    prefixChunks: [],
    prefixLength: 0,
    tarChunks: []
  }
}

function recordLz4OutputSlice(tracker: Lz4OutputTracker, chunk: Uint8Array): void {
  if (tracker.tarCandidate === true) {
    tracker.tarChunks.push(Buffer.from(chunk))
    return
  }
  if (tracker.tarCandidate === false) return

  tracker.prefixChunks.push(Buffer.from(chunk))
  tracker.prefixLength += chunk.length
  if (tracker.prefixLength >= 263) {
    const prefix = Buffer.concat(tracker.prefixChunks)
    if (isTarBuffer(prefix)) {
      tracker.tarCandidate = true
      tracker.tarChunks = [prefix]
    } else {
      tracker.tarCandidate = false
    }
    tracker.prefixChunks = []
  }
}

function appendLz4Literal(tracker: Lz4OutputTracker, slice: Uint8Array): void {
  if (tracker.totalBytes + slice.length > MAX_DECOMPRESSED_SCAN_BYTES) {
    throw new RangeError('LZ4 açılmış boyutu 128 MB tarama sınırını aşıyor.')
  }
  for (let i = 0; i < slice.length; i += 1) {
    tracker.history[(tracker.totalBytes + i) & 0xffff] = slice[i]
  }
  recordLz4OutputSlice(tracker, slice)
  tracker.totalBytes += slice.length
}

function appendLz4Match(tracker: Lz4OutputTracker, offset: number, matchLength: number): void {
  if (offset === 0 || offset > tracker.totalBytes || offset > 65535) {
    throw new Error('LZ4 eşleşme ofseti geçersiz.')
  }
  if (tracker.totalBytes + matchLength > MAX_DECOMPRESSED_SCAN_BYTES) {
    throw new RangeError('LZ4 açılmış boyutu 128 MB tarama sınırını aşıyor.')
  }
  const needSlice = tracker.tarCandidate !== false
  const outSlice = needSlice ? new Uint8Array(matchLength) : null
  for (let i = 0; i < matchLength; i += 1) {
    const byte = tracker.history[(tracker.totalBytes - offset + i) & 0xffff]
    tracker.history[(tracker.totalBytes + i) & 0xffff] = byte
    if (outSlice) outSlice[i] = byte
  }
  if (outSlice) recordLz4OutputSlice(tracker, outSlice)
  tracker.totalBytes += matchLength
}

function decodeLz4Block(src: Buffer, tracker: Lz4OutputTracker): void {
  let pos = 0
  while (pos < src.length) {
    const token = src[pos++]
    let literalLength = token >> 4
    if (literalLength === 15) {
      let extra = 255
      while (extra === 255) {
        if (pos >= src.length) throw new Error('LZ4 literal uzunluğu eksik.')
        extra = src[pos++]
        literalLength += extra
      }
    }
    if (pos + literalLength > src.length) throw new Error('LZ4 literal verisi kesik.')
    appendLz4Literal(tracker, src.subarray(pos, pos + literalLength))
    pos += literalLength
    if (pos === src.length) break
    if (pos + 2 > src.length) throw new Error('LZ4 eşleşme ofseti eksik.')
    const offset = src.readUInt16LE(pos)
    pos += 2
    let matchLength = (token & 0x0f) + 4
    if ((token & 0x0f) === 15) {
      let extra = 255
      while (extra === 255) {
        if (pos >= src.length) throw new Error('LZ4 eşleşme uzunluğu eksik.')
        extra = src[pos++]
        matchLength += extra
      }
    }
    appendLz4Match(tracker, offset, matchLength)
  }
}

async function listLz4Entries(path: string, maxEntries: number): Promise<ArchiveListing> {
  const fileStat = await stat(path)
  if (fileStat.size > MAX_COMPRESSED_STREAM_READ_BYTES) {
    throw new RangeError('LZ4 arşivi listeleme boyut sınırını aşıyor.')
  }
  const buf = await readFile(path)
  if (buf.length < 11 || buf.readUInt32LE(0) !== 0x184d2204) {
    throw new Error('Geçerli LZ4 Frame başlığı bulunamadı.')
  }
  const flg = buf[4]
  if (flg >> 6 !== 1) throw new Error('Desteklenmeyen LZ4 Frame sürümü.')
  const hasBlockChecksum = (flg & 0x10) !== 0
  const hasContentSize = (flg & 0x08) !== 0
  const hasContentChecksum = (flg & 0x04) !== 0
  const hasDictId = (flg & 0x01) !== 0

  let cursor = 6
  if (hasContentSize) {
    if (cursor + 8 > buf.length) throw new Error('LZ4 Frame başlığı kesik.')
    const contentSize = buf.readBigUInt64LE(cursor)
    if (contentSize > BigInt(MAX_DECOMPRESSED_SCAN_BYTES)) {
      throw new RangeError('LZ4 açılmış boyutu 128 MB tarama sınırını aşıyor.')
    }
    cursor += 8
  }
  if (hasDictId) cursor += 4
  cursor += 1 // Header Checksum (HC)
  if (cursor > buf.length) throw new Error('LZ4 Frame başlığı kesik.')

  const tracker = createLz4Tracker()
  let foundEndMark = false
  while (cursor + 4 <= buf.length) {
    const rawBlockSize = buf.readUInt32LE(cursor)
    cursor += 4
    if (rawBlockSize === 0) {
      foundEndMark = true
      break
    }
    const isUncompressed = (rawBlockSize & 0x80000000) !== 0
    const blockSize = rawBlockSize & 0x7fffffff
    if (blockSize === 0 || cursor + blockSize > buf.length) {
      throw new Error('LZ4 veri bloğu kesik veya bozuk.')
    }
    const blockData = buf.subarray(cursor, cursor + blockSize)
    cursor += blockSize
    if (hasBlockChecksum) {
      if (cursor + 4 > buf.length) throw new Error('LZ4 blok sağlama toplamı eksik.')
      cursor += 4
    }
    if (isUncompressed) {
      appendLz4Literal(tracker, blockData)
    } else {
      decodeLz4Block(blockData, tracker)
    }
  }
  if (!foundEndMark || (hasContentChecksum && cursor + 4 > buf.length)) {
    throw new Error('LZ4 Frame sonlandırma işareti eksik.')
  }

  if (tracker.tarCandidate === true) {
    return listTarFromBuffer(Buffer.concat(tracker.tarChunks), maxEntries)
  }
  const innerName = basename(path).replace(/\.lz4$/i, '') || 'data'
  return {
    entries: [
      {
        name: innerName,
        size: tracker.totalBytes,
        modifiedAt: fileStat.mtime.toISOString(),
        isDirectory: false
      }
    ],
    truncated: false
  }
}
