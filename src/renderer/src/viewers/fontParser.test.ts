import * as opentype from 'opentype.js'
import { describe, expect, it } from 'vitest'
import { parseFontDetails } from './fontParser'

function createTestFont(): Uint8Array {
  const codePoints = [
    ...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789çğıİşĞÜŞİÖÇ'
  ]
  const createPath = (): opentype.Path => {
    const path = new opentype.Path()
    path.moveTo(100, 0)
    path.lineTo(500, 0)
    path.lineTo(500, 700)
    path.lineTo(100, 700)
    path.close()
    return path
  }
  const glyphs = [
    new opentype.Glyph({ name: '.notdef', advanceWidth: 600, path: createPath() }),
    ...codePoints.map(
      (character) =>
        new opentype.Glyph({
          name: `glyph-${character.codePointAt(0)}`,
          unicode: character.codePointAt(0),
          advanceWidth: 600,
          path: createPath()
        })
    )
  ]
  const font = new opentype.Font({
    familyName: 'E2E Test Font',
    styleName: 'Regular',
    unitsPerEm: 1000,
    ascender: 800,
    descender: -200,
    glyphs
  })
  return new Uint8Array(font.toArrayBuffer())
}

describe('font parsing', () => {
  it('reads generated TTF metadata, Turkish support, and glyphs', () => {
    const details = parseFontDetails(createTestFont(), 'ttf')
    expect(details.familyName).toBe('E2E Test Font')
    expect(details.styleName).toBe('Regular')
    expect(details.glyphCount).toBeGreaterThan(20)
    expect(details.languages).toContain('Türkçe')
    expect(details.glyphs).toContain('ş'.codePointAt(0))
    expect(details.unicodeRanges.length).toBeGreaterThan(0)
  })

  it('rejects empty font data with a clear error', () => {
    expect(() => parseFontDetails(new Uint8Array(), 'ttf')).toThrow('boş')
  })
})
