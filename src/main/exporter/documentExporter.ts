import { copyFile, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { inflateSync } from 'node:zlib'
import * as mammoth from 'mammoth'
import * as XLSX from 'xlsx'
import type { ExportTargetOption, FileInfo } from '../../shared/types'
import { ConversionCache } from '../convert/cache'
import {
  assertSafeGhostscriptArgs,
  buildGhostscriptPdfArgs,
  postScriptExtensions
} from '../ghostscript'
import { convertOfficeFile } from '../office/conversion'
import { extractRtfText, inspectOfficeArchive, parseOfficeDocument } from '../office/parser'
import { decodeText } from '../textEncoding'
import { runExecutable } from '../tools/run'
import type { ExportExecutionContext, ExporterPlugin, ExporterRuntime } from './types'
import {
  escapeHtmlText,
  getComponentAvailability,
  markdownToSimpleHtml,
  normalizeSourceExtension,
  renderTextToPdfBytes,
  stripHtmlTagsToText,
  wrapHtmlDocument
} from './utils'
import { atomicConvertToFile } from './verify'

const SPREADSHEET_SOURCE_EXTENSIONS = new Set([
  'xlsx',
  'xls',
  'xlsm',
  'xlsb',
  'xlt',
  'ods',
  'csv',
  'tsv'
])

const WORD_SOURCE_EXTENSIONS = new Set([
  'docx',
  'docm',
  'dotx',
  'doc',
  'dot',
  'odt',
  'rtf',
  'wps',
  'pages',
  'pub',
  'vsd',
  'odg'
])

const SLIDE_SOURCE_EXTENSIONS = new Set(['pptx', 'pptm', 'ppt', 'pps', 'odp', 'key'])

const RICHTEXT_MARKUP_EXTENSIONS = new Set(['md', 'markdown', 'html', 'htm'])

const DOCUMENT_EXTENSIONS = new Set([
  ...SPREADSHEET_SOURCE_EXTENSIONS,
  ...WORD_SOURCE_EXTENSIONS,
  ...SLIDE_SOURCE_EXTENSIONS,
  ...RICHTEXT_MARKUP_EXTENSIONS,
  'numbers',
  'pdf',
  ...postScriptExtensions
])

const LIBREOFFICE_DIRECT_EXTENSIONS = new Set([
  'doc',
  'docx',
  'docm',
  'dot',
  'dotx',
  'odt',
  'rtf',
  'xls',
  'xlsx',
  'xlsm',
  'xlsb',
  'xlt',
  'ods',
  'csv',
  'tsv',
  'ppt',
  'pptx',
  'pptm',
  'pps',
  'odp',
  'odg',
  'wps',
  'pub',
  'vsd',
  'pages',
  'key',
  'numbers',
  'html',
  'htm'
])

function decodePdfLiteralString(raw: string): string {
  let out = ''
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]
    if (ch !== '\\') {
      out += ch
      continue
    }
    const next = raw[i + 1]
    if (!next) break
    i += 1
    if (next === 'n') out += '\n'
    else if (next === 'r') out += '\r'
    else if (next === 't') out += '\t'
    else if (next === 'b') out += '\b'
    else if (next === 'f') out += '\f'
    else if (next === '\\' || next === '(' || next === ')') out += next
    else if (/[0-7]/.test(next)) {
      const oct = raw.slice(i, i + 3).match(/^[0-7]{1,3}/)?.[0] ?? next
      out += String.fromCharCode(Number.parseInt(oct, 8))
      i += oct.length - 1
    } else {
      out += next
    }
  }
  return out
}

function decodePdfHexString(hex: string): string {
  const clean = hex.replace(/\s+/g, '')
  if (clean.length < 2) return ''
  const padded = clean.length % 2 === 1 ? `${clean}0` : clean
  const bytes = Buffer.from(padded, 'hex')
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let text = ''
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      const code = (bytes[i] << 8) | bytes[i + 1]
      if (code > 0) text += String.fromCharCode(code)
    }
    return text
  }
  if (bytes.length % 2 === 0 && bytes.some((b, idx) => idx % 2 === 0 && b === 0)) {
    let text = ''
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      const code = (bytes[i] << 8) | bytes[i + 1]
      if (code >= 32 || code === 9 || code === 10) text += String.fromCharCode(code)
    }
    if (text.length > 0) return text
  }
  return bytes.toString('latin1')
}

