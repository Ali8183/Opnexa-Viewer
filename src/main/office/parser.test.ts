import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { strToU8, zipSync } from 'fflate'
import * as XLSX from 'xlsx'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  extractRtfText,
  inspectOfficeArchive,
  MAX_SPREADSHEET_ROWS,
  parseOfficeDocument,
  parseRtfDocument
} from './parser'

describe('Office parser', () => {
  let directory: string

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'office-parser-test-'))
  })

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true })
  })

  async function writeZip(
    name: string,
    entries: Record<string, string | Uint8Array>
  ): Promise<string> {
    const bytes = Object.fromEntries(
      Object.entries(entries).map(([path, value]) => [
        path,
        typeof value === 'string' ? strToU8(value) : value
      ])
    )
    const path = join(directory, name)
    await writeFile(path, zipSync(bytes, { level: 0 }))
    return path
  }

  it('converts DOCX text into HTML after validating its archive', async () => {
    const path = await writeZip('sample.docx', {
      '[Content_Types].xml':
        '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>',
      'word/document.xml':
        '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Office Türkçe metni</w:t></w:r></w:p></w:body></w:document>'
    })

    await expect(parseOfficeDocument(path)).resolves.toMatchObject({
      kind: 'docx',
      html: expect.stringContaining('Office Türkçe metni')
    })
  })

  it('returns spreadsheet values, not formulas, and enforces the row limit', async () => {
    const path = join(directory, 'values.xlsx')
    const worksheet = XLSX.utils.aoa_to_sheet([
      ['Ad', 'Değer'],
      ['Formül sonucu', 2]
    ])
    worksheet.B2 = { t: 'n', v: 2, f: '1+1' }
    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Veriler')
    await writeFile(path, XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }))

    await expect(parseOfficeDocument(path)).resolves.toMatchObject({
      kind: 'workbook',
      sheets: [
        {
          name: 'Veriler',
          rows: [
            ['Ad', 'Değer'],
            ['Formül sonucu', 2]
          ]
        }
      ]
    })

    const rows = Array.from({ length: MAX_SPREADSHEET_ROWS + 2 }, (_, index) => [index])
    const largeSheetPath = join(directory, 'many-rows.xlsx')
    const largeWorkbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(largeWorkbook, XLSX.utils.aoa_to_sheet(rows), 'Satırlar')
    await writeFile(largeSheetPath, XLSX.write(largeWorkbook, { type: 'buffer', bookType: 'xlsx' }))
    const parsed = await parseOfficeDocument(largeSheetPath)
    expect(parsed?.kind).toBe('workbook')
    if (parsed?.kind !== 'workbook') throw new Error('Workbook önizlemesi oluşturulmadı.')
    expect(parsed.sheets[0].rows).toHaveLength(MAX_SPREADSHEET_ROWS)
    expect(parsed.truncated).toBe(true)
  })

  it('extracts slide text and speaker notes from PPTX', async () => {
    const path = await writeZip('sample.pptx', {
      'ppt/slides/slide1.xml':
        '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:t>İlk slayt</a:t><a:t>Görünür içerik</a:t></p:sld>',
      'ppt/notesSlides/notesSlide1.xml':
        '<p:notes xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:t>Konuşmacı notu</a:t></p:notes>'
    })

    await expect(parseOfficeDocument(path)).resolves.toEqual({
      kind: 'pptx',
      slides: [{ number: 1, text: ['İlk slayt', 'Görünür içerik'], notes: ['Konuşmacı notu'] }],
      truncated: false
    })
  })

  it('rejects DTD/entity declarations before Office XML parsing', async () => {
    const path = await writeZip('xxe.docx', {
      'word/document.xml':
        '<!DOCTYPE root [<!ENTITY xxe SYSTEM "file:///C:/Windows/win.ini">]><root>&xxe;</root>'
    })

    await expect(inspectOfficeArchive(path)).rejects.toThrow(/DTD\/harici entity/)
  })

  it('rejects Office ZIP bombs by expanded-size limit and excessive entries', async () => {
    const bombPath = await writeZip('bomb.docx', {
      'word/data.bin': 'A'.repeat(2_000)
    })
    await expect(
      inspectOfficeArchive(bombPath, { maxEntries: 10, maxExpandedBytes: 1_000 })
    ).rejects.toThrow(/açılmış veri sınırını/)

    const manyEntries = Object.fromEntries(
      Array.from({ length: 11 }, (_, index) => [`word/${index}.bin`, 'x'])
    )
    const countPath = await writeZip('many.docx', manyEntries)
    await expect(
      inspectOfficeArchive(countPath, { maxEntries: 10, maxExpandedBytes: 1_000 })
    ).rejects.toThrow(/10 girdi sınırını/)
  })

  it('extracts lightweight text with Unicode escapes from RTF and rejects invalid RTF headers', async () => {
    const rtf =
      '{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}\\uc1 Merhaba T\\u252?rk\\u231?e d\\u252?nya\\par \\u304?kinci sat\\u305?r}'
    const extracted = extractRtfText(rtf)
    expect(extracted).toContain('Merhaba Türkçe dünya')
    expect(extracted).toContain('İkinci satır')
    expect(extracted).not.toContain('Arial')

    const validPath = join(directory, 'sample.rtf')
    await writeFile(validPath, rtf, 'utf-8')
    await expect(parseRtfDocument(validPath)).resolves.toMatchObject({
      kind: 'docx',
      html: expect.stringContaining('Merhaba Türkçe dünya')
    })

    const badPath = join(directory, 'broken.rtf')
    await writeFile(badPath, 'NOT AN RTF FILE', 'utf-8')
    await expect(parseRtfDocument(badPath)).rejects.toThrow(/RTF belge başlığı/)
  })
})
