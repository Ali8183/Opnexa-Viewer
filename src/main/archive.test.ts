import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zstdCompressSync } from 'node:zlib'
import { zipSync, strToU8 } from 'fflate'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { listArchiveEntries, listZipEntries, MAX_ARCHIVE_ENTRIES } from './archive'

function createEmptyZipEntries(entryCount: number): Buffer {
  const localHeaders: Buffer[] = []
  const centralHeaders: Buffer[] = []
  let localOffset = 0

  for (let index = 0; index < entryCount; index += 1) {
    const name = Buffer.from(`file-${index}.txt`)
    const localHeader = Buffer.alloc(30 + name.length)
    localHeader.writeUInt32LE(0x04034b50, 0)
    localHeader.writeUInt16LE(20, 4)
    localHeader.writeUInt16LE(name.length, 26)
    name.copy(localHeader, 30)
    localHeaders.push(localHeader)

    const centralHeader = Buffer.alloc(46 + name.length)
    centralHeader.writeUInt32LE(0x02014b50, 0)
    centralHeader.writeUInt16LE(20, 4)
    centralHeader.writeUInt16LE(20, 6)
    centralHeader.writeUInt16LE(name.length, 28)
    centralHeader.writeUInt32LE(localOffset, 42)
    name.copy(centralHeader, 46)
    centralHeaders.push(centralHeader)
    localOffset += localHeader.length
  }

  const localData = Buffer.concat(localHeaders)
  const centralData = Buffer.concat(centralHeaders)
  const endRecord = Buffer.alloc(22)
  endRecord.writeUInt32LE(0x06054b50, 0)
  endRecord.writeUInt16LE(entryCount, 8)
  endRecord.writeUInt16LE(entryCount, 10)
  endRecord.writeUInt32LE(centralData.length, 12)
  endRecord.writeUInt32LE(localData.length, 16)
  return Buffer.concat([localData, centralData, endRecord])
}

describe('archive listing', () => {
  let directory: string

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'archive-list-'))
  })

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true })
  })

  it('lists ZIP paths and file sizes without extracting files', async () => {
    const path = join(directory, 'files.zip')
    await writeFile(path, zipSync({ 'docs/readme.txt': strToU8('archive listing') }))

    const result = await listArchiveEntries(path, 'zip')
    expect(result.truncated).toBe(false)
    expect(result.entries).toHaveLength(1)
    expect(result.entries[0]).toMatchObject({
      name: 'docs/readme.txt',
      size: 15,
      isDirectory: false
    })
  })

  it('stops ZIP listing at the 10,000-entry limit and reports truncation', async () => {
    const path = join(directory, 'large.zip')
    await writeFile(path, createEmptyZipEntries(MAX_ARCHIVE_ENTRIES + 1))

    const result = await listZipEntries(path)
    expect(result.entries).toHaveLength(MAX_ARCHIVE_ENTRIES)
    expect(result.truncated).toBe(true)
  }, 20_000)

  it('rejects invalid entry limits instead of silently exceeding the cap', async () => {
    await expect(listArchiveEntries('unused.zip', 'zip', MAX_ARCHIVE_ENTRIES + 1)).rejects.toThrow(
      'Arşiv girdisi sınırı'
    )
  })

  it('lists Zstandard (.zst) and LZ4 Frame (.lz4) archive payloads natively', async () => {
    const zstPath = join(directory, 'sample.txt.zst')
    await writeFile(zstPath, zstdCompressSync(Buffer.from('hello zstd archive')))
    const zstResult = await listArchiveEntries(zstPath, 'zst')
    expect(zstResult.entries).toHaveLength(1)
    expect(zstResult.entries[0]).toMatchObject({
      name: 'sample.txt',
      size: 18,
      isDirectory: false
    })

    const payload = Buffer.from('hello lz4 frame!')
    const blkLen = Buffer.alloc(4)
    blkLen.writeUInt32LE((0x80000000 | payload.length) >>> 0, 0)
    const lz4Buf = Buffer.concat([
      Buffer.from([0x04, 0x22, 0x4d, 0x18, 0x60, 0x40, 0x82]),
      blkLen,
      payload,
      Buffer.from([0x00, 0x00, 0x00, 0x00])
    ])
    const lz4Path = join(directory, 'sample.txt.lz4')
    await writeFile(lz4Path, lz4Buf)
    const lz4Result = await listArchiveEntries(lz4Path, 'lz4')
    expect(lz4Result.entries).toHaveLength(1)
    expect(lz4Result.entries[0]).toMatchObject({
      name: 'sample.txt',
      size: payload.length,
      isDirectory: false
    })
  })

  it('rejects empty and truncated .zst files instead of returning fake empty entries', async () => {
    const emptyPath = join(directory, 'empty.zst')
    await writeFile(emptyPath, Buffer.alloc(0))
    await expect(listArchiveEntries(emptyPath, 'zst')).rejects.toThrow(/Zstandard/)

    const truncHdrPath = join(directory, 'trunc-hdr.zst')
    await writeFile(truncHdrPath, Buffer.from([0x28, 0xb5, 0x2f, 0xfd, 0x00, 0x01]))
    await expect(listArchiveEntries(truncHdrPath, 'zst')).rejects.toThrow(/Zstandard/)

    const fullZst = zstdCompressSync(Buffer.from('hello world '.repeat(100)))
    const truncRealPath = join(directory, 'trunc-real.zst')
    await writeFile(truncRealPath, fullZst.subarray(0, fullZst.length - 2))
    await expect(listArchiveEntries(truncRealPath, 'zst')).rejects.toThrow(/Zstandard/)
  })

  it('rejects truncated .bz2 files so HexViewer fallback can engage', async () => {
    const truncBz2Path = join(directory, 'trunc.bz2')
    await writeFile(truncBz2Path, Buffer.from('BZh91AY&SY_TRUNCATED'))
    await expect(listArchiveEntries(truncBz2Path, 'bz2')).rejects.toThrow()
  })

  it('rejects >128 MiB .lz4 decompression bombs deterministically with RangeError', async () => {
    // Tekrarlı eşleşme dizileriyle 130 MiB açılan küçük bir sıkıştırılmış LZ4 bloğu oluştur
    const tokens: number[] = [0x1f, 0x41, 0x01, 0x00] // 1 literal ('A'), offset=1, base match=4+15
    let remaining = 130 * 1024 * 1024 - 1 - 19
    while (remaining >= 255) {
      tokens.push(255)
      remaining -= 255
    }
    tokens.push(remaining)
    const blockBytes = Buffer.from(tokens)
    const blkLen = Buffer.alloc(4)
    blkLen.writeUInt32LE(blockBytes.length, 0)
    const bombBuf = Buffer.concat([
      Buffer.from([0x04, 0x22, 0x4d, 0x18, 0x60, 0x40, 0x82]),
      blkLen,
      blockBytes,
      Buffer.from([0x00, 0x00, 0x00, 0x00])
    ])
    const bombPath = join(directory, 'bomb.lz4')
    await writeFile(bombPath, bombBuf)
    await expect(listArchiveEntries(bombPath, 'lz4')).rejects.toThrow(
      'LZ4 açılmış boyutu 128 MB tarama sınırını aşıyor.'
    )
  })
})
