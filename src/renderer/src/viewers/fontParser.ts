import { Buffer } from 'buffer'
import { create as createFontkit } from 'fontkit'
import * as opentype from 'opentype.js'

export interface FontDetails {
  familyName: string
  fullName: string
  styleName: string
  glyphCount: number
  languages: string[]
  unicodeRanges: string[]
  glyphs: number[]
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(buffer).set(bytes)
  return buffer
}

function formatUnicodeRanges(codePoints: readonly number[]): string[] {
  const sorted = [...new Set(codePoints)].sort((left, right) => left - right)
  const ranges: string[] = []
  for (let index = 0; index < sorted.length;) {
    const start = sorted[index]
    let end = start
    index += 1
    while (index < sorted.length && sorted[index] === end + 1) {
      end = sorted[index]
      index += 1
    }
    ranges.push(
      start === end
        ? `U+${start.toString(16).toUpperCase()}`
        : `U+${start.toString(16).toUpperCase()}-${end.toString(16).toUpperCase()}`
    )
    if (ranges.length === 16) {
      ranges.push('…')
      break
    }
  }
  return ranges
}

function inferLanguages(codePoints: ReadonlySet<number>): string[] {
  const languages: string[] = []
  const hasBasicLatin = codePoints.has(0x41) && codePoints.has(0x7a)
  if (hasBasicLatin) languages.push('Latin')
  if (
    [0x011f, 0x0131, 0x015f, 0x011e, 0x0130, 0x015e].every((codePoint) => codePoints.has(codePoint))
  ) {
    languages.push('Türkçe')
  }
  if (codePoints.has(0x0410) && codePoints.has(0x044f)) languages.push('Kiril')
  if (codePoints.has(0x0391) && codePoints.has(0x03c9)) languages.push('Yunanca')
  return languages.length > 0 ? languages : ['Belirlenemedi']
}

export function parseFontDetails(bytes: Uint8Array, extension: string): FontDetails {
  if (bytes.length === 0) throw new Error('Font dosyası boş.')
  const normalizedExtension = extension.toLowerCase()
  const parsedFont = createFontkit(Buffer.from(bytes))
  const font = 'fonts' in parsedFont ? parsedFont.fonts[0] : parsedFont
  if (!font) throw new Error('Font koleksiyonunda görüntülenecek yüz bulunamadı.')

  const openTypeFont =
    normalizedExtension === 'ttc' || normalizedExtension === 'woff2'
      ? null
      : opentype.parse(toArrayBuffer(bytes))
  const familyName =
    openTypeFont?.names.fontFamily?.en ?? font.familyName ?? font.fullName ?? 'Bilinmeyen font'
  const fullName = openTypeFont?.names.fullName?.en ?? font.fullName ?? familyName
  const styleName = openTypeFont?.names.fontSubfamily?.en ?? font.subfamilyName ?? 'Bilinmeyen stil'
  const codePoints = new Set(font.characterSet)
  return {
    familyName,
    fullName,
    styleName,
    glyphCount: openTypeFont?.glyphs.length ?? font.numGlyphs,
    languages: inferLanguages(codePoints),
    unicodeRanges: formatUnicodeRanges(font.characterSet),
    glyphs: font.characterSet
      .filter((codePoint) => codePoint >= 0x20 && codePoint <= 0x10ffff)
      .slice(0, 256)
  }
}
