import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import fontkit from 'fontkit'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import type { FileInfo, OptionalComponentId } from '../../shared/types'
import type { ExporterRuntime } from './types'

export function normalizeSourceExtension(file: FileInfo): string {
  const nameLower = file.name.toLowerCase()
  if (nameLower.endsWith('.tar.gz')) return 'tar.gz'
  return file.extension.toLowerCase().replace(/^\./, '')
}

export function getComponentAvailability(
  runtime: ExporterRuntime,
  id: OptionalComponentId
): { installed: boolean; configured: boolean } {
  const status = runtime.componentStatuses.find((item) => item.id === id)
  return {
    installed: Boolean(status?.installed),
    configured: Boolean(status?.configured)
  }
}

export function escapeHtmlText(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

export function wrapHtmlDocument(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<title>${escapeHtmlText(title)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; line-height: 1.55; max-width: 920px; margin: 32px auto; padding: 0 20px; color: #1f2937; }
  pre, code { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; background: #f3f4f6; border-radius: 4px; }
  pre { padding: 12px; overflow-x: auto; }
  code { padding: 2px 5px; }
  table { border-collapse: collapse; width: 100%; margin: 16px 0; }
  th, td { border: 1px solid #d1d5db; padding: 6px 10px; text-align: left; font-size: 13px; }
  th { background: #f9fafb; }
</style>
</head>
<body>
${bodyHtml}
</body>
</html>
`
}

export function stripHtmlTagsToText(html: string): string {
  return html
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<(?:br|\/p|\/div|\/li|\/tr|\/h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function markdownToSimpleHtml(title: string, markdown: string): string {
  const lines = markdown.split(/\r?\n/)
  const htmlParts: string[] = []
  let inCode = false
  let inList = false

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      if (inList) {
        htmlParts.push('</ul>')
        inList = false
      }
      if (!inCode) {
        htmlParts.push('<pre><code>')
        inCode = true
      } else {
        htmlParts.push('</code></pre>')
        inCode = false
      }
      continue
    }
    if (inCode) {
      htmlParts.push(`${escapeHtmlText(line)}\n`)
      continue
    }
    const heading = /^(#{1,6})\s+(.+)$/.exec(line)
    if (heading) {
      if (inList) {
        htmlParts.push('</ul>')
        inList = false
      }
      const level = heading[1].length
      htmlParts.push(`<h${level}>${escapeHtmlText(heading[2])}</h${level}>`)
      continue
    }
    const bullet = /^\s*[-*+]\s+(.+)$/.exec(line)
    if (bullet) {
      if (!inList) {
        htmlParts.push('<ul>')
        inList = true
      }
      htmlParts.push(`<li>${escapeHtmlText(bullet[1])}</li>`)
      continue
    }
    if (inList) {
      htmlParts.push('</ul>')
      inList = false
    }
    if (line.trim().length > 0) {
      htmlParts.push(`<p>${escapeHtmlText(line)}</p>`)
    }
  }
  if (inList) htmlParts.push('</ul>')
  if (inCode) htmlParts.push('</code></pre>')
  return wrapHtmlDocument(title, htmlParts.join('\n'))
}

function findUnicodeFontPath(): string | null {
  const winDir = process.env.WINDIR || 'C:\\Windows'
  const candidates = [
    join(winDir, 'Fonts', 'arial.ttf'),
    join(winDir, 'Fonts', 'segoeui.ttf'),
    join(winDir, 'Fonts', 'calibri.ttf'),
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
    '/usr/share/fonts/truetype/freefont/FreeSans.ttf',
    '/System/Library/Fonts/Supplemental/Arial.ttf',
    '/Library/Fonts/Arial.ttf'
  ]
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  return null
}

function sanitizeWinAnsiFallback(text: string): string {
  const map: Record<string, string> = {
    ğ: 'g',
    Ğ: 'G',
    ı: 'i',
    İ: 'I',
    ş: 's',
    Ş: 'S',
    ç: 'c',
    Ç: 'C',
    ö: 'o',
    Ö: 'O',
    ü: 'u',
    Ü: 'U'
  }
  return text.replace(/[^\x20-\x7e\xa0-\xff]/g, (ch) => map[ch] ?? '?')
}

function wrapTextToLines(text: string, maxCharsPerLine = 92): string[] {
  const result: string[] = []
  for (const rawLine of text.split(/\r?\n/)) {
    const clean = rawLine.replace(/\t/g, '  ')
    if (clean.length <= maxCharsPerLine) {
      result.push(clean)
      continue
    }
    let remaining = clean
    while (remaining.length > maxCharsPerLine) {
      let splitAt = remaining.lastIndexOf(' ', maxCharsPerLine)
      if (splitAt <= 20) splitAt = maxCharsPerLine
      result.push(remaining.slice(0, splitAt))
      remaining = remaining.slice(splitAt).trimStart()
    }
    if (remaining.length > 0) result.push(remaining)
  }
  return result.length > 0 ? result : ['']
}

/**
 * Verilen düz metni Unicode TTF (varsa) gömülü çok sayfalı PDF belgesine dönüştürür.
 */
export async function renderTextToPdfBytes(
  title: string,
  text: string,
  warnings: string[] = []
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const unicodeFontPath = findUnicodeFontPath()
  let font
  let useFallbackAscii = false

  if (unicodeFontPath) {
    try {
      pdf.registerFontkit(fontkit as unknown as Parameters<typeof pdf.registerFontkit>[0])
      const fontBytes = await readFile(unicodeFontPath)
      font = await pdf.embedFont(fontBytes, { subset: true })
    } catch {
      font = await pdf.embedFont(StandardFonts.Helvetica)
      useFallbackAscii = true
    }
  } else {
    font = await pdf.embedFont(StandardFonts.Helvetica)
    useFallbackAscii = true
  }

  if (useFallbackAscii) {
    warnings.push(
      'Sistemde Unicode TTF yazı tipi bulunamadığından PDF standart Latin yazı tipiyle oluşturuldu.'
    )
  }

  const pageWidth = 595.28
  const pageHeight = 841.89
  const margin = 48
  const fontSize = 10.5
  const lineHeight = 14.5
  const maxLines = Math.floor((pageHeight - margin * 2 - 24) / lineHeight)
  const contentLines = wrapTextToLines(
    useFallbackAscii ? sanitizeWinAnsiFallback(text) : text.replace(/\r\n/g, '\n')
  ).slice(0, 15_000)

  let page = pdf.addPage([pageWidth, pageHeight])
  const headerTitle = useFallbackAscii ? sanitizeWinAnsiFallback(title) : title
  page.drawText(headerTitle.slice(0, 80), {
    x: margin,
    y: pageHeight - margin,
    size: 13,
    font,
    color: rgb(0.12, 0.16, 0.24)
  })
  let y = pageHeight - margin - 24
  let lineOnPage = 0

  for (const line of contentLines) {
    if (lineOnPage >= maxLines) {
      page = pdf.addPage([pageWidth, pageHeight])
      y = pageHeight - margin
      lineOnPage = 0
    }
    if (line.length > 0) {
      page.drawText(line, {
        x: margin,
        y,
        size: fontSize,
        font,
        color: rgb(0.1, 0.1, 0.12)
      })
    }
    y -= lineHeight
    lineOnPage += 1
  }

  return pdf.save()
}
