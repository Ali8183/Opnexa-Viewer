import { open } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import { fileTypeFromBuffer } from 'file-type'
import type { FileInfo } from '../shared/types'

export const MAGIC_BYTES_LIMIT = 4100
export const CONTENT_ANALYSIS_LIMIT = 8 * 1024

const extensionTypes: Record<string, { format: string; mimeType: string }> = {
  apk: { format: 'apk', mimeType: 'application/vnd.android.package-archive' },
  avif: { format: 'avif', mimeType: 'image/avif' },
  bmp: { format: 'bmp', mimeType: 'image/bmp' },
  '7z': { format: '7z', mimeType: 'application/x-7z-compressed' },
  bat: { format: 'bat', mimeType: 'text/plain' },
  c: { format: 'c', mimeType: 'text/x-c' },
  cab: { format: 'cab', mimeType: 'application/vnd.ms-cab-compressed' },
  cc: { format: 'cpp', mimeType: 'text/x-c++' },
  class: { format: 'class', mimeType: 'application/java-vm' },
  csv: { format: 'csv', mimeType: 'text/csv' },
  css: { format: 'css', mimeType: 'text/css' },
  cpp: { format: 'cpp', mimeType: 'text/x-c++' },
  cs: { format: 'cs', mimeType: 'text/x-csharp' },
  deb: { format: 'deb', mimeType: 'application/x-deb' },
  dex: { format: 'dex', mimeType: 'application/vnd.android.dex' },
  dll: { format: 'dll', mimeType: 'application/vnd.microsoft.portable-executable' },
  dmg: { format: 'dmg', mimeType: 'application/x-apple-diskimage' },
  doc: { format: 'doc', mimeType: 'application/msword' },
  docx: {
    format: 'docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  },
  dylib: { format: 'dylib', mimeType: 'application/x-mach-binary' },
  elf: { format: 'elf', mimeType: 'application/x-elf' },
  exe: { format: 'exe', mimeType: 'application/vnd.microsoft.portable-executable' },
  gif: { format: 'gif', mimeType: 'image/gif' },
  go: { format: 'go', mimeType: 'text/x-go' },
  h: { format: 'h', mimeType: 'text/x-c' },
  hpp: { format: 'cpp', mimeType: 'text/x-c++' },
  htm: { format: 'html', mimeType: 'text/html' },
  html: { format: 'html', mimeType: 'text/html' },
  img: { format: 'img', mimeType: 'application/x-raw-disk-image' },
  ini: { format: 'ini', mimeType: 'text/plain' },
  iso: { format: 'iso', mimeType: 'application/x-iso9660-image' },
  jar: { format: 'jar', mimeType: 'application/java-archive' },
  jpeg: { format: 'jpeg', mimeType: 'image/jpeg' },
  jpg: { format: 'jpg', mimeType: 'image/jpeg' },
  flac: { format: 'flac', mimeType: 'audio/flac' },
  m4a: { format: 'm4a', mimeType: 'audio/mp4' },
  mkv: { format: 'mkv', mimeType: 'video/x-matroska' },
  mp4: { format: 'mp4', mimeType: 'video/mp4' },
  msi: { format: 'msi', mimeType: 'application/x-msi' },
  o: { format: 'o', mimeType: 'application/x-elf' },
  ocx: { format: 'ocx', mimeType: 'application/vnd.microsoft.portable-executable' },
  ogg: { format: 'ogg', mimeType: 'audio/ogg' },
  rar: { format: 'rar', mimeType: 'application/vnd.rar' },
  rpm: { format: 'rpm', mimeType: 'application/x-rpm' },
  scr: { format: 'scr', mimeType: 'application/vnd.microsoft.portable-executable' },
  so: { format: 'so', mimeType: 'application/x-elf' },
  squashfs: { format: 'squashfs', mimeType: 'application/x-squashfs' },
  sys: { format: 'sys', mimeType: 'application/vnd.microsoft.portable-executable' },
  tar: { format: 'tar', mimeType: 'application/x-tar' },
  tgz: { format: 'tgz', mimeType: 'application/gzip' },
  vhd: { format: 'vhd', mimeType: 'application/x-vhd' },
  vhdx: { format: 'vhdx', mimeType: 'application/x-vhdx' },
  vmdk: { format: 'vmdk', mimeType: 'application/x-vmdk' },
  wasm: { format: 'wasm', mimeType: 'application/wasm' },
  wim: { format: 'wim', mimeType: 'application/x-ms-wim' },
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
  const magicWindow = content.subarray(0, MAGIC_BYTES_LIMIT)
  const magicType = await fileTypeFromBuffer(magicWindow)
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

  const customMagic = detectCustomMagic(magicWindow)
  if (customMagic) return customMagic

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

function detectCustomMagic(
  bytes: Uint8Array
): Pick<FileInfo, 'detectedFormat' | 'mimeType' | 'detectionSource'> | null {
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x64 &&
    bytes[1] === 0x65 &&
    bytes[2] === 0x78 &&
    bytes[3] === 0x0a
  ) {
    return {
      detectedFormat: 'dex',
      mimeType: 'application/vnd.android.dex',
      detectionSource: 'magic'
    }
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x4d &&
    bytes[1] === 0x53 &&
    bytes[2] === 0x57 &&
    bytes[3] === 0x49 &&
    bytes[4] === 0x4d &&
    bytes[5] === 0x00 &&
    bytes[6] === 0x00 &&
    bytes[7] === 0x00
  ) {
    return { detectedFormat: 'wim', mimeType: 'application/x-ms-wim', detectionSource: 'magic' }
  }
  if (bytes.length >= 8 && Buffer.from(bytes.subarray(0, 8)).toString('ascii') === 'vhdxfile') {
    return { detectedFormat: 'vhdx', mimeType: 'application/x-vhdx', detectionSource: 'magic' }
  }
  if (bytes.length >= 4 && Buffer.from(bytes.subarray(0, 4)).toString('ascii') === 'KDMV') {
    return { detectedFormat: 'vmdk', mimeType: 'application/x-vmdk', detectionSource: 'magic' }
  }
  if (bytes.length >= 4) {
    const tag = Buffer.from(bytes.subarray(0, 4)).toString('ascii')
    if (tag === 'hsqs' || tag === 'sqsh') {
      return {
        detectedFormat: 'squashfs',
        mimeType: 'application/x-squashfs',
        detectionSource: 'magic'
      }
    }
  }
  return null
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
    let format = await detectFormat(prefix.subarray(0, bytesRead), extension)

    if (format.detectionSource !== 'magic' && size >= 0x8006) {
      const isoMagic = Buffer.alloc(5)
      const isoRead = await file.read(isoMagic, 0, 5, 0x8001)
      if (isoRead.bytesRead === 5 && isoMagic.toString('ascii') === 'CD001') {
        format = {
          detectedFormat: 'iso',
          mimeType: 'application/x-iso9660-image',
          detectionSource: 'magic'
        }
      }
    }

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
