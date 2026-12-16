import { readFile, stat } from 'node:fs/promises'
import { extname } from 'node:path'
import { XMLParser, XMLValidator } from 'fast-xml-parser'
import * as mammoth from 'mammoth'
import * as XLSX from 'xlsx'
import yauzl from 'yauzl'
import type { OfficeSlide, SpreadsheetCell, SpreadsheetSheet } from '../../shared/types'
import { decodeText } from '../textEncoding'

export const MAX_OFFICE_ARCHIVE_ENTRIES = 10_000
export const MAX_OFFICE_ARCHIVE_BYTES = 100 * 1024 * 1024
export const MAX_OFFICE_FILE_BYTES = 512 * 1024 * 1024
export const MAX_SPREADSHEET_FILE_BYTES = 100 * 1024 * 1024
export const MAX_SPREADSHEET_ROWS = 100_000
export const MAX_SPREADSHEET_CELLS = 1_000_000
const MAX_SPREADSHEET_COLUMNS = 256
const MAX_PPTX_SLIDES = 1_000
const MAX_PPTX_XML_BYTES = 2 * 1024 * 1024
const MAX_PPTX_TEXT_BYTES = 10 * 1024 * 1024
const MAX_DOCX_HTML_BYTES = 20 * 1024 * 1024
const MAX_COMPRESSION_RATIO = 1_000

export interface OfficeArchiveLimits {
  maxEntries: number
  maxExpandedBytes: number
}

export interface OfficeArchiveEntry {
  name: string
  uncompressedSize: number
  compressedSize: number
}

const xmlParser = new XMLParser({
  ignoreAttributes: true,
  processEntities: false,
  trimValues: true
})

export async function inspectOfficeArchive(
  filePath: string,
  limits: OfficeArchiveLimits = {
    maxEntries: MAX_OFFICE_ARCHIVE_ENTRIES,
    maxExpandedBytes: MAX_OFFICE_ARCHIVE_BYTES
  }
): Promise<OfficeArchiveEntry[]> {
  return new Promise((resolve, reject) => {
    yauzl.open(filePath, { lazyEntries: true, autoClose: true }, (error, zipFile) => {
      if (error || !zipFile) {
        reject(error ?? new Error('Office ZIP arşivi açılamadı.'))
        return
      }

      const entries: OfficeArchiveEntry[] = []
      let expandedBytes = 0
      let xmlBytes = 0
      let completed = false
      const fail = (cause: unknown): void => {
        if (completed) return
        completed = true
        zipFile.close()
        reject(cause)
      }

      zipFile.on('error', fail)
      zipFile.on('end', () => {
        if (completed) return
        completed = true
        resolve(entries)
      })
      zipFile.on('entry', (entry) => {
        if (entries.length >= limits.maxEntries) {
          fail(new RangeError(`Office arşivi ${limits.maxEntries} girdi sınırını aşıyor.`))
          return
        }
        if (isUnsafeEntryName(entry.fileName)) {
          fail(new Error('Office arşivinde güvenli olmayan bir dosya adı bulundu.'))
          return
        }
        if (
          !Number.isSafeInteger(entry.uncompressedSize) ||
          !Number.isSafeInteger(entry.compressedSize) ||
          entry.uncompressedSize < 0 ||
          entry.compressedSize < 0
        ) {
          fail(new Error('Office arşiv girdisinin boyutu geçersiz.'))
          return
        }
        expandedBytes += entry.uncompressedSize
        if (expandedBytes > limits.maxExpandedBytes) {
          fail(
            new RangeError(
              `Office arşivi ${limits.maxExpandedBytes} bayt açılmış veri sınırını aşıyor.`
            )
          )
          return
        }
        if (
          entry.uncompressedSize > 0 &&
          (entry.compressedSize === 0 ||
            entry.uncompressedSize / entry.compressedSize > MAX_COMPRESSION_RATIO)
        ) {
          fail(new RangeError('Office arşivinde şüpheli sıkıştırma oranı bulundu.'))
          return
        }

        const archiveEntry = {
          name: entry.fileName,
          uncompressedSize: entry.uncompressedSize,
          compressedSize: entry.compressedSize
        }
        entries.push(archiveEntry)
        if (!isXmlEntry(entry.fileName)) {
          zipFile.readEntry()
          return
        }

        zipFile.openReadStream(entry, (streamError, stream) => {
          if (streamError || !stream) {
            fail(streamError ?? new Error('Office XML girdisi açılamadı.'))
            return
          }
          let carry = ''
          stream.on('data', (chunk: Buffer) => {
            xmlBytes += chunk.length
            if (xmlBytes > limits.maxExpandedBytes) {
              stream.destroy(new RangeError('Office XML verisi izin verilen sınırı aşıyor.'))
              return
            }
            const text = carry + chunk.toString('latin1').replace(/\0/g, '')
            if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(text)) {
              stream.destroy(new Error('Office XML içinde DTD/harici entity kullanımı reddedildi.'))
              return
            }
            carry = text.slice(-32)
          })
          stream.once('error', fail)
          stream.once('end', () => {
            if (completed) return
            zipFile.readEntry()
          })
        })
      })
      zipFile.readEntry()
    })
  })
}

