import { createHash } from 'node:crypto'
import { open } from 'node:fs/promises'
import type {
  EntropyAnalysisResult,
  EntropyBlock,
  ExtractedString,
  FileAnalysisMeta,
  FileChunkResult,
  FileHashesResult,
  FileSearchResult,
  StringsExtractionResult
} from '../shared/types'

export const MAX_ANALYSIS_CHUNK_BYTES = 256 * 1024
export const MAX_STRINGS_RESULTS = 50_000
const MAX_STRINGS_TOTAL_BYTES = 16 * 1024 * 1024
const MAX_SINGLE_STRING_BYTES = 4096
const STREAM_BUFFER_BYTES = 1024 * 1024
const SEARCH_BUFFER_BYTES = 1024 * 1024
const HIGH_ENTROPY_THRESHOLD = 7.5

/**
 * Verilen bayt dizisinin Shannon entropisini (0-8 bit/bayt) hesaplar.
 */
export function calculateShannonEntropy(bytes: Uint8Array): number {
  if (bytes.length === 0) return 0
  const counts = new Uint32Array(256)
  for (let i = 0; i < bytes.length; i += 1) {
    counts[bytes[i]] += 1
  }
  return entropyFromCounts(counts, bytes.length)
}

function entropyFromCounts(counts: ArrayLike<number>, total: number): number {
  if (total <= 0) return 0
  let entropy = 0
  for (let i = 0; i < 256; i += 1) {
    const count = counts[i]
    if (count === 0) continue
    const probability = count / total
    entropy -= probability * Math.log2(probability)
  }
  return Number(entropy.toFixed(4))
}

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve))
}

/**
 * Dosyanın tamamını belleğe yüklemeden belirli bir offset'ten parça (chunk) okur.
 */
export async function readFileChunk(
  path: string,
  offset: number,
  length = 64 * 1024
): Promise<FileChunkResult> {
  if (!Number.isSafeInteger(offset) || offset < 0) {
    throw new TypeError('Geçersiz dosya başlangıç konumu (offset).')
  }
  if (!Number.isInteger(length) || length < 1 || length > MAX_ANALYSIS_CHUNK_BYTES) {
    throw new RangeError(
      `Okunacak parça boyutu 1 ile ${MAX_ANALYSIS_CHUNK_BYTES} bayt arasında olmalıdır.`
    )
  }

  const file = await open(path, 'r')
  try {
    const stats = await file.stat()
    const totalSize = stats.size
    if (totalSize === 0 || offset >= totalSize) {
      return {
        offset: Math.min(offset, totalSize),
        totalSize,
        bytes: new Uint8Array()
      }
    }

    const toRead = Math.min(length, totalSize - offset)
    const buffer = Buffer.allocUnsafe(toRead)
    const { bytesRead } = await file.read(buffer, 0, toRead, offset)
    return {
      offset,
      totalSize,
      bytes: new Uint8Array(buffer.subarray(0, bytesRead))
    }
  } finally {
    await file.close()
  }
}

function parseSearchPattern(query: string, mode: 'hex' | 'text'): Buffer {
  if (mode === 'text') {
    if (!query) throw new TypeError('Arama metni boş olamaz.')
    const pattern = Buffer.from(query, 'utf8')
    if (pattern.length > 4096) throw new RangeError('Arama metni 4096 baytı aşamaz.')
    return pattern
  }

  const cleaned = query.replace(/0x/gi, '').replace(/[\s,:-]+/g, '')
  if (cleaned.length === 0 || cleaned.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(cleaned)) {
    throw new TypeError('Geçerli bir onaltılık (hex) bayt dizisi girin.')
  }
  if (cleaned.length / 2 > 4096) throw new RangeError('Arama dizisi 4096 baytı aşamaz.')
  return Buffer.from(cleaned, 'hex')
}

/**
 * Büyük dosyalarda bellek sınırını koruyarak hex veya metin araması yapar.
 */
