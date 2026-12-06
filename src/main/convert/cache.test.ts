import { mkdir, mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { ConversionCache, createCacheKey } from './cache'

let tempDirectory: string

afterEach(async () => {
  if (tempDirectory) await rm(tempDirectory, { recursive: true, force: true })
})

describe('conversion cache', () => {
  it('keys cache entries by path, modification time, size, and output format', () => {
    const identity = { path: 'C:\\Users\\example\\video.mkv', mtimeMs: 100, size: 20 }
    const key = createCacheKey(identity, 'mp4')
    expect(key).toMatch(/^[a-f0-9]{64}$/)
    expect(createCacheKey(identity, 'mp4')).toBe(key)
    expect(createCacheKey({ ...identity, size: 21 }, 'mp4')).not.toBe(key)
    expect(createCacheKey({ ...identity, mtimeMs: 101 }, 'mp4')).not.toBe(key)
    expect(createCacheKey({ ...identity, path: 'C:\\Users\\example\\other.mkv' }, 'mp4')).not.toBe(
      key
    )
    expect(createCacheKey(identity, 'webm')).not.toBe(key)
  })

  it('stores, reads, and removes cache entries', async () => {
    tempDirectory = await mkdtemp(join(tmpdir(), 'conversion-cache-'))
    const cache = new ConversionCache(join(tempDirectory, 'app-cache'))
    const key = createCacheKey(
      { path: join(tempDirectory, 'source.avi'), mtimeMs: 1, size: 2 },
      'mp4'
    )
    const tempPath = await cache.createTempPath('mp4')
    await writeFile(tempPath, 'converted')

    const outputPath = await cache.commit(tempPath, key, 'mp4')
    expect(await cache.find(key, 'mp4')).toBe(outputPath)
    expect(await readFile(outputPath, 'utf8')).toBe('converted')
    await cache.clear()
    expect(await cache.find(key, 'mp4')).toBeNull()
  })

  it('evicts the least recently accessed files over its configured limit', async () => {
    tempDirectory = await mkdtemp(join(tmpdir(), 'conversion-cache-'))
    const cache = new ConversionCache(join(tempDirectory, 'app-cache'), 8)
    const older = join(cache.directory, `${'1'.repeat(64)}.mp4`)
    const newer = join(cache.directory, `${'2'.repeat(64)}.mp4`)
    await mkdir(cache.directory, { recursive: true })
    await writeFile(older, '12345')
    await writeFile(newer, '67890')
    await utimes(older, new Date(1_000), new Date(1_000))
    await utimes(newer, new Date(2_000), new Date(2_000))

    await cache.enforceLimit(newer)
    expect(await cache.find('1'.repeat(64), 'mp4')).toBeNull()
    expect(await cache.find('2'.repeat(64), 'mp4')).toBe(newer)
  })
})