function extractTextOperators(content: string): string[] {
  const chunks: string[] = []
  let i = 0
  while (i < content.length) {
    const ch = content[i]
    if (ch === '(') {
      let depth = 1
      let j = i + 1
      while (j < content.length && depth > 0) {
        if (content[j] === '\\') {
          j += 2
          continue
        }
        if (content[j] === '(') depth += 1
        else if (content[j] === ')') depth -= 1
        j += 1
      }
      const lit = decodePdfLiteralString(content.slice(i + 1, Math.max(i + 1, j - 1)))
      const after = content.slice(j, j + 16).trimStart()
      if (after.startsWith('Tj') || after.startsWith("'") || after.startsWith('"')) {
        chunks.push(lit)
      } else if (after.startsWith('TJ') || content.slice(i - 4, i).includes('[')) {
        chunks.push(lit)
      }
      i = j
      continue
    }
    if (ch === '<' && content[i + 1] !== '<') {
      const closeIdx = content.indexOf('>', i + 1)
      if (closeIdx > i) {
        const hex = content.slice(i + 1, closeIdx)
        const after = content.slice(closeIdx + 1, closeIdx + 16).trimStart()
        if (after.startsWith('Tj') || after.startsWith('TJ') || after.startsWith("'")) {
          const decoded = decodePdfHexString(hex)
          if (decoded) chunks.push(decoded)
        }
        i = closeIdx + 1
        continue
      }
    }
    if (ch === 'E' && content[i + 1] === 'T' && /\s/.test(content[i + 2] ?? ' ')) {
      chunks.push('\n')
    } else if (
      ch === 'T' &&
      (content[i + 1] === '*' || content[i + 1] === 'D' || content[i + 1] === 'd')
    ) {
      chunks.push('\n')
    }
    i += 1
  }
  return chunks
}

/**
 * Saf JS ile PDF akışlarındaki (sıkıştırılmış veya düz) metin operatörlerini çıkarır.
 */
export function extractTextFromPdfBuffer(pdfBuffer: Buffer): string {
  const raw = pdfBuffer.toString('latin1')
  const extractedParts: string[] = []
  let cursor = 0

  while (cursor < raw.length) {
    const streamIdx = raw.indexOf('stream', cursor)
    if (streamIdx < 0) break
    let dataStart = streamIdx + 6
    if (raw[dataStart] === '\r' && raw[dataStart + 1] === '\n') dataStart += 2
    else if (raw[dataStart] === '\n' || raw[dataStart] === '\r') dataStart += 1

    const endIdx = raw.indexOf('endstream', dataStart)
    if (endIdx < 0) break

    let streamSlice = pdfBuffer.subarray(dataStart, endIdx)
    while (
      streamSlice.length > 0 &&
      (streamSlice[streamSlice.length - 1] === 0x0a || streamSlice[streamSlice.length - 1] === 0x0d)
    ) {
      streamSlice = streamSlice.subarray(0, streamSlice.length - 1)
    }

    const headerWindow = raw.slice(Math.max(0, streamIdx - 256), streamIdx)
    let streamText: string
    if (/\/FlateDecode\b/.test(headerWindow)) {
      try {
        streamText = inflateSync(streamSlice, { maxOutputLength: 16 * 1024 * 1024 }).toString(
          'latin1'
        )
      } catch {
        streamText = ''
      }
    } else {
      streamText = streamSlice.toString('latin1')
    }

    if (streamText.includes('BT') && (streamText.includes('Tj') || streamText.includes('TJ'))) {
      const text = extractTextOperators(streamText).join('').trim()
      if (text) extractedParts.push(text)
    }

    cursor = endIdx + 9
  }

  return extractedParts
    .join('\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function buildCsvAndJsonFromSheets(
  sheets: Array<{ name: string; rows: Array<Array<string | number | boolean | null>> }>,
  ext: string,
  delimiter: ',' | ';' | '\t' = ','
): string {
  if (ext === 'csv' || ext === 'tsv') {
    const sep = ext === 'tsv' ? '\t' : delimiter
    const first = sheets[0]
    if (!first) return ''
    const ws = XLSX.utils.aoa_to_sheet(first.rows)
    return XLSX.utils.sheet_to_csv(ws, { FS: sep })
  }
  if (ext === 'json') {
    const obj: Record<string, Array<Record<string, unknown>>> = {}
    for (const sheet of sheets) {
      const header = sheet.rows[0]?.map((c, idx) => String(c ?? `Col_${idx + 1}`)) ?? []
      obj[sheet.name] = sheet.rows.slice(1).map((row) => {
        const record: Record<string, unknown> = {}
        for (let c = 0; c < header.length; c += 1) record[header[c]] = row[c] ?? null
        return record
      })
    }
    return `${JSON.stringify(obj, null, 2)}\n`
  }
  if (ext === 'jsonl') {
    const lines: string[] = []
    for (const sheet of sheets) {
      const header = sheet.rows[0]?.map((c, idx) => String(c ?? `Col_${idx + 1}`)) ?? []
      for (const row of sheet.rows.slice(1)) {
        const record: Record<string, unknown> = sheets.length > 1 ? { _sheet: sheet.name } : {}
        for (let c = 0; c < header.length; c += 1) record[header[c]] = row[c] ?? null
        lines.push(JSON.stringify(record))
      }
    }
    return lines.length > 0 ? `${lines.join('\n')}\n` : ''
  }
  if (ext === 'txt') {
    return sheets
      .map(
        (sheet) =>
          `=== ${sheet.name} ===\n${sheet.rows.map((r) => r.map((c) => c ?? '').join('\t')).join('\n')}`
      )
      .join('\n\n')
  }
  if (ext === 'html') {
    const sections = sheets.map((sheet) => {
      const ws = XLSX.utils.aoa_to_sheet(sheet.rows)
      return `<h2>${escapeHtmlText(sheet.name)}</h2>\n${XLSX.utils.sheet_to_html(ws)}`
    })
    return wrapHtmlDocument(sheets[0]?.name ?? 'Tablo', sections.join('\n'))
  }
  return ''
}

function convertWorkbookFormat(
  sheets: Array<{ name: string; rows: Array<Array<string | number | boolean | null>> }>,
  bookType: 'xlsx' | 'ods'
): Buffer {
  const wb = XLSX.utils.book_new()
  for (const sheet of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(sheet.rows)
    XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31) || 'Sayfa1')
  }
  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType }))
}

