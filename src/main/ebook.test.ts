import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openEbookFile, detectMobiDrm } from './ebook'
import { ConversionCache } from './convert/cache'

describe('ebook parser', () => {
  let directory: string
  let cache: ConversionCache

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'ebook-reader-'))
    cache = new ConversionCache(join(directory, 'cache'))
  })

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true })
  })

  it('parses a generated minimal EPUB and returns a table of contents and chapter', async () => {
    const path = join(directory, 'minimal.epub')
    const epub = zipSync(
      {
        mimetype: strToU8('application/epub+zip'),
        'META-INF/container.xml': strToU8(
          '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
        ),
        'OEBPS/content.opf': strToU8(
          '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">test-id</dc:identifier><dc:title>Minimal Test Book</dc:title><dc:language>en</dc:language></metadata><manifest><item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="chapter"/></spine></package>'
        ),
        'OEBPS/chapter.xhtml': strToU8(
          '<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><body><h1>First chapter</h1><p>Offline EPUB fixture</p></body></html>'
        )
      },
      { level: 0 }
    )
    await writeFile(path, epub)

    const result = await openEbookFile(path, cache)
    expect(result.kind).toBe('ebook')
    if (result.kind !== 'ebook') throw new Error('Expected an ebook document.')
    expect(result.title).toBe('Minimal Test Book')
    expect(result.chapters).toHaveLength(1)
    expect(result.chapters[0].html).toContain('Offline EPUB fixture')
  })

  it('detects DRM-encrypted MOBI/AZW3/KF8 files and fails with a clear message', async () => {
    const drmPath = join(directory, 'protected.azw3')
    const buf = Buffer.alloc(160)
    buf.write('BOOKMOBI', 60, 'ascii')
    buf.writeUInt16BE(1, 76) // numRecords = 1
    buf.writeUInt32BE(96, 78) // record 0 offset = 96
    buf.writeUInt16BE(2, 96 + 12) // encryptionType = 2 (Mobipocket DRM)
    buf.write('MOBI', 96 + 16, 'ascii')
    await writeFile(drmPath, buf)

    expect(await detectMobiDrm(drmPath)).toBe(true)
    await expect(openEbookFile(drmPath, cache)).rejects.toThrow(/DRM/i)
  })
})
