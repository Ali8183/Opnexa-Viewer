import { mkdir, mkdtemp, open, rm, stat } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { initEpubFile } from '@lingo-reader/epub-parser'
import { initFb2File } from '@lingo-reader/fb2-parser'
import { initKf8File, initMobiFile } from '@lingo-reader/mobi-parser'
import type { ArchiveListing, ComicBook, EbookChapter, EbookDocument } from '../shared/types'
import { getComicImageEntries, listArchiveEntries } from './archive'
import type { ConversionCache } from './convert/cache'

const MAX_EBOOK_BYTES = 512 * 1024 * 1024
const MAX_EBOOK_CHAPTERS = 500
const MAX_EBOOK_HTML_BYTES = 20 * 1024 * 1024

interface EbookParserLike {
  getSpine(): Array<{ id: string; href?: string }>
  getToc(): unknown
  getMetadata(): unknown
  loadChapter(id: string): { html: string } | undefined | Promise<{ html: string }>
  destroy(): void
}

export type EbookContent = EbookDocument | ComicBook

function getStringProperty(value: unknown, key: string): string | undefined {
  if (typeof value !== 'object' || value === null || !(key in value)) return undefined
  const property = Reflect.get(value, key)
  return typeof property === 'string' && property.trim() ? property.trim() : undefined
}

function flattenTableOfContents(value: unknown, result: string[] = []): string[] {
  if (!Array.isArray(value)) return result
  for (const item of value) {
    if (typeof item !== 'object' || item === null) continue
    const label = getStringProperty(item, 'label')
    if (label) result.push(label)
    flattenTableOfContents(Reflect.get(item, 'children'), result)
  }
  return result
}

function getComicArchiveFormat(extension: string): 'zip' | 'rar' | null {
  if (extension === 'cbz') return 'zip'
  if (extension === 'cbr') return 'rar'
  return null
}

async function openComicBook(filePath: string, archiveFormat: 'zip' | 'rar'): Promise<ComicBook> {
  const listing: ArchiveListing = await listArchiveEntries(filePath, archiveFormat)
  const pages = getComicImageEntries(listing)
  return {
    kind: 'comic',
    pages: pages.map((page, index) => ({ index, name: page.name })),
    truncated: listing.truncated
  }
}

/** PalmDOC / MOBI / AZW3 / KF8 kayıt 0 şifreleme alanını okuyarak DRM varlığını denetler. */
export async function detectMobiDrm(filePath: string): Promise<boolean> {
  const handle = await open(filePath, 'r')
  try {
    const header = Buffer.alloc(1024)
    const { bytesRead } = await handle.read(header, 0, header.length, 0)
    if (bytesRead < 86) return false
    const recordCount = header.readUInt16BE(76)
    if (recordCount < 1) return false
    const record0Offset = header.readUInt32BE(78)
    let recBuf = header
    let recOffset = record0Offset
    if (record0Offset + 20 > bytesRead) {
      recBuf = Buffer.alloc(32)
      const recRead = await handle.read(recBuf, 0, 32, record0Offset)
      if (recRead.bytesRead < 20) return false
      recOffset = 0
    }
    const hasMobiMagic =
      recBuf.subarray(recOffset + 16, recOffset + 20).toString('ascii') === 'MOBI'
    if (!hasMobiMagic) return false
    const encryptionType = recBuf.readUInt16BE(recOffset + 12)
    return encryptionType !== 0
  } finally {
    await handle.close()
  }
}

async function createParser(
  filePath: string,
  extension: string,
  resourceDirectory: string
): Promise<EbookParserLike> {
  if (extension === 'epub') {
    await listArchiveEntries(filePath, 'zip')
    return initEpubFile(filePath, resourceDirectory)
  }
  if (extension === 'mobi' || extension === 'azw' || extension === 'azw3' || extension === 'kf8') {
    const info = await stat(filePath)
    if (info.size < 78) {
      throw new Error('Geçersiz veya kesik PalmDB/MOBI e-kitap başlığı.')
    }
    if (await detectMobiDrm(filePath)) {
      throw new Error(
        'Bu e-kitap DRM (şifreleme) ile korunuyor ve okunamıyor. Şifresiz EPUB/MOBI/AZW3 kopyası kullanın.'
      )
    }
    if (extension === 'azw') {
      try {
        return await initMobiFile(filePath, resourceDirectory)
      } catch {
        return initKf8File(filePath, resourceDirectory)
      }
    }
    return extension === 'mobi'
      ? initMobiFile(filePath, resourceDirectory)
      : initKf8File(filePath, resourceDirectory)
  }
  if (extension === 'fb2') return initFb2File(filePath, resourceDirectory)
  throw new TypeError(`Desteklenmeyen e-kitap uzantısı: ${extension}`)
}

async function readParsedBook(
  parser: EbookParserLike,
  fallbackTitle: string
): Promise<EbookDocument> {
  const spine = parser.getSpine()
  const tableOfContents = flattenTableOfContents(parser.getToc())
  const chapters: EbookChapter[] = []
  let htmlBytes = 0
  let truncated = spine.length > MAX_EBOOK_CHAPTERS

  for (const [index, item] of spine.slice(0, MAX_EBOOK_CHAPTERS).entries()) {
    const parsedChapter = await parser.loadChapter(item.id)
    if (!parsedChapter) continue
    const chapterSize = Buffer.byteLength(parsedChapter.html, 'utf8')
    if (htmlBytes + chapterSize > MAX_EBOOK_HTML_BYTES) {
      truncated = true
      break
    }
    htmlBytes += chapterSize
    chapters.push({
      id: item.id,
      title: tableOfContents[index] ?? `Bölüm ${index + 1}`,
      html: parsedChapter.html
    })
  }

  return {
    kind: 'ebook',
    title: getStringProperty(parser.getMetadata(), 'title') ?? fallbackTitle,
    chapters,
    tableOfContents,
    truncated
  }
}

export async function openEbookFile(
  filePath: string,
  cache: ConversionCache
): Promise<EbookContent> {
  const fileInfo = await stat(filePath)
  if (!fileInfo.isFile()) throw new TypeError('E-kitap yolu bir dosya değil.')
  if (fileInfo.size > MAX_EBOOK_BYTES) {
    throw new RangeError('E-kitap dosyası 512 MB okuma sınırını aşıyor.')
  }
  const extension = extname(filePath).slice(1).toLowerCase()
  const comicFormat = getComicArchiveFormat(extension)
  if (comicFormat) return openComicBook(filePath, comicFormat)

  const resourceRoot = cache.directory
  await mkdir(resourceRoot, { recursive: true })
  const resourceDirectory = await mkdtemp(join(resourceRoot, 'ebook-resources-'))
  let parser: EbookParserLike | null = null
  try {
    parser = await createParser(filePath, extension, resourceDirectory)
    return await readParsedBook(parser, filePath.split(/[\\/]/).pop() ?? 'E-kitap')
  } finally {
    parser?.destroy()
    await rm(resourceDirectory, { recursive: true, force: true })
  }
}
