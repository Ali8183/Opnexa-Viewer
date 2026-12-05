import { open } from 'node:fs/promises'
import { extname } from 'node:path'
import { listSevenZipEntries, MAX_ARCHIVE_ENTRIES } from './archive'
import type {
  DiskImageDocument,
  FilesystemSignatureInfo,
  PartitionEntry,
  PartitionTableInfo
} from '../shared/types'

const HEADER_INSPECT_BYTES = 128 * 1024
const SECTOR_SIZE = 512

const MBR_PARTITION_TYPES: Record<number, string> = {
  0x01: 'FAT12',
  0x04: 'FAT16 (<32MB)',
  0x05: 'Extended',
  0x06: 'FAT16',
  0x07: 'NTFS / exFAT / HPFS',
  0x0b: 'FAT32 (CHS)',
  0x0c: 'FAT32 (LBA)',
  0x0e: 'FAT16 (LBA)',
  0x0f: 'Extended (LBA)',
  0x82: 'Linux Swap',
  0x83: 'Linux Native (ext2/3/4)',
  0x8e: 'Linux LVM',
  0xaf: 'Apple HFS/HFS+',
  0xee: 'GPT Protective MBR',
  0xef: 'EFI System Partition'
}

export const DISK_IMAGE_EXTENSIONS = new Set([
  'iso',
  'img',
  'vhd',
  'vhdx',
  'vmdk',
  'dmg',
  'wim',
  'squashfs',
  'cab',
  'msi',
  'deb',
  'rpm'
])

function formatGuid(buf: Buffer, offset: number): string {
  if (offset + 16 > buf.length) return ''
  const p1 = buf.readUInt32LE(offset).toString(16).padStart(8, '0')
  const p2 = buf
    .readUInt16LE(offset + 4)
    .toString(16)
    .padStart(4, '0')
  const p3 = buf
    .readUInt16LE(offset + 6)
    .toString(16)
    .padStart(4, '0')
  const p4 = buf.subarray(offset + 8, offset + 10).toString('hex')
  const p5 = buf.subarray(offset + 10, offset + 16).toString('hex')
  return `${p1}-${p2}-${p3}-${p4}-${p5}`.toUpperCase()
}

function readAsciiTrimmed(buf: Buffer, start: number, length: number): string | null {
  if (start < 0 || start + length > buf.length) return null
  const text = buf
    .subarray(start, start + length)
    .toString('ascii')
    .replace(/\0+$/g, '')
    .trim()
  return text.length > 0 ? text : null
}

function readUtf16LeTrimmed(buf: Buffer, start: number, byteLength: number): string | null {
  if (start < 0 || start + byteLength > buf.length) return null
  const text = buf
    .subarray(start, start + byteLength)
    .toString('utf16le')
    .replace(/\0.*$/s, '')
    .trim()
  return text.length > 0 ? text : null
}

export function detectPartitionTable(buf: Buffer): PartitionTableInfo | null {
  // GPT başlığı LBA 1 (offset 512) üzerinde "EFI PART" imzasıyla başlar
  if (buf.length >= 1024 && buf.subarray(512, 520).toString('ascii') === 'EFI PART') {
    const diskGuid = formatGuid(buf, 512 + 56)
    const partEntryLba = Number(buf.readBigUInt64LE(512 + 72))
    const numEntries = Math.min(buf.readUInt32LE(512 + 80), 128)
    const entrySize = buf.readUInt32LE(512 + 84)
    const tableOffset = partEntryLba * SECTOR_SIZE
    const entries: PartitionEntry[] = []

    if (entrySize >= 128 && entrySize <= 512 && tableOffset >= 1024) {
      for (let i = 0; i < numEntries; i += 1) {
        const off = tableOffset + i * entrySize
        if (off + 128 > buf.length) break
        const typeSlice = buf.subarray(off, off + 16)
        if (typeSlice.every((byte) => byte === 0)) continue
        const firstLba = Number(buf.readBigUInt64LE(off + 32))
        const lastLba = Number(buf.readBigUInt64LE(off + 40))
        const sectorCount = lastLba >= firstLba ? lastLba - firstLba + 1 : 0
        entries.push({
          index: i + 1,
          type: formatGuid(buf, off),
          bootable: (buf.readBigUInt64LE(off + 48) & 4n) !== 0n,
          startLba: firstLba,
          sectorCount,
          sizeBytes: sectorCount * SECTOR_SIZE,
          name: readUtf16LeTrimmed(buf, off + 56, 72) ?? undefined
        })
      }
    }

    return {
      type: 'GPT',
      diskGuid,
      entries
    }
  }

  // MBR başlığı ilk sektörün sonunda 0x55 0xAA imzasını taşır
  if (buf.length >= 512 && buf[510] === 0x55 && buf[511] === 0xaa) {
    const entries: PartitionEntry[] = []
    for (let i = 0; i < 4; i += 1) {
      const off = 446 + i * 16
      const typeCode = buf[off + 4]
      const startLba = buf.readUInt32LE(off + 8)
      const sectorCount = buf.readUInt32LE(off + 12)
      if (typeCode === 0 && sectorCount === 0) continue
      entries.push({
        index: i + 1,
        type: MBR_PARTITION_TYPES[typeCode] ?? `0x${typeCode.toString(16).padStart(2, '0')}`,
        bootable: buf[off] === 0x80,
        startLba,
        sectorCount,
        sizeBytes: sectorCount * SECTOR_SIZE
      })
    }

    if (entries.length > 0) {
      return {
        type: 'MBR',
        entries
      }
    }
  }

  return null
}

