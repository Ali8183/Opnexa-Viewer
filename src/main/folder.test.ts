import { chmod, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readFolderChildren, resolvePathInsideRoot } from './folder'

describe('folder explorer main reader', () => {
  let root: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'folder-test-'))
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('lists directories first, sorts alphabetically, and enforces entry limits for large folders', async () => {
    await mkdir(join(root, 'b-folder'))
    await mkdir(join(root, 'a-folder'))
    await writeFile(join(root, 'note.txt'), 'hello')
    await writeFile(join(root, 'image.png'), Buffer.alloc(128))

    const listing = await readFolderChildren(root, root)
    expect(listing.truncated).toBe(false)
    expect(listing.entries.map((entry) => entry.name)).toEqual([
      'a-folder',
      'b-folder',
      'image.png',
      'note.txt'
    ])
    expect(listing.entries[2].size).toBe(128)
    expect(listing.entries[2].extension).toBe('png')

    const capped = await readFolderChildren(root, root, 2)
    expect(capped.truncated).toBe(true)
    expect(capped.entries).toHaveLength(2)
  })

  it('handles thousands of files without hanging and truncates cleanly at max limit', async () => {
    const bulkDir = join(root, 'bulk')
    await mkdir(bulkDir)
    await Promise.all(
      Array.from({ length: 1200 }, (_, index) =>
        writeFile(join(bulkDir, `item-${String(index).padStart(4, '0')}.txt`), 'x')
      )
    )
    const listing = await readFolderChildren(root, bulkDir, 500)
    expect(listing.entries).toHaveLength(500)
    expect(listing.truncated).toBe(true)
  })

  it('detects symlink/junction loops safely without infinite recursion', async () => {
    const nested = join(root, 'nested')
    await mkdir(nested)
    const loopLink = join(nested, 'loop-back')
    await symlink(root, loopLink, process.platform === 'win32' ? 'junction' : 'dir')

    const listing = await readFolderChildren(root, nested)
    const loopEntry = listing.entries.find((entry) => entry.name === 'loop-back')
    expect(loopEntry).toBeDefined()
    expect(loopEntry?.isSymlink).toBe(true)
    expect(loopEntry?.isSymlinkLoop).toBe(true)
  })

  it('blocks resolving paths outside the authorized root directory', async () => {
    const outside = join(tmpdir(), `outside-${Date.now()}.txt`)
    await writeFile(outside, 'secret')
    try {
      await expect(resolvePathInsideRoot(root, outside)).rejects.toThrow(/dışında/)
    } finally {
      await rm(outside, { force: true })
    }
  })

  it('returns an access error gracefully when folder cannot be read', async () => {
    const protectedDir = join(root, 'missing-or-denied')
    await expect(readFolderChildren(root, protectedDir)).rejects.toThrow()
    // Var olan klasörde dosya adı yerine dosya yolu verilirse hata yakalanır
    const filePath = join(root, 'plain.txt')
    await writeFile(filePath, 'hi')
    const fileAsDir = await readFolderChildren(root, filePath)
    expect(fileAsDir.entries).toEqual([])
    expect(fileAsDir.error).toBeTruthy()
    await chmod(filePath, 0o666).catch(() => undefined)
  })
})
