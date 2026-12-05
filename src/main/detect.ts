import { open } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import { fileTypeFromBuffer } from 'file-type'
import type { FileInfo } from '../shared/types'

export const MAGIC_BYTES_LIMIT = 4100
export const CONTENT_ANALYSIS_LIMIT = 8 * 1024

const extensionTypes: Record<string, { format: string; mimeType: string }> = {
  avif: { format: 'avif', mimeType: 'image/avif' },
  bmp: { format: 'bmp', mimeType: 'image/bmp' },
  '7z': { format: '7z', mimeType: 'application/x-7z-compressed' },
  bat: { format: 'bat', mimeType: 'text/plain' },
  c: { format: 'c', mimeType: 'text/x-c' },
  cc: { format: 'cpp', mimeType: 'text/x-c++' },
  csv: { format: 'csv', mimeType: 'text/csv' },
  css: { format: 'css', mimeType: 'text/css' },
  cpp: { format: 'cpp', mimeType: 'text/x-c++' },
  cs: { format: 'cs', mimeType: 'text/x-csharp' },
  doc: { format: 'doc', mimeType: 'application/msword' },
  docx: {
    format: 'docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  },
  exe: { format: 'exe', mimeType: 'application/vnd.microsoft.portable-executable' },
  gif: { format: 'gif', mimeType: 'image/gif' },
  go: { format: 'go', mimeType: 'text/x-go' },
  h: { format: 'h', mimeType: 'text/x-c' },
  hpp: { format: 'cpp', mimeType: 'text/x-c++' },
  htm: { format: 'html', mimeType: 'text/html' },
  html: { format: 'html', mimeType: 'text/html' },
  ini: { format: 'ini', mimeType: 'text/plain' },
  jpeg: { format: 'jpeg', mimeType: 'image/jpeg' },
  jpg: { format: 'jpg', mimeType: 'image/jpeg' },
  flac: { format: 'flac', mimeType: 'audio/flac' },
  m4a: { format: 'm4a', mimeType: 'audio/mp4' },
  mkv: { format: 'mkv', mimeType: 'video/x-matroska' },
  mp4: { format: 'mp4', mimeType: 'video/mp4' },
  ogg: { format: 'ogg', mimeType: 'audio/ogg' },
  rar: { format: 'rar', mimeType: 'application/vnd.rar' },
  tar: { format: 'tar', mimeType: 'application/x-tar' },
  tgz: { format: 'tgz', mimeType: 'application/gzip' },
  java: { format: 'java', mimeType: 'text/x-java-source' },
  js: { format: 'js', mimeType: 'text/javascript' },
  json: { format: 'json', mimeType: 'application/json' },
  jsx: { format: 'jsx', mimeType: 'text/jsx' },
  kt: { format: 'kt', mimeType: 'text/x-kotlin' },
  log: { format: 'log', mimeType: 'text/plain' },
  lua: { format: 'lua', mimeType: 'text/x-lua' },
  md: { format: 'md', mimeType: 'text/markdown' },
  mp3: { format: 'mp3', mimeType: 'audio/mpeg' },
  pdf: { format: 'pdf', mimeType: 'application/pdf' },
  php: { format: 'php', mimeType: 'application/x-php' },
  png: { format: 'png', mimeType: 'image/png' },
  ps1: { format: 'ps1', mimeType: 'text/plain' },
  py: { format: 'py', mimeType: 'text/x-python' },
  rb: { format: 'rb', mimeType: 'text/x-ruby' },
  rs: { format: 'rs', mimeType: 'text/x-rust' },
  sh: { format: 'sh', mimeType: 'application/x-sh' },
  sql: { format: 'sql', mimeType: 'application/sql' },
  svg: { format: 'svg', mimeType: 'image/svg+xml' },
  txt: { format: 'txt', mimeType: 'text/plain' },
  toml: { format: 'toml', mimeType: 'application/toml' },
  ts: { format: 'ts', mimeType: 'text/typescript' },
  tsx: { format: 'tsx', mimeType: 'text/tsx' },
  tga: { format: 'tga', mimeType: 'image/x-tga' },
  wav: { format: 'wav', mimeType: 'audio/wav' },
  webp: { format: 'webp', mimeType: 'image/webp' },
  aac: { format: 'aac', mimeType: 'audio/aac' },
  m4v: { format: 'm4v', mimeType: 'video/mp4' },
  xml: { format: 'xml', mimeType: 'application/xml' },
  yaml: { format: 'yaml', mimeType: 'application/yaml' },
  yml: { format: 'yaml', mimeType: 'application/yaml' },
  zip: { format: 'zip', mimeType: 'application/zip' }
}

function isContinuationByte(byte: number): boolean {
  return byte >= 0x80 && byte <= 0xbf
}

function countInvalidUtf8Bytes(bytes: Uint8Array): number {
  let invalidBytes = 0

  for (let index = 0; index < bytes.length;) {
    const first = bytes[index]
    if (first <= 0x7f) {
      index += 1
      continue
    }

    let sequenceLength = 0
    if (first >= 0xc2 && first <= 0xdf) sequenceLength = 2
    else if (first >= 0xe0 && first <= 0xef) sequenceLength = 3
    else if (first >= 0xf0 && first <= 0xf4) sequenceLength = 4

    let valid = sequenceLength > 0 && index + sequenceLength <= bytes.length
    if (valid) {
      for (let offset = 1; offset < sequenceLength; offset += 1) {
        const next = bytes[index + offset]
        if (!isContinuationByte(next)) {
          valid = false
          break
        }
        if (offset === 1) {
          if (first === 0xe0 && next < 0xa0) valid = false
          if (first === 0xed && next > 0x9f) valid = false
          if (first === 0xf0 && next < 0x90) valid = false
          if (first === 0xf4 && next > 0x8f) valid = false
        }
        if (!valid) break
      }
    }

    if (valid) index += sequenceLength
    else {
      invalidBytes += 1
      index += 1
    }
  }

  return invalidBytes
}

export async function detectFormat(
  content: Uint8Array,
  extension: string
): Promise<Pick<FileInfo, 'detectedFormat' | 'mimeType' | 'detectionSource'>> {
  const magicType = await fileTypeFromBuffer(content.subarray(0, MAGIC_BYTES_LIMIT))
  const isTgaCursorCollision =
    extension.toLowerCase() === 'tga' &&
    magicType?.ext === 'cur' &&
    content.length >= 18 &&
    content[1] === 0 &&
    [1, 2, 3, 9, 10, 11].includes(content[2]) &&
    (content[12] | (content[13] << 8)) > 0 &&
    (content[14] | (content[15] << 8)) > 0 &&
    [8, 15, 16, 24, 32].includes(content[16])
  if (magicType && !isTgaCursorCollision) {
    return { detectedFormat: magicType.ext, mimeType: magicType.mime, detectionSource: 'magic' }
  }

  const extensionType = extensionTypes[extension.toLowerCase()]
  if (extensionType) {
    return {
      detectedFormat: extensionType.format,
      mimeType: extensionType.mimeType,
      detectionSource: 'extension'
    }
  }

  if (content.length > 0) {
    const analyzedBytes = content.subarray(0, CONTENT_ANALYSIS_LIMIT)
    let nullBytes = 0
    for (const byte of analyzedBytes) {
      if (byte === 0) nullBytes += 1
    }

    const nullRatio = nullBytes / analyzedBytes.length
    const invalidUtf8Ratio = countInvalidUtf8Bytes(analyzedBytes) / analyzedBytes.length
    if (nullRatio <= 0.01 && invalidUtf8Ratio <= 0.1) {
      return { detectedFormat: 'text', mimeType: 'text/plain', detectionSource: 'content' }
    }
  }

  return { detectedFormat: 'unknown', mimeType: 'unknown', detectionSource: 'unknown' }
}

export function getFileErrorMessage(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
      ? error.code
      : undefined

  if (code === 'ENOENT' || code === 'ENOTDIR') return 'Dosya bulunamadı veya artık erişilemiyor.'
  if (code === 'EACCES' || code === 'EPERM') return 'Dosyayı okumak için izniniz yok.'
  if (error instanceof Error && error.message) return `Dosya okunamadı: ${error.message}`
  return 'Dosya okunamadı. Lütfen dosya yolunu ve erişim izinlerini kontrol edin.'
}

export async function detectFile(path: string): Promise<FileInfo> {
  let file
  try {
    file = await open(path, 'r')
    const { size } = await file.stat()
    const prefix = Buffer.alloc(CONTENT_ANALYSIS_LIMIT)
    const { bytesRead } = await file.read(prefix, 0, prefix.length, 0)
    const extension = extname(path).slice(1).toLowerCase()
    const format = await detectFormat(prefix.subarray(0, bytesRead), extension)

    return {
      path,
      name: basename(path),
      extension,
      size,
      ...format
    }
  } catch (error) {
    throw new Error(getFileErrorMessage(error), { cause: error })
  } finally {
    await file?.close()
  }
}
