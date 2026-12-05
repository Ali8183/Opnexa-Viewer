import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { detectFile, detectFormat, getFileErrorMessage } from './detect'
import { formatHexRows } from '../shared/hex'

const fixtures = {
  png: Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01
  ]),
  pdf: new TextEncoder().encode('%PDF-1.7\n'),
  zip: Uint8Array.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]),
  gif: new TextEncoder().encode('GIF89a'),
  mp3: Uint8Array.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]),
  elf: Uint8Array.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00]),
  exe: createExeFixture(),
  plainText: new TextEncoder().encode('Plain text fixture, without an extension.'),
  turkishText: new TextEncoder().encode('Türkçe karakterler: ğüşöçı İĞÜŞÖÇ'),
  randomBinary: Uint8Array.from([0xff, 0x00, 0xfe, 0x80, 0x91, 0x00, 0x7f, 0xfc])
}

function createExeFixture(): Uint8Array {
  const bytes = new Uint8Array(68)
  bytes[0] = 0x4d
  bytes[1] = 0x5a
  new DataView(bytes.buffer).setUint32(0x3c, 64, true)
  bytes.set([0x50, 0x45, 0x00, 0x00], 64)
  return bytes
}

describe('format detection', () => {
  let directory: string

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'file-detect-'))
  })

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true })
  })

  async function writeFixture(name: string, bytes: Uint8Array): Promise<string> {
    const path = join(directory, name)
    await writeFile(path, bytes)
    return path
  }

  it.each([
    ['image.png', fixtures.png, 'png', 'image/png'],
    ['document.pdf', fixtures.pdf, 'pdf', 'application/pdf'],
    ['archive.zip', fixtures.zip, 'zip', 'application/zip'],
    ['animation.gif', fixtures.gif, 'gif', 'image/gif'],
    ['audio.mp3', fixtures.mp3, 'mp3', 'audio/mpeg'],
    ['program.elf', fixtures.elf, 'elf', 'application/x-elf'],
    ['program.exe', fixtures.exe, 'exe', 'application/x-msdownload']
  ])('recognizes magic bytes in %s', async (name, bytes, format, mimeType) => {
    const file = await detectFile(await writeFixture(name, bytes))
    expect(file.detectedFormat).toBe(format)
    expect(file.mimeType).toBe(mimeType)
  })

  it('uses the extension when magic bytes are not recognized', async () => {
    const result = await detectFormat(fixtures.randomBinary, 'txt')
    expect(result).toEqual({
      detectedFormat: 'txt',
      mimeType: 'text/plain',
      detectionSource: 'extension'
    })
  })

  it('classifies extensionless plain text by content', async () => {
    const file = await detectFile(await writeFixture('plain-text-file', fixtures.plainText))
    expect(file.extension).toBe('')
    expect(file.detectedFormat).toBe('text')
    expect(file.mimeType).toBe('text/plain')
  })

  it('recognizes valid UTF-8 Turkish text as text', async () => {
    const result = await detectFormat(fixtures.turkishText, '')
    expect(result).toEqual({
      detectedFormat: 'text',
      mimeType: 'text/plain',
      detectionSource: 'content'
    })
  })

  it('returns unknown for random binary and empty extensionless files', async () => {
    const binary = await detectFile(await writeFixture('random-data', fixtures.randomBinary))
    const empty = await detectFile(await writeFixture('empty-file', new Uint8Array()))
    expect(binary.detectedFormat).toBe('unknown')
    expect(binary.mimeType).toBe('unknown')
    expect(empty.detectedFormat).toBe('unknown')
    expect(empty.mimeType).toBe('unknown')
  })

  it('prefers PNG magic bytes over an incorrect txt extension', async () => {
    const file = await detectFile(await writeFixture('image.txt', fixtures.png))
    expect(file.extension).toBe('txt')
    expect(file.detectedFormat).toBe('png')
    expect(file.mimeType).toBe('image/png')
  })

  it('uses the TGA extension when its header collides with the weak CUR signature', async () => {
    const tga = new Uint8Array(18)
    tga[2] = 2
    tga[12] = 128
    tga[14] = 96
    tga[16] = 24
    const file = await detectFile(await writeFixture('sample.tga', tga))

    expect(file.detectedFormat).toBe('tga')
    expect(file.mimeType).toBe('image/x-tga')
    expect(file.detectionSource).toBe('extension')
  })

  it('preserves Turkish characters in the file name', async () => {
    const file = await detectFile(await writeFixture('çalışma notu.txt', fixtures.turkishText))
    expect(file.name).toBe('çalışma notu.txt')
    expect(file.detectedFormat).toBe('txt')
  })

  it('limits magic-byte detection to the first 4100 bytes', async () => {
    const content = new Uint8Array(5000)
    content.set(fixtures.png, 4101)
    const result = await detectFormat(content, 'unknown-extension')
    expect(result).toEqual({
      detectedFormat: 'unknown',
      mimeType: 'unknown',
      detectionSource: 'unknown'
    })
  })

  it('reports a readable error when a file does not exist', async () => {
    await expect(detectFile(join(directory, 'missing-file'))).rejects.toThrow(
      'Dosya bulunamadı veya artık erişilemiyor.'
    )
  })

  it('reports a readable error when reading is denied', () => {
    const error = Object.assign(new Error('permission denied'), { code: 'EACCES' })
    expect(getFileErrorMessage(error)).toBe('Dosyayı okumak için izniniz yok.')
  })
})

describe('hex row formatting', () => {
  it('returns no rows for an empty file', () => {
    expect(formatHexRows(new Uint8Array())).toEqual([])
  })

  it('formats a partial final row with hex and printable ASCII', () => {
    const rows = formatHexRows(Uint8Array.from([0x41, 0x42, 0x00]))
    expect(rows).toHaveLength(1)
    expect(rows[0]).toContain('00000000 | 41 42 00')
    expect(rows[0].endsWith('| AB.')).toBe(true)
  })

  it('formats bytes after the first 16 in a second row', () => {
    const rows = formatHexRows(Uint8Array.from({ length: 17 }, (_, index) => index))
    expect(rows).toHaveLength(2)
    expect(rows[1]).toContain('00000010 | 10')
  })

  it('truncates files larger than 64 KB', () => {
    const rows = formatHexRows(new Uint8Array(64 * 1024 + 16))
    expect(rows).toHaveLength(4096)
    expect(rows[rows.length - 1]).toContain('0000fff0')
    expect(rows.some((row) => row.includes('00010000'))).toBe(false)
  })
})
