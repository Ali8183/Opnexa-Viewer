import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { path7za } from '7zip-bin'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { inspectDiskImageHeader, openDiskImageFile } from './diskImage'

function createMbrWithNtfs(): Buffer {
  const buf = Buffer.alloc(2048, 0)
  // Partition 1: bootable NTFS at LBA 1 (offset 512), 100 sectors
  const p1 = 446
  buf[p1] = 0x80
  buf[p1 + 4] = 0x07
  buf.writeUInt32LE(1, p1 + 8)
  buf.writeUInt32LE(100, p1 + 12)
  buf[510] = 0x55
  buf[511] = 0xaa

  // NTFS boot sector at LBA 1 (offset 512)
  buf.write('NTFS    ', 512 + 3, 'ascii')
  buf.writeUInt16LE(512, 512 + 11)
  buf[512 + 13] = 8
  return buf
}

function createGptWithExt4(): Buffer {
  const buf = Buffer.alloc(4096, 0)
  // Protective MBR at 0
  buf[446 + 4] = 0xee
  buf[510] = 0x55
  buf[511] = 0xaa

  // GPT Header at offset 512
  buf.write('EFI PART', 512, 'ascii')
  buf.writeBigUInt64LE(2n, 512 + 72) // Partition entries at LBA 2 (offset 1024)
  buf.writeUInt32LE(1, 512 + 80) // 1 entry
  buf.writeUInt32LE(128, 512 + 84)

  // GPT Partition Entry 1 at offset 1024 (LBA 2): start LBA 4 (offset 2048), last LBA 7
  buf[1024] = 0xaf
  buf.writeBigUInt64LE(4n, 1024 + 32)
  buf.writeBigUInt64LE(7n, 1024 + 40)
  buf.write('LinuxRoot', 1024 + 56, 'utf16le')

  // ext4 superblock at partition offset 2048 + 1024 = 3072 (magic at +56 -> 3128)
  buf.writeUInt16LE(0xef53, 2048 + 1080)
  buf.writeUInt32LE(0x40, 2048 + 1024 + 96) // EXT4 extent feature
  buf.write('DATA_EXT4', 2048 + 1024 + 120, 'ascii')
  return buf
}

function createIso9660Header(label = 'TEST_VOLUME'): Buffer {
  const buf = Buffer.alloc(0x9000, 0)
  buf[0x8000] = 1 // Primary Volume Descriptor
  buf.write('CD001', 0x8001, 'ascii')
  buf[0x8006] = 1
  buf.write(label.padEnd(32, ' '), 0x8028, 'ascii')
  return buf
}

describe('disk image inspection', () => {
  let directory: string

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'disk-img-test-'))
  })

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true })
  })

  it('detects MBR partition table and NTFS boot signature', () => {
    const info = inspectDiskImageHeader(createMbrWithNtfs(), 'img')
    expect(info.partitionTable?.type).toBe('MBR')
    expect(info.partitionTable?.entries[0]).toMatchObject({
      bootable: true,
      type: 'NTFS / exFAT / HPFS',
      startLba: 1,
      sectorCount: 100
    })
    expect(info.filesystemSignature?.type).toBe('NTFS')
  })

  it('detects GPT partition table and ext4 superblock', () => {
    const info = inspectDiskImageHeader(createGptWithExt4(), 'img')
    expect(info.partitionTable?.type).toBe('GPT')
    expect(info.partitionTable?.entries[0]?.name).toBe('LinuxRoot')
    expect(info.filesystemSignature?.type).toBe('ext4')
    expect(info.filesystemSignature?.label).toBe('DATA_EXT4')
  })

  it('detects ISO9660 primary volume descriptor and FAT32 signatures', () => {
    const isoInfo = inspectDiskImageHeader(createIso9660Header('E2E_DISC'), 'iso')
    expect(isoInfo.filesystemSignature?.type).toBe('ISO9660')
    expect(isoInfo.filesystemSignature?.label).toBe('E2E_DISC')

    const fatBuf = Buffer.alloc(512, 0)
    fatBuf.write('FAT32   ', 82, 'ascii')
    fatBuf.write('EFI_DISK   ', 71, 'ascii')
    const fatInfo = inspectDiskImageHeader(fatBuf, 'img')
    expect(fatInfo.filesystemSignature?.type).toBe('FAT32')
    expect(fatInfo.filesystemSignature?.label).toBe('EFI_DISK')
  })

  it('falls back cleanly to header inspection when 7-Zip cannot list a raw image', async () => {
    const imgPath = join(directory, 'raw-disk.img')
    await writeFile(imgPath, createMbrWithNtfs())

    const doc = await openDiskImageFile(imgPath, path7za)
    expect(doc.kind).toBe('disk-image')
    expect(doc.mode).toBe('header')
    expect(doc.partitionTable?.type).toBe('MBR')
    expect(doc.filesystemSignature?.type).toBe('NTFS')
    expect(doc.fallbackReason).toBeTruthy()
  })
})
