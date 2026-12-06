import { open } from 'node:fs/promises'
import { extname } from 'node:path'
import { readFileMetadata } from './metadata'
import { runBinaryExecutable } from './tools/run'
import type { CadDocument, CadMetadataEntry, MetadataGroup } from '../shared/types'

const MAX_CAD_TEXT_BYTES = 256 * 1024
const DWG_SENTINEL = Buffer.from([
  0x1f, 0x25, 0x6d, 0x07, 0xd4, 0x36, 0x28, 0x28, 0x9d, 0x57, 0xca, 0x3f, 0x9d, 0x44, 0x10, 0x2b
])

const DWG_VERSIONS: Record<string, string> = {
  AC1006: 'AutoCAD R10',
  AC1009: 'AutoCAD R11 / R12',
  AC1012: 'AutoCAD R13',
  AC1014: 'AutoCAD R14',
  AC1015: 'AutoCAD 2000 / 2000i / 2002',
  AC1018: 'AutoCAD 2004 / 2005 / 2006',
  AC1021: 'AutoCAD 2007 / 2008 / 2009',
  AC1024: 'AutoCAD 2010 / 2011 / 2012',
  AC1027: 'AutoCAD 2013 / 2014 / 2015 / 2016 / 2017',
  AC1032: 'AutoCAD 2018 – 2024'
}

export function mapDwgVersion(code: string): string {
  return DWG_VERSIONS[code] ?? 'Bilinmeyen AutoCAD sürümü'
}

export function extractDwgEmbeddedThumbnail(buffer: Buffer): string | null {
  const sentinelIndex = buffer.indexOf(DWG_SENTINEL)
  if (sentinelIndex >= 0 && sentinelIndex + 24 < buffer.length) {
    const searchRegion = buffer.subarray(
      sentinelIndex + DWG_SENTINEL.length,
      Math.min(buffer.length, sentinelIndex + 256 * 1024)
    )
    const pngIdx = searchRegion.indexOf(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    )
    if (pngIdx >= 0) {
      const iendIdx = searchRegion.indexOf(Buffer.from('IEND'), pngIdx)
      if (iendIdx > pngIdx && iendIdx + 8 <= searchRegion.length) {
        const pngBytes = searchRegion.subarray(pngIdx, iendIdx + 8)
        return `data:image/png;base64,${pngBytes.toString('base64')}`
      }
    }
    const bmpIdx = searchRegion.indexOf(Buffer.from('BM', 'ascii'))
    if (bmpIdx >= 0 && bmpIdx + 14 < searchRegion.length) {
      const bmpSize = searchRegion.readUInt32LE(bmpIdx + 2)
      if (bmpSize > 26 && bmpSize <= 256 * 1024 && bmpIdx + bmpSize <= searchRegion.length) {
        const bmpBytes = searchRegion.subarray(bmpIdx, bmpIdx + bmpSize)
        return `data:image/bmp;base64,${bmpBytes.toString('base64')}`
      }
    }
  }
  return null
}

export function parseDwgHeader(buffer: Buffer): {
  versionCode: string
  versionName: string
  thumbnailDataUrl: string | null
} {
  if (buffer.length < 16) {
    throw new Error('DWG başlığı çok kısa veya bozuk.')
  }
  const versionCode = buffer.subarray(0, 6).toString('ascii')
  if (!/^AC10\d{2}$/.test(versionCode)) {
    throw new Error('Geçerli bir DWG sürüm imzası (AC10xx) bulunamadı.')
  }
  return {
    versionCode,
    versionName: mapDwgVersion(versionCode),
    thumbnailDataUrl: extractDwgEmbeddedThumbnail(buffer)
  }
}

