import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zipSync, strToU8 } from 'fflate'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { listArchiveEntries, listZipEntries, MAX_ARCHIVE_ENTRIES } from './archive'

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
    const entries: Record<string, Uint8Array> = {}
    for (let index = 0; index <= MAX_ARCHIVE_ENTRIES; index += 1) {
      entries[`file-${index}.txt`] = new Uint8Array()
    }
    const path = join(directory, 'large.zip')
    await writeFile(path, zipSync(entries, { level: 0 }))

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