export async function parseOfficeDocument(
  filePath: string
): Promise<
  | { kind: 'docx'; html: string }
  | { kind: 'workbook'; sheets: SpreadsheetSheet[]; truncated: boolean }
  | { kind: 'pptx'; slides: OfficeSlide[]; truncated: boolean }
  | null
> {
  const fileInfo = await stat(filePath)
  if (!fileInfo.isFile()) throw new TypeError('Office yolu bir dosya değil.')
  if (fileInfo.size > MAX_OFFICE_FILE_BYTES) {
    throw new RangeError('Office dosyası 512 MB okuma sınırını aşıyor.')
  }

  const extension = extname(filePath).slice(1).toLowerCase()
  if (extension === 'docx' || extension === 'docm' || extension === 'dotx') {
    await inspectOfficeArchive(filePath)
    const result = await mammoth.convertToHtml({ path: filePath })
    if (Buffer.byteLength(result.value, 'utf8') > MAX_DOCX_HTML_BYTES) {
      throw new RangeError('DOCX HTML önizlemesi 20 MB sınırını aşıyor.')
    }
    return { kind: 'docx', html: result.value }
  }
  if (['xlsx', 'xls', 'xlsm', 'xlsb', 'xlt', 'ods', 'csv', 'tsv'].includes(extension)) {
    if (fileInfo.size > MAX_SPREADSHEET_FILE_BYTES) {
      throw new RangeError('Tablo dosyası 100 MB ayrıştırma sınırını aşıyor.')
    }
    if (['xlsx', 'xlsm', 'xlsb', 'ods'].includes(extension)) await inspectOfficeArchive(filePath)
    return parseWorkbook(filePath)
  }
  if (extension === 'pptx' || extension === 'pptm') return parsePresentation(filePath)
  if (extension === 'rtf') return parseRtfDocument(filePath)
  return null
}

const RTF_SKIP_DESTINATIONS = new Set([
  'fonttbl',
  'colortbl',
  'stylesheet',
  'info',
  'pict',
  'object',
  'fldinst',
  'header',
  'footer',
  'headerl',
  'headerr',
  'headerf',
  'footerl',
  'footerr',
  'footerf',
  'footnote',
  'listtable',
  'listoverridetable',
  'revtbl',
  'rsidtbl',
  'xmlopen'
])

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** RTF içeriğinden yalnızca okunabilir düz metin paragrafları çıkarır. */
export function extractRtfText(rtfSource: string): string {
  const trimmed = rtfSource.trimStart()
  if (!trimmed.startsWith('{\\rtf')) {
    throw new TypeError('Geçerli bir RTF belge başlığı bulunamadı.')
  }

  const stack: Array<{ uc: number; skip: boolean }> = [{ uc: 1, skip: false }]
  const out: string[] = []
  let skipFallbackChars = 0
  let i = 0

  while (i < rtfSource.length) {
    const ch = rtfSource[i]
    const current = stack[stack.length - 1]
    if (ch === '{') {
      stack.push({ uc: current.uc, skip: current.skip })
      skipFallbackChars = 0
      i += 1
      continue
    }
    if (ch === '}') {
      if (stack.length > 1) stack.pop()
      skipFallbackChars = 0
      i += 1
      continue
    }
    if (ch === '\r' || ch === '\n') {
      i += 1
      continue
    }
    if (ch === '\\') {
      const next = rtfSource[i + 1]
      if (!next) break
      if (next === '*' && rtfSource[i + 2] === '\\') {
        current.skip = true
        i += 2
        continue
      }
      if (next === '\\' || next === '{' || next === '}') {
        if (!current.skip) out.push(next)
        i += 2
        continue
      }
      if (next === '~') {
        if (!current.skip) out.push(' ')
        i += 2
        continue
      }
      if (next === "'") {
        const hex = rtfSource.slice(i + 2, i + 4)
        if (/^[0-9a-fA-F]{2}$/.test(hex)) {
          if (!current.skip) {
            if (skipFallbackChars > 0) skipFallbackChars -= 1
            else out.push(String.fromCharCode(Number.parseInt(hex, 16)))
          }
          i += 4
          continue
        }
      }
      const ctrlMatch = /^([a-zA-Z]+)(-?\d+)? ?/.exec(rtfSource.slice(i + 1))
      if (ctrlMatch) {
        const word = ctrlMatch[1].toLowerCase()
        const param = ctrlMatch[2] ? Number.parseInt(ctrlMatch[2], 10) : null
        i += 1 + ctrlMatch[0].length
        if (RTF_SKIP_DESTINATIONS.has(word)) {
          current.skip = true
          continue
        }
        if (word === 'uc' && param !== null) {
          current.uc = Math.max(0, param)
          continue
        }
        if (word === 'u' && param !== null) {
          if (!current.skip) {
            const code = param < 0 ? param + 65536 : param
            out.push(String.fromCodePoint(code))
            skipFallbackChars = current.uc
          }
          continue
        }
        if (!current.skip) {
          if (word === 'par' || word === 'line') out.push('\n')
          else if (word === 'tab') out.push('\t')
          else if (word === 'emdash') out.push('—')
          else if (word === 'endash') out.push('–')
        }
        continue
      }
      i += 2
      continue
    }

    if (skipFallbackChars > 0) {
      skipFallbackChars -= 1
      i += 1
      continue
    }
    if (!current.skip) out.push(ch)
    i += 1
  }

  return out.join('')
}