export async function searchFileBytes(
  path: string,
  query: string,
  mode: 'hex' | 'text',
  startOffset = 0
): Promise<FileSearchResult> {
  if (!Number.isSafeInteger(startOffset) || startOffset < 0) {
    throw new TypeError('Geçersiz arama başlangıç konumu.')
  }
  const needle = parseSearchPattern(query, mode)

  const file = await open(path, 'r')
  try {
    const { size } = await file.stat()
    if (startOffset >= size || needle.length > size - startOffset) {
      return { found: false, offset: null }
    }

    const overlap = Math.max(0, needle.length - 1)
    const readBuf = Buffer.allocUnsafe(SEARCH_BUFFER_BYTES + overlap)
    let fileOffset = startOffset
    let carryLength = 0
    let iterations = 0

    while (fileOffset < size) {
      const toRead = Math.min(SEARCH_BUFFER_BYTES, size - fileOffset)
      const { bytesRead } = await file.read(readBuf, carryLength, toRead, fileOffset)
      if (bytesRead === 0) break

      const windowLength = carryLength + bytesRead
      const windowSlice = readBuf.subarray(0, windowLength)
      const foundIndex = windowSlice.indexOf(needle)
      if (foundIndex >= 0) {
        return {
          found: true,
          offset: fileOffset - carryLength + foundIndex
        }
      }

      fileOffset += bytesRead
      if (overlap > 0 && windowLength >= overlap) {
        readBuf.copy(readBuf, 0, windowLength - overlap, windowLength)
        carryLength = overlap
      } else {
        carryLength = 0
      }

      iterations += 1
      if (iterations % 16 === 0) await yieldToEventLoop()
    }

    return { found: false, offset: null }
  } finally {
    await file.close()
  }
}

function isPrintableAscii(byte: number): boolean {
  return byte >= 0x20 && byte <= 0x7e
}

/**
 * Dosyadan ASCII ve UTF-16LE metin dizelerini parça parça çıkarır.
 */