export function parseStepIgesBrepHeader(
  text: string,
  extension: string
): Omit<Extract<CadDocument, { kind: 'cad' }>, 'kind' | 'metadataGroups' | 'thumbnailDataUrl'> {
  const normalized = extension.toLowerCase()

  if (normalized === 'stp' || normalized === 'step') {
    if (!text.includes('ISO-10303-21')) {
      throw new Error('Geçerli STEP (ISO-10303-21) başlığı bulunamadı.')
    }
    const fields: CadMetadataEntry[] = []
    const descMatch = text.match(/FILE_DESCRIPTION\s*\(([\s\S]*?)\)\s*;/i)
    const nameMatch = text.match(/FILE_NAME\s*\(([\s\S]*?)\)\s*;/i)
    const schemaMatch = text.match(/FILE_SCHEMA\s*\(\s*\(([^)]+)\)\s*\)\s*;/i)
    if (schemaMatch) {
      fields.push({ key: 'Şema (FILE_SCHEMA)', value: schemaMatch[1].replace(/['"]/g, '').trim() })
    }
    if (nameMatch) {
      fields.push({
        key: 'Dosya Bilgisi (FILE_NAME)',
        value: nameMatch[1].replace(/\s+/g, ' ').trim()
      })
    }
    if (descMatch) {
      fields.push({
        key: 'Açıklama (FILE_DESCRIPTION)',
        value: descMatch[1].replace(/\s+/g, ' ').trim()
      })
    }
    if (fields.length === 0) {
      throw new Error('STEP HEADER bölümü ayrıştırılamadı.')
    }
    return {
      format: 'STEP',
      version: schemaMatch ? schemaMatch[1].replace(/['"]/g, '').trim() : 'ISO-10303-21',
      notice:
        'STEP 3B katı model geometrisi için isteğe bağlı opencascade.js bileşeni gerekir; yalnızca başlık bilgileri gösteriliyor.',
      fields
    }
  }

  if (normalized === 'igs' || normalized === 'iges') {
    const lines = text.split(/\r?\n/).filter((line) => line.length > 0)
    const startLines = lines.filter((line) => line.length >= 73 && line[72] === 'S')
    const globalLines = lines.filter((line) => line.length >= 73 && line[72] === 'G')
    if (startLines.length === 0 && globalLines.length === 0) {
      throw new Error('Geçerli IGES Start/Global bölümü bulunamadı.')
    }
    const fields: CadMetadataEntry[] = [
      {
        key: 'Start Bölümü',
        value: startLines.map((l) => l.slice(0, 72).trim()).join(' ') || '—'
      },
      {
        key: 'Global Parametreler',
        value: globalLines.map((l) => l.slice(0, 72).trim()).join('') || '—'
      }
    ]
    return {
      format: 'IGES',
      version: 'IGES (Initial Graphics Exchange Specification)',
      notice:
        'IGES 3B model geometrisi için isteğe bağlı opencascade.js bileşeni gerekir; yalnızca başlık bilgileri gösteriliyor.',
      fields
    }
  }

  if (normalized === 'brep') {
    const trimmed = text.trimStart()
    if (!trimmed.startsWith('DBRep_DrawableShape')) {
      throw new Error('Geçerli OpenCASCADE BREP (DBRep_DrawableShape) başlığı bulunamadı.')
    }
    const lines = trimmed.split(/\r?\n/).slice(0, 12)
    return {
      format: 'BREP',
      version: lines[1]?.trim() || 'OpenCASCADE BREP',
      notice:
        'BREP 3B geometri çizimi için isteğe bağlı opencascade.js bileşeni gerekir; yalnızca başlık bilgileri gösteriliyor.',
      fields: lines
        .slice(0, 6)
        .map((line, index) => ({ key: `Başlık Satırı ${index + 1}`, value: line.trim() }))
    }
  }

  throw new TypeError(`Desteklenmeyen CAD başlık uzantısı: ${extension}`)
}

async function tryExtractExifToolThumbnail(
  filePath: string,
  exifToolPath: string
): Promise<string | null> {
  for (const tag of ['-PreviewImage', '-ThumbnailImage']) {
    try {
      const { stdout } = await runBinaryExecutable(exifToolPath, ['-b', tag, filePath], {
        timeoutMs: 10_000,
        maxOutputBytes: 4 * 1024 * 1024
      })
      if (stdout.length > 16) {
        const mime =
          stdout[0] === 0x89 && stdout[1] === 0x50
            ? 'image/png'
            : stdout[0] === 0xff && stdout[1] === 0xd8
              ? 'image/jpeg'
              : 'image/bmp'
        return `data:${mime};base64,${stdout.toString('base64')}`
      }
    } catch {
      // Tag mevcut değilse bir sonrakini dene
    }
  }
  return null
}

export async function openCadFile(
  filePath: string,
  exifToolPath: string | null = null
): Promise<CadDocument> {
  const extension = extname(filePath).slice(1).toLowerCase()

  if (extension === 'dwg') {
    const file = await open(filePath, 'r')
    let buffer: Buffer
    try {
      const { size } = await file.stat()
      const readLen = Math.min(size, 512 * 1024)
      buffer = Buffer.allocUnsafe(readLen)
      const { bytesRead } = await file.read(buffer, 0, readLen, 0)
      buffer = buffer.subarray(0, bytesRead)
    } finally {
      await file.close()
    }

    const header = parseDwgHeader(buffer)
    let metadataGroups: MetadataGroup[] = []
    let thumbnailDataUrl = header.thumbnailDataUrl
    if (exifToolPath) {
      try {
        metadataGroups = await readFileMetadata(filePath, exifToolPath)
      } catch {
        // ExifTool başarısız olursa yalnızca başlık gösterilir
      }
      if (!thumbnailDataUrl) {
        thumbnailDataUrl = await tryExtractExifToolThumbnail(filePath, exifToolPath)
      }
    }

    return {
      kind: 'cad',
      format: 'DWG',
      version: `${header.versionCode} (${header.versionName})`,
      notice:
        'DWG tescilli ikili formatı doğrudan çizilemiyor; tam 2B/3B görüntüleme için harici bir CAD dönüştürücü veya isteğe bağlı bileşen gerekir.',
      fields: [
        { key: 'Sürüm Kodu', value: header.versionCode },
        { key: 'AutoCAD Sürümü', value: header.versionName }
      ],
      metadataGroups,
      thumbnailDataUrl
    }
  }

  const file = await open(filePath, 'r')
  let text: string
  try {
    const { size } = await file.stat()
    const readLen = Math.min(size, MAX_CAD_TEXT_BYTES)
    const buffer = Buffer.allocUnsafe(readLen)
    const { bytesRead } = await file.read(buffer, 0, readLen, 0)
    text = buffer.subarray(0, bytesRead).toString('utf8')
  } finally {
    await file.close()
  }

  const parsed = parseStepIgesBrepHeader(text, extension)
  return {
    kind: 'cad',
    ...parsed,
    metadataGroups: [],
    thumbnailDataUrl: null
  }
}