/** LibreOffice kurulu değilken RTF belgesinden hafif HTML önizleme oluşturur. */
export async function parseRtfDocument(filePath: string): Promise<{ kind: 'docx'; html: string }> {
  const fileInfo = await stat(filePath)
  if (fileInfo.size > 20 * 1024 * 1024) {
    throw new RangeError('RTF dosyası 20 MB hafif önizleme sınırını aşıyor.')
  }
  const source = await readFile(filePath, 'latin1')
  const plainText = extractRtfText(source)
  const paragraphs = plainText
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
  const html =
    paragraphs.length > 0
      ? paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n')
      : '<p>(Boş RTF belgesi)</p>'
  return { kind: 'docx', html }
}

async function parseWorkbook(
  filePath: string
): Promise<{ kind: 'workbook'; sheets: SpreadsheetSheet[]; truncated: boolean }> {
  const fileBytes = await readFile(filePath)
  const ext = extname(filePath).slice(1).toLowerCase()
  const workbook =
    ext === 'csv' || ext === 'tsv'
      ? XLSX.read(decodeText(fileBytes).text, {
          type: 'string',
          cellFormula: true,
          cellText: false,
          sheetRows: MAX_SPREADSHEET_ROWS + 1
        })
      : XLSX.read(fileBytes, {
          type: 'buffer',
          cellFormula: true,
          cellText: false,
          sheetRows: MAX_SPREADSHEET_ROWS + 1
        })
  let workbookTruncated = workbook.SheetNames.length > 256
  const sheets = workbook.SheetNames.slice(0, 256).map((name) => {
    const worksheet = workbook.Sheets[name]
    if (!worksheet) return { name, rows: [], truncated: false }
    const range = worksheet['!ref'] ? XLSX.utils.decode_range(worksheet['!ref']) : null
    const sourceRows = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
      header: 1,
      raw: true,
      defval: null,
      blankrows: true
    })
    const columnCount = Math.min(range ? range.e.c + 1 : 0, MAX_SPREADSHEET_COLUMNS)
    const cellLimitedRows = Math.floor(MAX_SPREADSHEET_CELLS / Math.max(1, columnCount))
    const maxRows = Math.min(MAX_SPREADSHEET_ROWS, cellLimitedRows)
    const rows = sourceRows
      .slice(0, maxRows)
      .map((row) =>
        Array.from({ length: columnCount }, (_, columnIndex) => toSpreadsheetCell(row[columnIndex]))
      )
    const truncated =
      sourceRows.length > maxRows ||
      (range !== null && (range.e.r + 1 > maxRows || range.e.c + 1 > MAX_SPREADSHEET_COLUMNS))
    workbookTruncated ||= truncated
    return { name, rows, truncated }
  })
  return { kind: 'workbook', sheets, truncated: workbookTruncated }
}

async function parsePresentation(
  filePath: string
): Promise<{ kind: 'pptx'; slides: OfficeSlide[]; truncated: boolean }> {
  const entries = await inspectOfficeArchive(filePath)
  const allSlideNames = entries
    .map((entry) => entry.name)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort(numericEntrySort)
  const slideNames = allSlideNames.slice(0, MAX_PPTX_SLIDES)
  const noteNames = new Set(
    entries
      .map((entry) => entry.name)
      .filter((name) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/i.test(name))
  )
  let totalTextBytes = 0
  const slides: OfficeSlide[] = []

  for (const [index, slideName] of slideNames.entries()) {
    const number = Number(/slide(\d+)\.xml$/i.exec(slideName)?.[1] ?? index + 1)
    const slideXml = await readZipEntryText(filePath, slideName)
    const text = extractXmlText(slideXml)
    let notes: string[] = []
    const noteName = `ppt/notesSlides/notesSlide${number}.xml`
    if (noteNames.has(noteName)) notes = extractXmlText(await readZipEntryText(filePath, noteName))
    totalTextBytes += Buffer.byteLength([...text, ...notes].join('\n'), 'utf8')
    if (totalTextBytes > MAX_PPTX_TEXT_BYTES) {
      throw new RangeError('PPTX metin içeriği 10 MB sınırını aşıyor.')
    }
    slides.push({ number, text, notes })
  }

  return { kind: 'pptx', slides, truncated: allSlideNames.length > MAX_PPTX_SLIDES }
}

