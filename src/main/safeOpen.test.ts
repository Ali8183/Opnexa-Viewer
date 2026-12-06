import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { assertSafeForDefaultOpen, isExecutableBlockedForDefaultOpen } from './safeOpen'

describe('shell.openPath executable blocklist', () => {
  let root: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'safe-open-test-'))
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it.each([
    'exe',
    'bat',
    'ps1',
    'msi',
    'scr',
    'lnk',
    'cmd',
    'vbs',
    'dll',
    'app',
    'command',
    'pkg',
    'dmg',
    'sh',
    'desktop',
    'AppImage',
    'run',
    'jar'
  ])('blocks .%s extension from default open', async (ext) => {
    const target = join(root, `sample.${ext}`)
    await writeFile(target, 'dummy')
    expect(isExecutableBlockedForDefaultOpen(target)).toBe(true)
    await expect(assertSafeForDefaultOpen(target)).rejects.toThrow(/çalıştırılabilir/i)
  })

  it('blocks files disguised with non-executable extensions when PE/ELF magic bytes are present', async () => {
    const disguisedPe = join(root, 'fake.txt')
    await writeFile(disguisedPe, Buffer.from([0x4d, 0x5a, 0x90, 0x00]))
    await expect(assertSafeForDefaultOpen(disguisedPe)).rejects.toThrow(/çalıştırılabilir/)

    const disguisedElf = join(root, 'fake.log')
    await writeFile(disguisedElf, Buffer.from([0x7f, 0x45, 0x4c, 0x46]))
    await expect(assertSafeForDefaultOpen(disguisedElf)).rejects.toThrow(/çalıştırılabilir/)
  })

  it('allows benign documents and images', async () => {
    const safeFile = join(root, 'notes.txt')
    await writeFile(safeFile, 'Merhaba dünya')
    await expect(assertSafeForDefaultOpen(safeFile)).resolves.toBeUndefined()
  })
})