function addTarget(
  list: ExportTargetOption[],
  option: ExportTargetOption,
  sourceExt: string
): void {
  if (option.targetFormat === sourceExt) return
  if (list.some((item) => item.targetFormat === option.targetFormat)) return
  list.push(option)
}

export const documentExporter: ExporterPlugin = {
  id: 'document-exporter',

  getTargets(sourceFile: FileInfo, runtime: ExporterRuntime): ExportTargetOption[] {
    const ext = normalizeSourceExtension(sourceFile)
    if (!DOCUMENT_EXTENSIONS.has(ext)) return []

    const lo = getComponentAvailability(runtime, 'libreoffice')
    const gs = getComponentAvailability(runtime, 'ghostscript')
    const hasLo = Boolean(runtime.sofficePath) || lo.installed
    const hasGs = Boolean(runtime.gsPath) || gs.installed
    const targets: ExportTargetOption[] = []

    if (SPREADSHEET_SOURCE_EXTENSIONS.has(ext)) {
      for (const [fmt, label, category, mime, lossless] of [
        [
          'xlsx',
          'Excel Çalışma Kitabı (.xlsx)',
          'spreadsheet',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          true
        ],
        [
          'ods',
          'OpenDocument Tablo (.ods)',
          'spreadsheet',
          'application/vnd.oasis.opendocument.spreadsheet',
          true
        ],
        ['csv', 'CSV Tablo (.csv)', 'spreadsheet', 'text/csv', false],
        ['tsv', 'TSV Tablo (.tsv)', 'spreadsheet', 'text/tab-separated-values', false],
        ['json', 'JSON Veri (.json)', 'data', 'application/json', true],
        ['jsonl', 'JSON Lines (.jsonl)', 'data', 'application/x-ndjson', true],
        ['html', 'HTML Tablo (.html)', 'document', 'text/html', false],
        ['txt', 'Düz Metin (.txt)', 'text', 'text/plain', false]
      ] as const) {
        addTarget(
          targets,
          {
            targetFormat: fmt,
            label,
            category,
            extensions: [fmt],
            mimeType: mime,
            engine: 'builtin',
            lossless,
            description: 'Yerleşik SheetJS motoruyla tüm sayfaları/satırları aktarır.'
          },
          ext
        )
      }
      addTarget(
        targets,
        {
          targetFormat: 'pdf',
          label: 'PDF Belgesi (.pdf)',
          category: 'document',
          extensions: ['pdf'],
          mimeType: 'application/pdf',
          engine: hasLo ? 'libreoffice' : 'builtin',
          requiresComponent: hasLo ? 'libreoffice' : undefined,
          componentInstalled: hasLo ? true : undefined,
          componentConfigured: hasLo ? lo.configured : undefined,
          description: hasLo
            ? 'LibreOffice ile sayfa düzenini koruyarak PDF üretir.'
            : 'Tabloyu yerleşik motorla PDF belgesine dönüştürür.'
        },
        ext
      )
      return targets
    }

    if (WORD_SOURCE_EXTENSIONS.has(ext)) {
      const canBuiltinWord = ['docx', 'docm', 'dotx', 'rtf'].includes(ext)
      if (canBuiltinWord) {
        addTarget(
          targets,
          {
            targetFormat: 'html',
            label: 'HTML Belgesi (.html)',
            category: 'document',
            extensions: ['html'],
            mimeType: 'text/html',
            engine: 'builtin',
            description: 'Belge içeriğini temiz HTML çıktısına çevirir.'
          },
          ext
        )
        addTarget(
          targets,
          {
            targetFormat: 'md',
            label: 'Markdown (.md)',
            category: 'document',
            extensions: ['md'],
            mimeType: 'text/markdown',
            engine: 'builtin',
            description: 'Başlık ve paragrafları Markdown biçimine aktarır.'
          },
          ext
        )
        addTarget(
          targets,
          {
            targetFormat: 'txt',
            label: 'Düz Metin (.txt)',
            category: 'text',
            extensions: ['txt'],
            mimeType: 'text/plain',
            engine: 'builtin',
            description: 'Belge metnini UTF-8 düz metin olarak çıkarır.'
          },
          ext
        )
        addTarget(
          targets,
          {
            targetFormat: 'pdf',
            label: 'PDF Belgesi (.pdf)',
            category: 'document',
            extensions: ['pdf'],
            mimeType: 'application/pdf',
            engine: hasLo ? 'libreoffice' : 'builtin',
            requiresComponent: hasLo ? 'libreoffice' : undefined,
            componentInstalled: hasLo ? true : undefined,
            componentConfigured: hasLo ? lo.configured : undefined,
            description: hasLo
              ? 'LibreOffice ile tam görsel düzenle PDF üretir.'
              : 'Yerleşik motorla metni PDF belgesine çevirir.'
          },
          ext
        )
      }

      if (LIBREOFFICE_DIRECT_EXTENSIONS.has(ext)) {
        for (const [fmt, label, mime] of [
          ['pdf', 'PDF Belgesi (.pdf)', 'application/pdf'],
          [
            'docx',
            'Word Belgesi (.docx)',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          ],
          ['odt', 'OpenDocument Metin (.odt)', 'application/vnd.oasis.opendocument.text'],
          ['rtf', 'Zengin Metin (.rtf)', 'application/rtf'],
          ['html', 'HTML Belgesi (.html)', 'text/html'],
          ['txt', 'Düz Metin (.txt)', 'text/plain']
        ] as const) {
          addTarget(
            targets,
            {
              targetFormat: fmt,
              label,
              category: fmt === 'txt' ? 'text' : 'document',
              extensions: [fmt],
              mimeType: mime,
              engine: 'libreoffice',
              requiresComponent: 'libreoffice',
              componentInstalled: hasLo,
              componentConfigured: lo.configured,
              description: 'LibreOffice (makro kapalı, izole profil) ile tam biçimli dönüştürme.'
            },
            ext
          )
        }
      }
      return targets
    }

    if (SLIDE_SOURCE_EXTENSIONS.has(ext)) {
      if (ext === 'pptx' || ext === 'pptm') {
        for (const [fmt, label, cat, mime] of [
          ['txt', 'Düz Metin & Notlar (.txt)', 'text', 'text/plain'],
          ['md', 'Markdown Slayt Özeti (.md)', 'document', 'text/markdown'],
          ['json', 'Slayt JSON (.json)', 'data', 'application/json'],
          ['html', 'HTML Slayt Özeti (.html)', 'document', 'text/html']
        ] as const) {
          addTarget(
            targets,
            {
              targetFormat: fmt,
              label,
              category: cat,
              extensions: [fmt],
              mimeType: mime,
              engine: 'builtin',
              description: 'Slayt metinlerini ve konuşmacı notlarını çıkarır.'
            },
            ext
          )
        }
        addTarget(
          targets,
          {
            targetFormat: 'pdf',
            label: 'PDF Belgesi (.pdf)',
            category: 'document',
            extensions: ['pdf'],
            mimeType: 'application/pdf',
            engine: hasLo ? 'libreoffice' : 'builtin',
            requiresComponent: hasLo ? 'libreoffice' : undefined,
            componentInstalled: hasLo ? true : undefined,
            componentConfigured: hasLo ? lo.configured : undefined,
            description: hasLo
              ? 'LibreOffice ile slaytları tam görsel PDF olarak kaydeder.'
              : 'Slayt metinlerini PDF belgesi olarak kaydeder.'
          },
          ext
        )
      }
      for (const [fmt, label, mime] of [
        ['pdf', 'PDF Belgesi (.pdf)', 'application/pdf'],
        [
          'pptx',
          'PowerPoint Sunumu (.pptx)',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation'
        ],
        ['odp', 'OpenDocument Sunum (.odp)', 'application/vnd.oasis.opendocument.presentation']
      ] as const) {
        addTarget(
          targets,
          {
            targetFormat: fmt,
            label,
            category: 'document',
            extensions: [fmt],
            mimeType: mime,
            engine: 'libreoffice',
            requiresComponent: 'libreoffice',
            componentInstalled: hasLo,
            componentConfigured: lo.configured,
            description: 'LibreOffice ile sunumu görsel düzeniyle dönüştürür.'
          },
          ext
        )
      }
      return targets
    }

    if (RICHTEXT_MARKUP_EXTENSIONS.has(ext)) {
      addTarget(
        targets,
        {
          targetFormat: ext === 'html' || ext === 'htm' ? 'md' : 'html',
          label: ext === 'html' || ext === 'htm' ? 'Markdown (.md)' : 'HTML Belgesi (.html)',
          category: 'document',
          extensions: [ext === 'html' || ext === 'htm' ? 'md' : 'html'],
          mimeType: ext === 'html' || ext === 'htm' ? 'text/markdown' : 'text/html',
          engine: 'builtin',
          description: 'Yerleşik güvenli HTML/Markdown dönüşümü.'
        },
        ext
      )
      addTarget(
        targets,
        {
          targetFormat: 'txt',
          label: 'Düz Metin (.txt)',
          category: 'text',
          extensions: ['txt'],
          mimeType: 'text/plain',
          engine: 'builtin',
          description: 'Biçimlendirme etiketlerini temizleyerek UTF-8 metin çıkarır.'
        },
        ext
      )
      addTarget(
        targets,
        {
          targetFormat: 'pdf',
          label: 'PDF Belgesi (.pdf)',
          category: 'document',
          extensions: ['pdf'],
          mimeType: 'application/pdf',
          engine: 'builtin',
          description: 'Metni gömülü Unicode yazı tipiyle PDF belgesine dönüştürür.'
        },
        ext
      )
      return targets
    }

    if (ext === 'pdf') {
      addTarget(
        targets,
        {
          targetFormat: 'txt',
          label: 'Düz Metin (.txt)',
          category: 'text',
          extensions: ['txt'],
          mimeType: 'text/plain',
          engine: 'builtin',
          description: 'PDF akışlarından okunabilir UTF-8 metin çıkarır.'
        },
        ext
      )
      addTarget(
        targets,
        {
          targetFormat: 'md',
          label: 'Markdown (.md)',
          category: 'document',
          extensions: ['md'],
          mimeType: 'text/markdown',
          engine: 'builtin',
          description: 'PDF metnini Markdown belgesi olarak kaydeder.'
        },
        ext
      )
      for (const [fmt, label, cat, mime] of [
        ['png', 'PNG Görsel (.png)', 'image', 'image/png'],
        ['jpg', 'JPEG Görsel (.jpg)', 'image', 'image/jpeg'],
        ['ps', 'PostScript (.ps)', 'document', 'application/postscript'],
        ['eps', 'EPS Vektör (.eps)', 'document', 'application/postscript']
      ] as const) {
        addTarget(
          targets,
          {
            targetFormat: fmt,
            label,
            category: cat,
            extensions: [fmt],
            mimeType: mime,
            engine: 'ghostscript',
            requiresComponent: 'ghostscript',
            componentInstalled: hasGs,
            componentConfigured: gs.configured,
            description: 'Ghostscript (-dSAFER) ile PDF sayfasını dönüştürür.'
          },
          ext
        )
      }
      return targets
    }

    if (postScriptExtensions.has(ext)) {
      for (const [fmt, label, cat, mime] of [
        ['pdf', 'PDF Belgesi (.pdf)', 'document', 'application/pdf'],
        ['png', 'PNG Görsel (.png)', 'image', 'image/png'],
        ['jpg', 'JPEG Görsel (.jpg)', 'image', 'image/jpeg']
      ] as const) {
        addTarget(
          targets,
          {
            targetFormat: fmt,
            label,
            category: cat,
            extensions: [fmt],
            mimeType: mime,
            engine: 'ghostscript',
            requiresComponent: 'ghostscript',
            componentInstalled: hasGs,
            componentConfigured: gs.configured,
            description: 'Ghostscript (-dSAFER zorunlu) ile güvenli PostScript/EPS dönüşümü.'
          },
          ext
        )
      }
      return targets
    }

    return targets
  },

  canConvert(sourceFile: FileInfo, targetFormat: string, runtime: ExporterRuntime): boolean {
    const fmt = targetFormat.toLowerCase()
    return this.getTargets(sourceFile, runtime).some((t) => t.targetFormat === fmt)
  },

  async convert(context: ExportExecutionContext): Promise<void> {
    const sourceExt = normalizeSourceExtension(context.sourceFile)
    const fmt = context.targetFormat.toLowerCase()

    await atomicConvertToFile(context.sourcePath, context.outputPath, fmt, async (tempPath) => {
      context.onProgress?.(10, 'Belge hazırlanıyor…')

      // 1) Yerleşik tablo motoru (SheetJS)
      if (
        SPREADSHEET_SOURCE_EXTENSIONS.has(sourceExt) &&
        ['xlsx', 'ods', 'csv', 'tsv', 'json', 'jsonl', 'html', 'txt'].includes(fmt)
      ) {
        const parsed = await parseOfficeDocument(context.sourcePath)
        if (!parsed || parsed.kind !== 'workbook') {
          throw new Error('Tablo belgesi çözümlenemedi.')
        }
        if (fmt === 'xlsx' || fmt === 'ods') {
          await writeFile(tempPath, convertWorkbookFormat(parsed.sheets, fmt))
        } else {
          await writeFile(
            tempPath,
            buildCsvAndJsonFromSheets(parsed.sheets, fmt, context.options.delimiter ?? ','),
            'utf8'
          )
        }
        context.onProgress?.(95)
        return
      }

      if (
        SPREADSHEET_SOURCE_EXTENSIONS.has(sourceExt) &&
        fmt === 'pdf' &&
        !context.runtime.sofficePath
      ) {
        const parsed = await parseOfficeDocument(context.sourcePath)
        if (!parsed || parsed.kind !== 'workbook') throw new Error('Tablo belgesi çözümlenemedi.')
        const plain = buildCsvAndJsonFromSheets(parsed.sheets, 'txt')
        await writeFile(
          tempPath,
          await renderTextToPdfBytes(context.sourceFile.name, plain, context.warnings)
        )
        context.onProgress?.(95)
        return
      }

      // 2) Yerleşik DOCX / RTF dönüşümü
      if (
        ['docx', 'docm', 'dotx'].includes(sourceExt) &&
        ['html', 'md', 'txt', 'pdf'].includes(fmt)
      ) {
        if (fmt === 'pdf' && context.runtime.sofficePath) {
          // Kurulu LibreOffice tercih edilir; aşağıda işlenir
        } else {
          await inspectOfficeArchive(context.sourcePath)
          const htmlRes = await mammoth.convertToHtml({ path: context.sourcePath })
          const rawText = stripHtmlTagsToText(htmlRes.value)
          if (fmt === 'html') {
            await writeFile(
              tempPath,
              wrapHtmlDocument(context.sourceFile.name, htmlRes.value),
              'utf8'
            )
          } else if (fmt === 'txt' || fmt === 'md') {
            await writeFile(tempPath, rawText, 'utf8')
          } else if (fmt === 'pdf') {
            await writeFile(
              tempPath,
              await renderTextToPdfBytes(context.sourceFile.name, rawText, context.warnings)
            )
          }
          context.onProgress?.(95)
          return
        }
      }

      if (sourceExt === 'rtf' && ['html', 'md', 'txt', 'pdf'].includes(fmt)) {
        if (fmt === 'pdf' && context.runtime.sofficePath) {
          // LibreOffice tercih edilir
        } else {
          const text = extractRtfText(decodeText(await readFile(context.sourcePath)).text)
          if (fmt === 'html') {
            const body = text
              .split(/\n{2,}/)
              .map((p) => `<p>${escapeHtmlText(p)}</p>`)
              .join('\n')
            await writeFile(tempPath, wrapHtmlDocument(context.sourceFile.name, body), 'utf8')
          } else if (fmt === 'pdf') {
            await writeFile(
              tempPath,
              await renderTextToPdfBytes(context.sourceFile.name, text, context.warnings)
            )
          } else {
            await writeFile(tempPath, text, 'utf8')
          }
          context.onProgress?.(95)
          return
        }
      }

      // 3) Yerleşik PPTX dönüşümü
      if (
        ['pptx', 'pptm'].includes(sourceExt) &&
        ['txt', 'md', 'json', 'html', 'pdf'].includes(fmt)
      ) {
        if (fmt === 'pdf' && context.runtime.sofficePath) {
          // LibreOffice tercih edilir
        } else {
          const parsed = await parseOfficeDocument(context.sourcePath)
          if (!parsed || parsed.kind !== 'pptx') throw new Error('Sunum belgesi çözümlenemedi.')
          if (fmt === 'json') {
            await writeFile(tempPath, `${JSON.stringify(parsed.slides, null, 2)}\n`, 'utf8')
          } else {
            const plain = parsed.slides
              .map(
                (slide) =>
                  `## Slayt ${slide.number}\n\n${slide.text.join('\n')}${
                    slide.notes.length > 0 ? `\n\n> Notlar: ${slide.notes.join(' ')}` : ''
                  }`
              )
              .join('\n\n')
            if (fmt === 'html') {
              await writeFile(
                tempPath,
                markdownToSimpleHtml(context.sourceFile.name, plain),
                'utf8'
              )
            } else if (fmt === 'pdf') {
              await writeFile(
                tempPath,
                await renderTextToPdfBytes(context.sourceFile.name, plain, context.warnings)
              )
            } else {
              await writeFile(tempPath, plain, 'utf8')
            }
          }
          context.onProgress?.(95)
          return
        }
      }

      // 4) Markdown <-> HTML <-> TXT <-> PDF
      if (RICHTEXT_MARKUP_EXTENSIONS.has(sourceExt)) {
        const text = decodeText(await readFile(context.sourcePath)).text
        if (sourceExt === 'md' || sourceExt === 'markdown') {
          if (fmt === 'html') {
            await writeFile(tempPath, markdownToSimpleHtml(context.sourceFile.name, text), 'utf8')
          } else if (fmt === 'pdf') {
            await writeFile(
              tempPath,
              await renderTextToPdfBytes(context.sourceFile.name, text, context.warnings)
            )
          } else {
            await writeFile(tempPath, text, 'utf8')
          }
          context.onProgress?.(95)
          return
        }
        const plain = stripHtmlTagsToText(text)
        if (fmt === 'md' || fmt === 'txt') {
          await writeFile(tempPath, plain, 'utf8')
        } else if (fmt === 'pdf') {
          await writeFile(
            tempPath,
            await renderTextToPdfBytes(context.sourceFile.name, plain, context.warnings)
          )
        }
        context.onProgress?.(95)
        return
      }

      // 5) PDF -> TXT / MD veya Ghostscript -> PNG/JPG/PS/EPS
      if (sourceExt === 'pdf') {
        if (fmt === 'txt' || fmt === 'md') {
          const pdfBuf = await readFile(context.sourcePath)
          const text = extractTextFromPdfBuffer(pdfBuf)
          const content =
            text ||
            `(Bu PDF belgesinden düz metin akışı çıkarılamadı; taranmış görsel içeriyor olabilir: ${context.sourceFile.name})`
          if (!text) {
            context.warnings.push('PDF içinde seçilebilir metin akışı bulunamadı.')
          }
          await writeFile(
            tempPath,
            fmt === 'md' ? `# ${context.sourceFile.name}\n\n${content}\n` : `${content}\n`,
            'utf8'
          )
          context.onProgress?.(95)
          return
        }
        if (!context.runtime.gsPath) {
          throw new Error('PDF -> görsel/PostScript dönüşümü için Ghostscript bileşeni gereklidir.')
        }
        const device =
          fmt === 'png'
            ? 'png16m'
            : fmt === 'jpg'
              ? 'jpeg'
              : fmt === 'eps'
                ? 'eps2write'
                : 'ps2write'
        const gsArgs = [
          '-dSAFER',
          '-dBATCH',
          '-dNOPAUSE',
          '-dQUIET',
          `-sDEVICE=${device}`,
          ...(fmt === 'png' || fmt === 'jpg' ? ['-r150', '-dFirstPage=1', '-dLastPage=1'] : []),
          `-sOutputFile=${tempPath}`,
          context.sourcePath
        ]
        assertSafeGhostscriptArgs(gsArgs)
        await runExecutable(context.runtime.gsPath, gsArgs, {
          timeoutMs: 90_000,
          maxOutputBytes: 2 * 1024 * 1024,
          signal: context.signal
        })
        context.onProgress?.(95)
        return
      }

      // 6) EPS / PS / AI -> PDF / PNG / JPG (Ghostscript -dSAFER)
      if (postScriptExtensions.has(sourceExt)) {
        if (!context.runtime.gsPath) {
          throw new Error('EPS/PS/AI dönüşümü için Ghostscript (-dSAFER) bileşeni gereklidir.')
        }
        const gsArgs =
          fmt === 'pdf'
            ? buildGhostscriptPdfArgs(context.sourcePath, tempPath)
            : [
                '-dSAFER',
                '-dBATCH',
                '-dNOPAUSE',
                '-dQUIET',
                fmt === 'png' ? '-sDEVICE=png16m' : '-sDEVICE=jpeg',
                '-r150',
                `-sOutputFile=${tempPath}`,
                context.sourcePath
              ]
        assertSafeGhostscriptArgs(gsArgs)
        await runExecutable(context.runtime.gsPath, gsArgs, {
          timeoutMs: 90_000,
          maxOutputBytes: 2 * 1024 * 1024,
          signal: context.signal
        })
        context.onProgress?.(95)
        return
      }

      // 7) LibreOffice tam biçimli dönüşüm
      if (!context.runtime.sofficePath) {
        throw new Error(
          `${sourceExt.toUpperCase()} -> ${fmt.toUpperCase()} dönüşümü için LibreOffice isteğe bağlı bileşeni gereklidir.`
        )
      }

      await mkdir(context.runtime.tempRoot, { recursive: true })
      if (fmt === 'pdf') {
        const cacheDir = await mkdtemp(join(context.runtime.tempRoot, 'lo-export-'))
        try {
          const cache = new ConversionCache(cacheDir)
          const res = await convertOfficeFile(context.sourcePath, {
            cache,
            binaryPath: context.runtime.sofficePath,
            signal: context.signal,
            onProgress: context.onProgress
          })
          await copyFile(res.path, tempPath)
        } finally {
          await rm(cacheDir, { recursive: true, force: true }).catch(() => {})
        }
        return
      }

      const workDir = await mkdtemp(join(context.runtime.tempRoot, 'lo-convert-'))
      try {
        const outDir = join(workDir, 'out')
        const profDir = join(workDir, 'profile')
        await mkdir(outDir, { recursive: true })
        await mkdir(profDir, { recursive: true })
        await runExecutable(
          context.runtime.sofficePath,
          [
            '--headless',
            '--nologo',
            '--nodefault',
            '--norestore',
            '--nolockcheck',
            '--convert-to',
            fmt,
            '--outdir',
            outDir,
            context.sourcePath
          ],
          { timeoutMs: 300_000, maxOutputBytes: 8 * 1024 * 1024, signal: context.signal }
        )
        const base = context.sourceFile.name.replace(/\.[^.]+$/, '')
        const convertedPath = join(outDir, `${base}.${fmt}`)
        const outStat = await stat(convertedPath)
        if (!outStat.isFile() || outStat.size === 0) {
          throw new Error('LibreOffice hedef dosyayı üretmedi.')
        }
        await copyFile(convertedPath, tempPath)
        context.onProgress?.(95)
      } finally {
        await rm(workDir, { recursive: true, force: true }).catch(() => {})
      }
    })
  }
}
