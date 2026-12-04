import iconv from 'iconv-lite'
import { describe, expect, it } from 'vitest'
import { decodeText } from './textEncoding'

describe('text decoding', () => {
  it('decodes UTF-8 without a BOM', () => {
    const bytes = new TextEncoder().encode('Merhaba, ş ğ ı İ')
    expect(decodeText(bytes)).toEqual({ text: 'Merhaba, ş ğ ı İ', encoding: 'UTF-8' })
  })

  it('decodes UTF-8 with a BOM', () => {
    const bytes = Uint8Array.from([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('Türkçe')])
    expect(decodeText(bytes)).toEqual({ text: 'Türkçe', encoding: 'UTF-8 BOM' })
  })

  it('decodes UTF-16 little-endian with a BOM', () => {
    const content = iconv.encode('Türkçe ş ğ ı İ', 'utf16-le')
    const bytes = Uint8Array.from([0xff, 0xfe, ...content])
    expect(decodeText(bytes)).toEqual({ text: 'Türkçe ş ğ ı İ', encoding: 'UTF-16 LE' })
  })

  it('decodes Windows-1254 Turkish characters', () => {
    const bytes = iconv.encode('ş ğ ı İ', 'windows-1254')
    expect(decodeText(bytes)).toEqual({ text: 'ş ğ ı İ', encoding: 'Windows-1254' })
  })
})
