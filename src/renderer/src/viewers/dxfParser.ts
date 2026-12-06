import DxfParser from 'dxf-parser'
import type { IDxf } from 'dxf-parser'

export function parseDxfDocument(rawText: string): IDxf {
  if (!rawText || !rawText.includes('SECTION') || !rawText.includes('ENTITIES')) {
    throw new Error('Geçerli DXF SECTION/ENTITIES yapısı bulunamadı.')
  }
  const parser = new DxfParser()
  const parsed = parser.parseSync(rawText)
  if (!parsed || !Array.isArray(parsed.entities) || parsed.entities.length === 0) {
    throw new Error('DXF dosyasında çizilecek varlık bulunamadı.')
  }
  return parsed
}
