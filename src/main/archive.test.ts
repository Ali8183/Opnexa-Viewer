import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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
})
