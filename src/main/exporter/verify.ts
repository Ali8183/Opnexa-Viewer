import { randomUUID } from 'node:crypto'
import { open, rename, rm, stat } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import yaml from 'js-yaml'
import { XMLValidator } from 'fast-xml-parser'

const HEADER_PROBE_BYTES = 16 * 1024
const TEXT_VALIDATION_LIMIT_BYTES = 64 * 1024 * 1024

function hasPrefix(buffer: Buffer, bytes: number[], offset = 0): boolean {
  if (buffer.length < offset + bytes.length) return false
  return bytes.every((byte, index) => buffer[offset + index] === byte)
}

function hasAscii(buffer: Buffer, text: string, offset = 0): boolean {
  if (buffer.length < offset + text.length) return false
  return buffer.subarray(offset, offset + text.length).toString('ascii') === text
}

async function readHead(filePath: string, maxBytes: number): Promise<Buffer> {
  const handle = await open(filePath, 'r')
  try {
    const info = await handle.stat()
    const length = Math.min(info.size, maxBytes)
    const buffer = Buffer.allocUnsafe(length)
    const { bytesRead } = await handle.read(buffer, 0, length, 0)
    return buffer.subarray(0, bytesRead)
  } finally {
    await handle.close()
  }
}

async function readTail(filePath: string, maxBytes: number): Promise<Buffer> {
  const handle = await open(filePath, 'r')
  try {
    const info = await handle.stat()
    const start = Math.max(0, info.size - maxBytes)
    const length = info.size - start
    const buffer = Buffer.allocUnsafe(length)
    const { bytesRead } = await handle.read(buffer, 0, length, start)
    return buffer.subarray(0, bytesRead)
  } finally {
    await handle.close()
  }
}

/**
 * Dönüştürülmüş çıktı dosyasının boş olmadığını ve hedef format imzası/yapısına uyduğunu doğrular.
 */
