import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  analyzeFileEntropy,
  calculateShannonEntropy,
  computeFileHashes,
  extractFileStrings,
  getFileAnalysisInfo,
  readFileChunk,
  searchFileBytes
} from './analysis'

describe('file analysis helpers', () => {
  let directory: string

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'analysis-test-'))
  })

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true })
  })

  it('extracts ASCII and UTF-16LE strings with accurate offsets and minimum length', async () => {
    const utf16 = Buffer.from('SecretUTF16', 'utf16le')
    const data = Buffer.concat([
      Buffer.from([0x00, 0x01, 0x02]),
      Buffer.from('abcd'), // 4 chars: varsayılan minLength=5 ile elenir
      Buffer.from([0x00]),
      Buffer.from('HelloWorld'), // offset 8
      Buffer.from([0x00, 0xff]),
      utf16 // offset 20
    ])
    const filePath = join(directory, 'strings.bin')
    await writeFile(filePath, data)

    const res = await extractFileStrings(filePath, { minLength: 5 })
    expect(res.truncated).toBe(false)
    expect(res.strings).toContainEqual({ offset: 8, encoding: 'ASCII', value: 'HelloWorld' })
    expect(res.strings).toContainEqual({ offset: 20, encoding: 'UTF-16LE', value: 'SecretUTF16' })
    expect(res.strings.some((s) => s.value === 'abcd')).toBe(false)
  })

  it('computes Shannon entropy (~0 for constant bytes, ~8 for uniform bytes)', async () => {
    const constant = new Uint8Array(512).fill(0xaa)
    expect(calculateShannonEntropy(constant)).toBe(0)

    const uniform = new Uint8Array(512)
    for (let i = 0; i < uniform.length; i += 1) uniform[i] = i % 256
    expect(calculateShannonEntropy(uniform)).toBeCloseTo(8, 3)

    const filePath = join(directory, 'entropy.bin')
    await writeFile(filePath, Buffer.concat([constant, uniform]))
    const result = await analyzeFileEntropy(filePath)
    expect(result.blocks.length).toBeGreaterThanOrEqual(2)
    expect(result.blocks[0]?.entropy).toBe(0)
    expect(result.blocks[0]?.highEntropy).toBe(false)
    expect(result.highEntropyBlockCount).toBeGreaterThanOrEqual(1)
  })

  it('computes MD5, SHA-1, and SHA-256 matching NIST test vectors', async () => {
    const emptyPath = join(directory, 'empty.bin')
    await writeFile(emptyPath, Buffer.alloc(0))
    expect(await computeFileHashes(emptyPath)).toEqual({
      md5: 'd41d8cd98f00b204e9800998ecf8427e',
      sha1: 'da39a3ee5e6b4b0d3255bfef95601890afd80709',
      sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    })

    const abcPath = join(directory, 'abc.bin')
    await writeFile(abcPath, Buffer.from('abc', 'ascii'))
    const progressValues: number[] = []
    const abcHashes = await computeFileHashes(abcPath, (p) => progressValues.push(p))
    expect(abcHashes).toEqual({
      md5: '900150983cd24fb0d6963f7d28e17f72',
      sha1: 'a9993e364706816aba3e25717850c26c9cd0d89d',
      sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    })
    expect(progressValues.at(-1)).toBe(100)
  })

  it('reads file chunks at arbitrary offsets and finds hex/text patterns', async () => {
    const payload = Buffer.alloc(2000, 0x11)
    payload.write('MARKER_HERE', 1500, 'ascii')
    const filePath = join(directory, 'chunked.bin')
    await writeFile(filePath, payload)

    const chunk = await readFileChunk(filePath, 1500, 32)
    expect(chunk.offset).toBe(1500)
    expect(chunk.totalSize).toBe(2000)
    expect(Buffer.from(chunk.bytes.subarray(0, 11)).toString('ascii')).toBe('MARKER_HERE')

    expect(await searchFileBytes(filePath, 'MARKER_HERE', 'text', 0)).toEqual({
      found: true,
      offset: 1500
    })
    expect(await searchFileBytes(filePath, '4d 41 52 4b', 'hex', 0)).toEqual({
      found: true,
      offset: 1500
    })

    const info = await getFileAnalysisInfo(filePath)
    expect(info.size).toBe(2000)
    expect(info.magicBytesHex.startsWith('11 11 11')).toBe(true)
  })

  it('splits overlong ASCII/UTF-16LE strings across scratch buffers and caps total extracted bytes at 16 MiB', async () => {
    // 4096 baytlık tekil dize tampon sınırının ASCII ve UTF-16LE için taşmadan bölündüğünü doğrula
    const longAscii = Buffer.from('A'.repeat(5000), 'ascii')
    const longUtf16 = Buffer.from('B'.repeat(4200), 'utf16le')
    const longPath = join(directory, 'long-strings.bin')
    await writeFile(longPath, Buffer.concat([longAscii, Buffer.from([0x00, 0xff]), longUtf16]))

    const longRes = await extractFileStrings(longPath, { minLength: 5 })
    expect(longRes.truncated).toBe(false)
    expect(longRes.strings).toContainEqual({
      offset: 0,
      encoding: 'ASCII',
      value: 'A'.repeat(4096)
    })
    expect(longRes.strings).toContainEqual({
      offset: 4096,
      encoding: 'ASCII',
      value: 'A'.repeat(904)
    })
    expect(longRes.strings).toContainEqual({
      offset: 5002,
      encoding: 'UTF-16LE',
      value: 'B'.repeat(4096)
    })
    expect(longRes.strings).toContainEqual({
      offset: 5002 + 4096 * 2,
      encoding: 'UTF-16LE',
      value: 'B'.repeat(104)
    })

    // Sonuç adedi 50.000 sınırının altında kalsa bile 16 MiB toplam bayt tavanının kesme yaptığını doğrula
    const chunk = Buffer.concat([Buffer.alloc(4096, 0x43), Buffer.from([0x00])])
    const chunkCount = 4150
    const cappedBuf = Buffer.allocUnsafe(chunk.length * chunkCount)
    for (let i = 0; i < chunkCount; i += 1) {
      chunk.copy(cappedBuf, i * chunk.length)
    }
    const cappedPath = join(directory, 'capped-strings.bin')
    await writeFile(cappedPath, cappedBuf)

    const cappedRes = await extractFileStrings(cappedPath, { minLength: 5 })
    expect(cappedRes.truncated).toBe(true)
    expect(cappedRes.strings.length).toBeLessThan(50_000)
    const totalChars = cappedRes.strings.reduce((sum, item) => sum + item.value.length, 0)
    expect(totalChars).toBeLessThanOrEqual(16 * 1024 * 1024)
    expect(totalChars).toBeGreaterThan(15 * 1024 * 1024)
  })
})
