import { open } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import { fileTypeFromBuffer } from 'file-type'
import type { FileInfo } from '../shared/types'

export const MAGIC_BYTES_LIMIT = 4100
export const CONTENT_ANALYSIS_LIMIT = 8 * 1024

const extensionTypes: Record<string, { format: string; mimeType: string }> = {
  accdb: { format: 'accdb', mimeType: 'application/x-msaccess' },
  apk: { format: 'apk', mimeType: 'application/vnd.android.package-archive' },
  ass: { format: 'ass', mimeType: 'text/plain' },
  avif: { format: 'avif', mimeType: 'image/avif' },
  blend: { format: 'blend', mimeType: 'application/x-blender' },
  bmp: { format: 'bmp', mimeType: 'image/bmp' },
  brep: { format: 'brep', mimeType: 'application/x-brep' },
  '7z': { format: '7z', mimeType: 'application/x-7z-compressed' },
  bat: { format: 'bat', mimeType: 'text/plain' },
  c: { format: 'c', mimeType: 'text/x-c' },
  cab: { format: 'cab', mimeType: 'application/vnd.ms-cab-compressed' },
  cc: { format: 'cpp', mimeType: 'text/x-c++' },
  cdf: { format: 'cdf', mimeType: 'application/x-netcdf' },
  cer: { format: 'cer', mimeType: 'application/pkix-cert' },
  chm: { format: 'chm', mimeType: 'application/vnd.ms-htmlhelp' },
  class: { format: 'class', mimeType: 'application/java-vm' },
  crt: { format: 'crt', mimeType: 'application/x-x509-ca-cert' },
  csv: { format: 'csv', mimeType: 'text/csv' },
  css: { format: 'css', mimeType: 'text/css' },
  cpp: { format: 'cpp', mimeType: 'text/x-c++' },
  cs: { format: 'cs', mimeType: 'text/x-csharp' },
  db: { format: 'sqlite', mimeType: 'application/x-sqlite3' },
  db3: { format: 'sqlite', mimeType: 'application/x-sqlite3' },
  dcm: { format: 'dcm', mimeType: 'application/dicom' },
  deb: { format: 'deb', mimeType: 'application/x-deb' },
  desktop: { format: 'desktop', mimeType: 'application/x-desktop' },
  dex: { format: 'dex', mimeType: 'application/vnd.android.dex' },
  djv: { format: 'djvu', mimeType: 'image/vnd.djvu' },
  djvu: { format: 'djvu', mimeType: 'image/vnd.djvu' },
  dll: { format: 'dll', mimeType: 'application/vnd.microsoft.portable-executable' },
  dmg: { format: 'dmg', mimeType: 'application/x-apple-diskimage' },
  doc: { format: 'doc', mimeType: 'application/msword' },
  docx: {
    format: 'docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  },
  dwg: { format: 'dwg', mimeType: 'application/vnd.dwg' },
  dxf: { format: 'dxf', mimeType: 'application/dxf' },
  dylib: { format: 'dylib', mimeType: 'application/x-mach-binary' },
  elf: { format: 'elf', mimeType: 'application/x-elf' },
  eml: { format: 'eml', mimeType: 'message/rfc822' },
  exe: { format: 'exe', mimeType: 'application/vnd.microsoft.portable-executable' },
  fit: { format: 'fits', mimeType: 'application/fits' },
  fits: { format: 'fits', mimeType: 'application/fits' },
  gif: { format: 'gif', mimeType: 'image/gif' },
  go: { format: 'go', mimeType: 'text/x-go' },
  h: { format: 'h', mimeType: 'text/x-c' },
  h5: { format: 'hdf5', mimeType: 'application/x-hdf5' },
  har: { format: 'har', mimeType: 'application/json' },
  hdf: { format: 'hdf5', mimeType: 'application/x-hdf5' },
  hdf5: { format: 'hdf5', mimeType: 'application/x-hdf5' },
  hpp: { format: 'cpp', mimeType: 'text/x-c++' },
  htm: { format: 'html', mimeType: 'text/html' },
  html: { format: 'html', mimeType: 'text/html' },
  ics: { format: 'ics', mimeType: 'text/calendar' },
  igs: { format: 'iges', mimeType: 'model/iges' },
  iges: { format: 'iges', mimeType: 'model/iges' },
  img: { format: 'img', mimeType: 'application/x-raw-disk-image' },
  ini: { format: 'ini', mimeType: 'text/plain' },
  iso: { format: 'iso', mimeType: 'application/x-iso9660-image' },
  jar: { format: 'jar', mimeType: 'application/java-archive' },
  jpeg: { format: 'jpeg', mimeType: 'image/jpeg' },
  jpg: { format: 'jpg', mimeType: 'image/jpeg' },
  jsonl: { format: 'jsonl', mimeType: 'application/x-ndjson' },
  flac: { format: 'flac', mimeType: 'audio/flac' },
  lnk: { format: 'lnk', mimeType: 'application/x-ms-shortcut' },
  m3u: { format: 'm3u', mimeType: 'audio/x-mpegurl' },
  m3u8: { format: 'm3u8', mimeType: 'application/vnd.apple.mpegurl' },
  m4a: { format: 'm4a', mimeType: 'audio/mp4' },
  mat: { format: 'mat', mimeType: 'application/x-matlab-data' },
  mdb: { format: 'mdb', mimeType: 'application/x-msaccess' },
  mkv: { format: 'mkv', mimeType: 'video/x-matroska' },
  mp4: { format: 'mp4', mimeType: 'video/mp4' },
  msg: { format: 'msg', mimeType: 'application/vnd.ms-outlook' },
  msi: { format: 'msi', mimeType: 'application/x-msi' },
  nc: { format: 'netcdf', mimeType: 'application/x-netcdf' },
  ndjson: { format: 'ndjson', mimeType: 'application/x-ndjson' },
  npy: { format: 'npy', mimeType: 'application/x-npy' },
  npz: { format: 'npz', mimeType: 'application/x-npz' },
  o: { format: 'o', mimeType: 'application/x-elf' },
  ocx: { format: 'ocx', mimeType: 'application/vnd.microsoft.portable-executable' },
  ogg: { format: 'ogg', mimeType: 'audio/ogg' },
  ost: { format: 'pst', mimeType: 'application/vnd.ms-outlook-pst' },
  pem: { format: 'pem', mimeType: 'application/x-pem-file' },
  pickle: { format: 'pickle', mimeType: 'application/x-python-pickle' },
  pkl: { format: 'pkl', mimeType: 'application/x-python-pickle' },
  plist: { format: 'plist', mimeType: 'application/x-plist' },
  pls: { format: 'pls', mimeType: 'audio/x-scpls' },
  pst: { format: 'pst', mimeType: 'application/vnd.ms-outlook-pst' },
  rar: { format: 'rar', mimeType: 'application/vnd.rar' },
  reg: { format: 'reg', mimeType: 'text/plain' },
  rpm: { format: 'rpm', mimeType: 'application/x-rpm' },
  s3db: { format: 'sqlite', mimeType: 'application/x-sqlite3' },
  scr: { format: 'scr', mimeType: 'application/vnd.microsoft.portable-executable' },
  sl3: { format: 'sqlite', mimeType: 'application/x-sqlite3' },
  so: { format: 'so', mimeType: 'application/x-elf' },
  squashfs: { format: 'squashfs', mimeType: 'application/x-squashfs' },
  srt: { format: 'srt', mimeType: 'application/x-subrip' },
  step: { format: 'step', mimeType: 'application/step' },
  stp: { format: 'step', mimeType: 'application/step' },
  sys: { format: 'sys', mimeType: 'application/vnd.microsoft.portable-executable' },
  tar: { format: 'tar', mimeType: 'application/x-tar' },
  tgz: { format: 'tgz', mimeType: 'application/gzip' },
  torrent: { format: 'torrent', mimeType: 'application/x-bittorrent' },
  url: { format: 'url', mimeType: 'application/internet-shortcut' },
  vcf: { format: 'vcf', mimeType: 'text/vcard' },
  vhd: { format: 'vhd', mimeType: 'application/x-vhd' },
  vhdx: { format: 'vhdx', mimeType: 'application/x-vhdx' },
  vmdk: { format: 'vmdk', mimeType: 'application/x-vmdk' },
  vtt: { format: 'vtt', mimeType: 'text/vtt' },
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
    if (tag === 'CDF\x01' || tag === 'CDF\x02') {
      return {
        detectedFormat: 'netcdf',
        mimeType: 'application/x-netcdf',
        detectionSource: 'magic'
      }
    }
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x48 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { detectedFormat: 'hdf5', mimeType: 'application/x-hdf5', detectionSource: 'magic' }
  }
  if (bytes.length >= 10 && Buffer.from(bytes.subarray(0, 10)).toString('ascii') === 'SIMPLE  = ') {
    return { detectedFormat: 'fits', mimeType: 'application/fits', detectionSource: 'magic' }
  }
  if (bytes.length >= 132 && Buffer.from(bytes.subarray(128, 132)).toString('ascii') === 'DICM') {
    return { detectedFormat: 'dcm', mimeType: 'application/dicom', detectionSource: 'magic' }
  }
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x93 &&
    Buffer.from(bytes.subarray(1, 6)).toString('ascii') === 'NUMPY'
  ) {
    return { detectedFormat: 'npy', mimeType: 'application/x-npy', detectionSource: 'magic' }
  }
  if (
    bytes.length >= 16 &&
    Buffer.from(bytes.subarray(0, 16)).toString('ascii').includes('MATLAB 5.0')
  ) {
    return {
      detectedFormat: 'mat',
      mimeType: 'application/x-matlab-data',
      detectionSource: 'magic'
    }
  }
  if (
    bytes.length >= 6 &&
    /^AC10\d{2}$/.test(Buffer.from(bytes.subarray(0, 6)).toString('ascii'))
  ) {
    return { detectedFormat: 'dwg', mimeType: 'application/vnd.dwg', detectionSource: 'magic' }
  }
  if (
    bytes.length >= 12 &&
    Buffer.from(bytes.subarray(0, 12)).toString('ascii') === 'ISO-10303-21'
  ) {
    return { detectedFormat: 'step', mimeType: 'application/step', detectionSource: 'magic' }
  }
  if (bytes.length >= 6 && Buffer.from(bytes.subarray(0, 6)).toString('ascii') === 'bplist') {
    return { detectedFormat: 'bplist', mimeType: 'application/x-plist', detectionSource: 'magic' }
  }
  if (
    bytes.length >= 20 &&
    bytes[0] === 0x4c &&
    bytes[1] === 0x00 &&
    bytes[2] === 0x00 &&
    bytes[3] === 0x00 &&
    bytes[4] === 0x01 &&
    bytes[5] === 0x14 &&
    bytes[6] === 0x02 &&
    bytes[7] === 0x00
  ) {
    return {
      detectedFormat: 'lnk',
      mimeType: 'application/x-ms-shortcut',
      detectionSource: 'magic'
    }
  }
  if (bytes.length >= 4 && Buffer.from(bytes.subarray(0, 4)).toString('ascii') === 'ITSF') {
    return {
      detectedFormat: 'chm',
      mimeType: 'application/vnd.ms-htmlhelp',
      detectionSource: 'magic'
    }
  }
  if (
    bytes.length >= 16 &&
    Buffer.from(bytes.subarray(0, 8)).toString('ascii') === 'AT&TFORM' &&
    ['DJVU', 'DJVM', 'PM44', 'BM44', 'THUM'].includes(
      Buffer.from(bytes.subarray(12, 16)).toString('ascii')
    )
  ) {
    return {
      detectedFormat: 'djvu',
      mimeType: 'image/vnd.djvu',
      detectionSource: 'magic'
    }
  }
  if (
    bytes.length >= 19 &&
    bytes[0] === 0x00 &&
    bytes[1] === 0x01 &&
    bytes[2] === 0x00 &&
    bytes[3] === 0x00
  ) {
    const jetSig = Buffer.from(bytes.subarray(4, 19)).toString('ascii')
    if (jetSig === 'Standard Jet DB') {
      return {
        detectedFormat: 'mdb',
        mimeType: 'application/x-msaccess',
        detectionSource: 'magic'
      }
    }
    if (jetSig === 'Standard ACE DB') {
      return {
        detectedFormat: 'accdb',
        mimeType: 'application/x-msaccess',
        detectionSource: 'magic'
      }
    }
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x21 &&
    bytes[1] === 0x42 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x4e
  ) {
    return {
      detectedFormat: 'pst',
      mimeType: 'application/vnd.ms-outlook-pst',
      detectionSource: 'magic'
    }
  }
  if (bytes.length >= 7 && Buffer.from(bytes.subarray(0, 7)).toString('ascii') === 'BLENDER') {
    return {
      detectedFormat: 'blend',
      mimeType: 'application/x-blender',
      detectionSource: 'magic'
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