export async function verifyConvertedOutput(
  filePath: string,
  targetFormat: string
): Promise<number> {
  const fileStat = await stat(filePath)
  if (!fileStat.isFile()) {
    throw new Error('Dönüştürülen çıktı geçerli bir dosya değil.')
  }
  if (fileStat.size <= 0) {
    throw new Error('Dönüştürülen çıktı dosyası boş (0 bayt).')
  }

  const fmt = targetFormat.toLowerCase().replace(/^\./, '')
  const head = await readHead(filePath, HEADER_PROBE_BYTES)

  switch (fmt) {
    case 'png': {
      if (!hasPrefix(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
        throw new Error('PNG çıktısı geçersiz imza içeriyor.')
      }
      const tail = await readTail(filePath, 64)
      if (!tail.includes(Buffer.from('IEND', 'ascii'))) {
        throw new Error('PNG çıktısı kesilmiş görünüyor (IEND eksik).')
      }
      break
    }
    case 'jpg':
    case 'jpeg': {
      if (!hasPrefix(head, [0xff, 0xd8, 0xff])) {
        throw new Error('JPEG çıktısı geçersiz başlığa sahip.')
      }
      const tail = await readTail(filePath, 16)
      if (tail.length < 2 || tail[tail.length - 2] !== 0xff || tail[tail.length - 1] !== 0xd9) {
        throw new Error('JPEG çıktısı kesilmiş görünüyor (EOI eksik).')
      }
      break
    }
    case 'webp': {
      if (!hasAscii(head, 'RIFF', 0) || !hasAscii(head, 'WEBP', 8)) {
        throw new Error('WebP çıktısı RIFF/WEBP başlığına sahip değil.')
      }
      break
    }
    case 'bmp': {
      if (!hasAscii(head, 'BM', 0) || fileStat.size < 26) {
        throw new Error('BMP çıktısı geçersiz başlığa sahip.')
      }
      break
    }
    case 'gif': {
      if (!hasAscii(head, 'GIF87a', 0) && !hasAscii(head, 'GIF89a', 0)) {
        throw new Error('GIF çıktısı geçersiz imzaya sahip.')
      }
      break
    }
    case 'ico': {
      if (!hasPrefix(head, [0x00, 0x00, 0x01, 0x00])) {
        throw new Error('ICO çıktısı geçersiz imzaya sahip.')
      }
      break
    }
    case 'tif':
    case 'tiff': {
      const valid =
        hasPrefix(head, [0x49, 0x49, 0x2a, 0x00]) ||
        hasPrefix(head, [0x4d, 0x4d, 0x00, 0x2a]) ||
        hasPrefix(head, [0x49, 0x49, 0x2b, 0x00]) ||
        hasPrefix(head, [0x4d, 0x4d, 0x00, 0x2b])
      if (!valid) throw new Error('TIFF çıktısı geçersiz bayt sırası başlığına sahip.')
      break
    }
    case 'ppm':
    case 'pgm':
    case 'pbm': {
      if (!/^P[1-6]\s/.test(head.subarray(0, 16).toString('ascii'))) {
        throw new Error('Netpbm çıktısı geçersiz başlığa sahip.')
      }
      break
    }
    case 'pdf': {
      if (!head.subarray(0, 1024).includes(Buffer.from('%PDF-', 'ascii'))) {
        throw new Error('PDF çıktısı %PDF- başlığına sahip değil.')
      }
      const tail = await readTail(filePath, 1024)
      if (!tail.includes(Buffer.from('%%EOF', 'ascii'))) {
        throw new Error('PDF çıktısı %%EOF sonlandırıcısını içermiyor.')
      }
      break
    }
    case 'zip':
    case 'xlsx':
    case 'docx':
    case 'pptx':
    case 'ods':
    case 'odt':
    case 'odp': {
      if (
        !hasPrefix(head, [0x50, 0x4b, 0x03, 0x04]) &&
        !hasPrefix(head, [0x50, 0x4b, 0x05, 0x06])
      ) {
        throw new Error(`${fmt.toUpperCase()} çıktısı geçerli PK ZIP imzasına sahip değil.`)
      }
      break
    }
    case '7z': {
      if (!hasPrefix(head, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) {
        throw new Error('7z çıktısı geçersiz imzaya sahip.')
      }
      break
    }
    case 'gz':
    case 'tgz':
    case 'tar.gz': {
      if (!hasPrefix(head, [0x1f, 0x8b])) {
        throw new Error('GZIP çıktısı geçersiz imzaya sahip.')
      }
      break
    }
    case 'tar': {
      if (fileStat.size < 512) {
        throw new Error('TAR çıktısı geçersiz boyuta sahip.')
      }
      break
    }
    case 'wav': {
      if (!hasAscii(head, 'RIFF', 0) || !hasAscii(head, 'WAVE', 8)) {
        throw new Error('WAV çıktısı RIFF/WAVE başlığına sahip değil.')
      }
      break
    }
    case 'flac': {
      if (!hasAscii(head, 'fLaC', 0)) {
        throw new Error('FLAC çıktısı fLaC imzasına sahip değil.')
      }
      break
    }
    case 'ogg':
    case 'opus':
    case 'oga':
    case 'ogv': {
      if (!hasAscii(head, 'OggS', 0)) {
        throw new Error('OGG çıktısı OggS imzasına sahip değil.')
      }
      break
    }
    case 'mp4':
    case 'm4a':
    case 'mov': {
      if (!head.subarray(0, 32).includes(Buffer.from('ftyp', 'ascii'))) {
        throw new Error(`${fmt.toUpperCase()} çıktısı geçerli ISO ftyp kutusuna sahip değil.`)
      }
      break
    }
    case 'webm':
    case 'mkv': {
      if (!hasPrefix(head, [0x1a, 0x45, 0xdf, 0xa3])) {
        throw new Error(`${fmt.toUpperCase()} çıktısı geçerli EBML başlığına sahip değil.`)
      }
      break
    }
    case 'avi': {
      if (!hasAscii(head, 'RIFF', 0) || !hasAscii(head, 'AVI ', 8)) {
        throw new Error('AVI çıktısı RIFF/AVI başlığına sahip değil.')
      }
      break
    }
    case 'aiff':
    case 'aif': {
      if (!hasAscii(head, 'FORM', 0)) {
        throw new Error('AIFF çıktısı FORM başlığına sahip değil.')
      }
      break
    }
    case 'glb': {
      if (!hasAscii(head, 'glTF', 0)) {
        throw new Error('GLB çıktısı glTF başlığına sahip değil.')
      }
      break
    }
    case 'json':
    case 'geojson': {
      if (fileStat.size <= TEXT_VALIDATION_LIMIT_BYTES) {
        const text = (await readHead(filePath, fileStat.size)).toString('utf8')
        JSON.parse(text)
      }
      break
    }
    case 'jsonl':
    case 'ndjson': {
      if (fileStat.size <= TEXT_VALIDATION_LIMIT_BYTES) {
        const text = (await readHead(filePath, fileStat.size)).toString('utf8')
        const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0)
        if (lines.length === 0) throw new Error('JSONL çıktısı boş.')
        for (const line of lines.slice(0, 1000)) JSON.parse(line)
      }
      break
    }
    case 'yaml':
    case 'yml': {
      if (fileStat.size <= TEXT_VALIDATION_LIMIT_BYTES) {
        const text = (await readHead(filePath, fileStat.size)).toString('utf8')
        yaml.load(text)
      }
      break
    }
    case 'xml':
    case 'svg':
    case 'kml':
    case 'gpx':
    case 'xspf': {
      if (fileStat.size <= TEXT_VALIDATION_LIMIT_BYTES) {
        const text = (await readHead(filePath, fileStat.size)).toString('utf8')
        const valid = XMLValidator.validate(text)
        if (valid !== true) {
          throw new Error(`XML/SVG doğrulaması başarısız: ${valid.err.msg}`)
        }
      }
      break
    }
    case 'vtt': {
      if (
        !head
          .toString('utf8')
          .replace(/^\uFEFF/, '')
          .startsWith('WEBVTT')
      ) {
        throw new Error('WebVTT çıktısı WEBVTT başlığına sahip değil.')
      }
      break
    }
    case 'ps':
    case 'eps': {
      if (!head.toString('ascii').includes('%!PS')) {
        throw new Error('PostScript/EPS çıktısı geçerli %!PS başlığına sahip değil.')
      }
      break
    }
    case 'rtf': {
      if (!head.toString('ascii').trimStart().startsWith('{\\rtf')) {
        throw new Error('RTF çıktısı geçerli başlığa sahip değil.')
      }
      break
    }
    default:
      break
  }

  return fileStat.size
}

/**
 * Çıktıyı hedef klasörde geçici dosyaya yazar, doğrular ve atomik olarak hedef yola taşır.
 * Kaynak dosyanın üzerine asla yazmaz.
 */
export async function atomicConvertToFile(
  sourcePath: string,
  outputPath: string,
  targetFormat: string,
  writeTemp: (tempPath: string) => Promise<void>
): Promise<number> {
  const resolvedSource = resolve(sourcePath)
  const resolvedOutput = resolve(outputPath)
  const isSamePath =
    process.platform === 'win32'
      ? resolvedSource.toLowerCase() === resolvedOutput.toLowerCase()
      : resolvedSource === resolvedOutput
  if (isSamePath) {
    throw new Error('Kaynak dosyanın üzerine doğrudan yazılamaz; farklı bir çıktı yolu seçin.')
  }

  const ext = targetFormat.toLowerCase().replace(/^\./, '')
  const tempPath = join(dirname(resolvedOutput), `.opnexa-export-${randomUUID()}.${ext}`)
  try {
    await writeTemp(tempPath)
    const bytesWritten = await verifyConvertedOutput(tempPath, ext)
    await rename(tempPath, resolvedOutput)
    return bytesWritten
  } finally {
    await rm(tempPath, { force: true }).catch(() => {})
  }
}