export async function extractFileStrings(
  path: string,
  options: { minLength?: number; maxResults?: number } = {}
): Promise<StringsExtractionResult> {
  const minLength = options.minLength ?? 5
  const maxResults = options.maxResults ?? MAX_STRINGS_RESULTS

  if (!Number.isInteger(minLength) || minLength < 2 || minLength > 256) {
    throw new RangeError('En az metin uzunluğu 2 ile 256 arasında olmalıdır.')
  }
  if (!Number.isInteger(maxResults) || maxResults < 1 || maxResults > MAX_STRINGS_RESULTS) {
    throw new RangeError(`Sonuç sınırı 1 ile ${MAX_STRINGS_RESULTS} arasında olmalıdır.`)
  }

  const file = await open(path, 'r')
  try {
    const { size } = await file.stat()
    const results: ExtractedString[] = []
    let truncated = false
    let scannedBytes = 0
    let totalResultBytes = 0

    // V8 ConsString yığın taşmasını önlemek için sabit bayt tamponları kullanılır
    const asciiScratch = Buffer.allocUnsafe(MAX_SINGLE_STRING_BYTES)
    let asciiLen = 0
    let asciiStart = 0

    // UTF-16LE iki hizalama (çift ve tek offset) için ayrı durum makinesi
    const utf16Scratch = [
      Buffer.allocUnsafe(MAX_SINGLE_STRING_BYTES),
      Buffer.allocUnsafe(MAX_SINGLE_STRING_BYTES)
    ]
    const utf16Lens = [0, 0]
    const utf16Starts = [0, 0]
    const utf16PendingLow = [-1, -1]
    const utf16PendingOffset = [0, 0]

    const pushResult = (offset: number, encoding: 'ASCII' | 'UTF-16LE', value: string): boolean => {
      if (
        results.length >= maxResults ||
        totalResultBytes + value.length > MAX_STRINGS_TOTAL_BYTES
      ) {
        truncated = true
        return false
      }
      totalResultBytes += value.length
      results.push({ offset, encoding, value })
      return results.length < maxResults && totalResultBytes < MAX_STRINGS_TOTAL_BYTES
    }

    const flushAscii = (): void => {
      if (asciiLen >= minLength && !truncated) {
        pushResult(asciiStart, 'ASCII', asciiScratch.toString('latin1', 0, asciiLen))
      }
      asciiLen = 0
    }

    const flushUtf16 = (phase: number): void => {
      const len = utf16Lens[phase]
      if (len >= minLength && !truncated) {
        pushResult(utf16Starts[phase], 'UTF-16LE', utf16Scratch[phase].toString('latin1', 0, len))
      }
      utf16Lens[phase] = 0
    }

    const buffer = Buffer.allocUnsafe(STREAM_BUFFER_BYTES)
    let iterations = 0

    while (scannedBytes < size && !truncated) {
      const toRead = Math.min(STREAM_BUFFER_BYTES, size - scannedBytes)
      const { bytesRead } = await file.read(buffer, 0, toRead, scannedBytes)
      if (bytesRead === 0) break

      for (let i = 0; i < bytesRead; i += 1) {
        const byte = buffer[i]
        const absOffset = scannedBytes + i

        if (isPrintableAscii(byte)) {
          if (asciiLen === 0) asciiStart = absOffset
          if (asciiLen < MAX_SINGLE_STRING_BYTES) {
            asciiScratch[asciiLen] = byte
            asciiLen += 1
          } else {
            flushAscii()
            asciiStart = absOffset
            asciiScratch[0] = byte
            asciiLen = 1
          }
        } else {
          flushAscii()
        }

        const phase = absOffset & 1
        const otherPhase = phase ^ 1

        // Önce diğer fazın bekleyen düşük baytı varsa birleştir
        if (utf16PendingLow[otherPhase] >= 0) {
          if (byte === 0x00) {
            if (utf16Lens[otherPhase] === 0) {
              utf16Starts[otherPhase] = utf16PendingOffset[otherPhase]
            }
            if (utf16Lens[otherPhase] < MAX_SINGLE_STRING_BYTES) {
              utf16Scratch[otherPhase][utf16Lens[otherPhase]] = utf16PendingLow[otherPhase]
              utf16Lens[otherPhase] += 1
            } else {
              flushUtf16(otherPhase)
              utf16Starts[otherPhase] = utf16PendingOffset[otherPhase]
              utf16Scratch[otherPhase][0] = utf16PendingLow[otherPhase]
              utf16Lens[otherPhase] = 1
            }
          } else {
            flushUtf16(otherPhase)
          }
          utf16PendingLow[otherPhase] = -1
        }

        if (isPrintableAscii(byte)) {
          utf16PendingLow[phase] = byte
          utf16PendingOffset[phase] = absOffset
        } else {
          flushUtf16(phase)
          utf16PendingLow[phase] = -1
        }

        if (truncated) break
      }

      scannedBytes += bytesRead
      iterations += 1
      if (iterations % 4 === 0) await yieldToEventLoop()
    }

    if (!truncated) {
      flushAscii()
      flushUtf16(0)
      flushUtf16(1)
    }

    results.sort((a, b) => a.offset - b.offset)
    return { strings: results, truncated, scannedBytes }
  } finally {
    await file.close()
  }
}

/**
 * Dosyayı bloklara bölerek Shannon entropisini hesaplar.
 */