function detectFilesystemAtOffset(buf: Buffer, baseOffset: number): FilesystemSignatureInfo | null {
  // ISO9660 Primary Volume Descriptor (offset 0x8001, 0x8801, 0x9001)
  for (const isoOffset of [0x8001, 0x8801, 0x9001]) {
    if (
      baseOffset === 0 &&
      buf.length >= isoOffset + 72 &&
      buf.subarray(isoOffset, isoOffset + 5).toString('ascii') === 'CD001'
    ) {
      const volumeLabel = readAsciiTrimmed(buf, isoOffset + 39, 32)
      return {
        type: 'ISO9660',
        offset: isoOffset - 1,
        label: volumeLabel,
        details: 'ISO 9660 CD/DVD dosya sistemi imzası (CD001)'
      }
    }
  }

  // NTFS OEM ID (offset +3: "NTFS    ")
  if (
    buf.length >= baseOffset + 84 &&
    buf.subarray(baseOffset + 3, baseOffset + 11).toString('ascii') === 'NTFS    '
  ) {
    const bytesPerSector = buf.readUInt16LE(baseOffset + 11)
    const sectorsPerCluster = buf[baseOffset + 13]
    return {
      type: 'NTFS',
      offset: baseOffset,
      label: null,
      details: `Sektör: ${bytesPerSector} B, Küme: ${sectorsPerCluster} sektör`
    }
  }

  // FAT32 (offset +82: "FAT32   ")
  if (
    buf.length >= baseOffset + 90 &&
    buf.subarray(baseOffset + 82, baseOffset + 90).toString('ascii') === 'FAT32   '
  ) {
    return {
      type: 'FAT32',
      offset: baseOffset,
      label: readAsciiTrimmed(buf, baseOffset + 71, 11),
      details: 'FAT32 dosya sistemi önyükleme sektörü'
    }
  }

  // FAT16 / FAT12 (offset +54: "FAT16   " / "FAT12   ")
  if (buf.length >= baseOffset + 62) {
    const fatType = buf.subarray(baseOffset + 54, baseOffset + 62).toString('ascii')
    if (fatType === 'FAT16   ' || fatType === 'FAT12   ') {
      return {
        type: fatType.trim(),
        offset: baseOffset,
        label: readAsciiTrimmed(buf, baseOffset + 43, 11),
        details: `${fatType.trim()} dosya sistemi önyükleme sektörü`
      }
    }
  }

  // ext2/ext3/ext4 süperblok (bölüm başlangıcından +1024, magic +56 -> toplam +1080 = 0xEF53 LE)
  if (buf.length >= baseOffset + 1200 && buf.readUInt16LE(baseOffset + 1080) === 0xef53) {
    const featureCompat = buf.readUInt32LE(baseOffset + 1024 + 92)
    const featureIncompat = buf.readUInt32LE(baseOffset + 1024 + 96)
    const fsName =
      (featureIncompat & 0x40) !== 0 ? 'ext4' : (featureCompat & 0x04) !== 0 ? 'ext3' : 'ext2'
    return {
      type: fsName,
      offset: baseOffset + 1024,
      label: readAsciiTrimmed(buf, baseOffset + 1024 + 120, 16),
      details: `${fsName} Linux dosya sistemi süperbloğu`
    }
  }

  return null
}