function extractXmlText(xml: string): string[] {
  if (Buffer.byteLength(xml, 'utf8') > MAX_PPTX_XML_BYTES) {
    throw new RangeError('PPTX XML girdisi 2 MB sınırını aşıyor.')
  }
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml)) {
    throw new Error('Office XML içinde DTD/harici entity kullanımı reddedildi.')
  }
  const validation = XMLValidator.validate(xml)
  if (validation !== true) throw new Error('PPTX XML girdisi geçersiz.')
  const parsed: unknown = xmlParser.parse(xml)
  const output: string[] = []
  collectTextNodes(parsed, output)
  return output
}

function collectTextNodes(value: unknown, output: string[]): void {
  if (Array.isArray(value)) {
    for (const item of value) collectTextNodes(item, output)
    return
  }
  if (typeof value !== 'object' || value === null) return
  for (const [key, child] of Object.entries(value)) {
    if (key === 'a:t' || key === 't' || key.endsWith(':t')) {
      const textValues = Array.isArray(child) ? child : [child]
      for (const textValue of textValues) {
        if (typeof textValue === 'string' && textValue.trim()) output.push(textValue.trim())
        else if (
          typeof textValue === 'object' &&
          textValue !== null &&
          '#text' in textValue &&
          typeof textValue['#text'] === 'string' &&
          textValue['#text'].trim()
        ) {
          output.push(textValue['#text'].trim())
        }
      }
    } else {
      collectTextNodes(child, output)
    }
  }
}

async function readZipEntryText(filePath: string, entryName: string): Promise<string> {
  return new Promise((resolve, reject) => {
    yauzl.open(filePath, { lazyEntries: true, autoClose: true }, (error, zipFile) => {
      if (error || !zipFile) {
        reject(error ?? new Error('PPTX arşivi açılamadı.'))
        return
      }
      let completed = false
      const fail = (cause: unknown): void => {
        if (completed) return
        completed = true
        zipFile.close()
        reject(cause)
      }
      zipFile.on('error', fail)
      zipFile.on('end', () => {
        if (completed) return
        completed = true
        reject(new Error(`PPTX girdisi bulunamadı: ${entryName}`))
      })
      zipFile.on('entry', (entry) => {
        if (entry.fileName !== entryName) {
          zipFile.readEntry()
          return
        }
        if (entry.uncompressedSize > MAX_PPTX_XML_BYTES) {
          fail(new RangeError('PPTX XML girdisi 2 MB sınırını aşıyor.'))
          return
        }
        zipFile.openReadStream(entry, (streamError, stream) => {
          if (streamError || !stream) {
            fail(streamError ?? new Error('PPTX XML girdisi açılamadı.'))
            return
          }
          completed = true
          const chunks: Buffer[] = []
          let size = 0
          stream.on('data', (chunk: Buffer) => {
            size += chunk.length
            if (size > MAX_PPTX_XML_BYTES) {
              stream.destroy(new RangeError('PPTX XML girdisi 2 MB sınırını aşıyor.'))
              return
            }
            chunks.push(chunk)
          })
          stream.once('error', (streamCause) => {
            zipFile.close()
            reject(streamCause)
          })
          stream.once('end', () => {
            zipFile.close()
            resolve(Buffer.concat(chunks).toString('utf8'))
          })
        })
      })
      zipFile.readEntry()
    })
  })
}

function toSpreadsheetCell(value: unknown): SpreadsheetCell {
  if (value === null || value === undefined) return null
  if (typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (value instanceof Date) return value.toISOString()
  return String(value).slice(0, 10_000)
}

function isXmlEntry(name: string): boolean {
  return /\.(?:xml|rels)$/i.test(name)
}

function isUnsafeEntryName(name: string): boolean {
  return (
    name.includes('\0') ||
    name.startsWith('/') ||
    name.startsWith('\\') ||
    name.split(/[\\/]/).some((part) => part === '..')
  )
}

function numericEntrySort(left: string, right: string): number {
  const leftNumber = Number(/\d+/.exec(left)?.[0] ?? 0)
  const rightNumber = Number(/\d+/.exec(right)?.[0] ?? 0)
  return leftNumber - rightNumber
}