export async function analyzeFileEntropy(
  path: string,
  targetBlocks = 256
): Promise<EntropyAnalysisResult> {
  if (!Number.isInteger(targetBlocks) || targetBlocks < 1 || targetBlocks > 1024) {
    throw new RangeError('Blok sayısı 1 ile 1024 arasında olmalıdır.')
  }

  const file = await open(path, 'r')
  try {
    const { size } = await file.stat()
    if (size === 0) {
      return {
        blocks: [],
        overallEntropy: 0,
        highEntropyBlockCount: 0,
        totalSize: 0
      }
    }

    const blockSize = size <= 256 ? size : Math.max(256, Math.ceil(size / targetBlocks))
    const blocks: EntropyBlock[] = []
    const overallCounts = new Float64Array(256)
    let blockCounts = new Uint32Array(256)
    let blockOffset = 0
    let blockBytes = 0

    const readBuffer = Buffer.allocUnsafe(STREAM_BUFFER_BYTES)
    let fileOffset = 0
    let iterations = 0

    const finalizeBlock = (): void => {
      if (blockBytes === 0) return
      const entropy = entropyFromCounts(blockCounts, blockBytes)
      blocks.push({
        offset: blockOffset,
        size: blockBytes,
        entropy,
        highEntropy: entropy > HIGH_ENTROPY_THRESHOLD
      })
      blockOffset += blockBytes
      blockBytes = 0
      blockCounts = new Uint32Array(256)
    }

    while (fileOffset < size) {
      const toRead = Math.min(STREAM_BUFFER_BYTES, size - fileOffset)
      const { bytesRead } = await file.read(readBuffer, 0, toRead, fileOffset)
      if (bytesRead === 0) break

      for (let i = 0; i < bytesRead; i += 1) {
        const b = readBuffer[i]
        overallCounts[b] += 1
        blockCounts[b] += 1
        blockBytes += 1
        if (blockBytes >= blockSize) {
          finalizeBlock()
        }
      }

      fileOffset += bytesRead
      iterations += 1
      if (iterations % 16 === 0) await yieldToEventLoop()
    }

    finalizeBlock()
    const overallEntropy = entropyFromCounts(overallCounts, size)
    const highEntropyBlockCount = blocks.filter((b) => b.highEntropy).length

    return {
      blocks,
      overallEntropy,
      highEntropyBlockCount,
      totalSize: size
    }
  } finally {
    await file.close()
  }
}

/**
 * Dosyanın başlangıç magic baytlarını ve tarih/boyut bilgilerini okur.
 */
export async function getFileAnalysisInfo(path: string): Promise<FileAnalysisMeta> {
  const file = await open(path, 'r')
  try {
    const stats = await file.stat()
    const header = Buffer.alloc(16)
    const { bytesRead } = await file.read(header, 0, 16, 0)
    const magicBytesHex = Array.from(header.subarray(0, bytesRead), (byte) =>
      byte.toString(16).padStart(2, '0').toUpperCase()
    ).join(' ')

    return {
      size: stats.size,
      magicBytesHex,
      createdAt:
        Number.isFinite(stats.birthtimeMs) && stats.birthtimeMs > 0
          ? stats.birthtime.toISOString()
          : null,
      modifiedAt: Number.isFinite(stats.mtimeMs) ? stats.mtime.toISOString() : null
    }
  } finally {
    await file.close()
  }
}

/**
 * Dosyanın MD5, SHA-1 ve SHA-256 özetlerini akış (stream) halinde hesaplar.
 */
export async function computeFileHashes(
  path: string,
  onProgress: (percent: number) => void = () => undefined,
  signal?: AbortSignal
): Promise<FileHashesResult> {
  const file = await open(path, 'r')
  try {
    const { size } = await file.stat()
    const md5 = createHash('md5')
    const sha1 = createHash('sha1')
    const sha256 = createHash('sha256')

    if (size === 0) {
      onProgress(100)
      return {
        md5: md5.digest('hex'),
        sha1: sha1.digest('hex'),
        sha256: sha256.digest('hex')
      }
    }

    const buffer = Buffer.allocUnsafe(SEARCH_BUFFER_BYTES)
    let offset = 0
    let lastPercent = -1
    let iterations = 0

    while (offset < size) {
      if (signal?.aborted) {
        throw signal.reason instanceof Error
          ? signal.reason
          : new DOMException('Hash hesaplaması iptal edildi.', 'AbortError')
      }

      const toRead = Math.min(SEARCH_BUFFER_BYTES, size - offset)
      const { bytesRead } = await file.read(buffer, 0, toRead, offset)
      if (bytesRead === 0) break

      const slice = buffer.subarray(0, bytesRead)
      md5.update(slice)
      sha1.update(slice)
      sha256.update(slice)

      offset += bytesRead
      const percent = Math.min(100, Math.round((offset / size) * 100))
      if (percent !== lastPercent) {
        lastPercent = percent
        onProgress(percent)
      }

      iterations += 1
      if (iterations % 8 === 0) await yieldToEventLoop()
    }

    onProgress(100)
    return {
      md5: md5.digest('hex'),
      sha1: sha1.digest('hex'),
      sha256: sha256.digest('hex')
    }
  } finally {
    await file.close()
  }
}