export function inspectDiskImageHeader(
  buf: Buffer,
  extension = ''
): {
  format: string
  partitionTable: PartitionTableInfo | null
  filesystemSignature: FilesystemSignatureInfo | null
} {
  const partitionTable = detectPartitionTable(buf)

  // Konteyner imzaları
  let containerSig: FilesystemSignatureInfo | null = null
  if (buf.length >= 8 && buf.subarray(0, 8).toString('ascii') === 'vhdxfile') {
    containerSig = { type: 'VHDX', offset: 0, label: null, details: 'Hyper-V VHDX disk imajı' }
  } else if (buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === 'KDMV') {
    containerSig = { type: 'VMDK', offset: 0, label: null, details: 'VMware VMDK disk imajı' }
  } else if (buf.length >= 8 && buf.subarray(0, 8).toString('binary') === 'MSWIM\0\0\0') {
    containerSig = { type: 'WIM', offset: 0, label: null, details: 'Windows Imaging (WIM) imajı' }
  } else if (
    buf.length >= 4 &&
    (buf.subarray(0, 4).toString('ascii') === 'hsqs' ||
      buf.subarray(0, 4).toString('ascii') === 'sqsh')
  ) {
    containerSig = {
      type: 'SquashFS',
      offset: 0,
      label: null,
      details: 'SquashFS salt-okunur dosya sistemi'
    }
  } else if (buf.length >= 4 && buf.subarray(0, 4).toString('ascii') === 'MSCF') {
    containerSig = { type: 'CAB', offset: 0, label: null, details: 'Microsoft Cabinet arşivi' }
  } else if (buf.length >= 8 && buf.subarray(0, 8).toString('ascii') === '!<arch>\n') {
    containerSig = { type: 'DEB (ar)', offset: 0, label: null, details: 'Debian paket konteyneri' }
  } else if (
    buf.length >= 4 &&
    buf[0] === 0xed &&
    buf[1] === 0xab &&
    buf[2] === 0xee &&
    buf[3] === 0xdb
  ) {
    containerSig = { type: 'RPM', offset: 0, label: null, details: 'RPM paket başlığı' }
  }

  let filesystemSignature = containerSig ?? detectFilesystemAtOffset(buf, 0)
  if (!filesystemSignature && partitionTable) {
    for (const entry of partitionTable.entries) {
      const partOffset = entry.startLba * SECTOR_SIZE
      if (partOffset > 0 && partOffset < buf.length) {
        const fs = detectFilesystemAtOffset(buf, partOffset)
        if (fs) {
          filesystemSignature = fs
          break
        }
      }
    }
  }

  const format =
    filesystemSignature?.type ??
    partitionTable?.type ??
    (extension ? extension.toUpperCase() : 'Disk İmajı')

  return {
    format,
    partitionTable,
    filesystemSignature
  }
}

export async function openDiskImageFile(
  filePath: string,
  sevenZipBinaryPath: string
): Promise<DiskImageDocument> {
  const extension = extname(filePath).slice(1).toLowerCase()
  if (!DISK_IMAGE_EXTENSIONS.has(extension)) {
    throw new TypeError(`Desteklenmeyen disk imajı uzantısı: ${extension}`)
  }

  let fallbackReason: string | null
  try {
    const listing = await listSevenZipEntries(filePath, MAX_ARCHIVE_ENTRIES, sevenZipBinaryPath)
    if (listing.entries.length > 0) {
      return {
        kind: 'disk-image',
        mode: 'listing',
        format: extension.toUpperCase(),
        listing,
        partitionTable: null,
        filesystemSignature: null,
        fallbackReason: null
      }
    }
    fallbackReason = '7-Zip bu imaj içinde listelenebilir dosya girdisi bulamadı.'
  } catch (error) {
    fallbackReason =
      error instanceof Error
        ? `7-Zip içeriği listeleyemedi: ${error.message}`
        : '7-Zip içeriği listeleyemedi.'
  }

  const file = await open(filePath, 'r')
  let buffer: Buffer
  try {
    const { size } = await file.stat()
    const readSize = Math.min(size, HEADER_INSPECT_BYTES)
    buffer = Buffer.allocUnsafe(readSize)
    const { bytesRead } = await file.read(buffer, 0, readSize, 0)
    buffer = buffer.subarray(0, bytesRead)
  } finally {
    await file.close()
  }

  const headerInfo = inspectDiskImageHeader(buffer, extension)
  return {
    kind: 'disk-image',
    mode: 'header',
    format: headerInfo.format,
    listing: null,
    partitionTable: headerInfo.partitionTable,
    filesystemSignature: headerInfo.filesystemSignature,
    fallbackReason
  }
}
