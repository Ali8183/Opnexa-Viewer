import { readFile, stat } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { Decompress } from 'fzstd'
import { PNG } from 'pngjs'
import type { BlendBlockSummary, BlendDocument } from '../shared/types'

const MAX_BLEND_COMPRESSED_BYTES = 32 * 1024 * 1024
const MAX_BLEND_DECOMPRESSED_BYTES = 64 * 1024 * 1024
const MAX_BLEND_BLOCKS = 10_000
const MAX_BLEND_ID_BLOCKS = 2_000

const ID_BLOCK_CODES = new Set([
  'SC',
  'LI',
  'OB',
  'ME',
  'CU',
  'MB',
  'MA',
  'TE',
  'IM',
  'LT',
  'LA',
  'CA',
  'KE',
  'WO',
  'LS',
  'VF',
  'TX',
  'SO',
  'GR',
  'AR',
  'AC',
  'BR',
  'PA',
  'GD',
  'NT',
  'MC',
  'CF',
  'WS',
  'LP',
  'HA'
])

function decompressZstdBounded(input: Buffer): Buffer {
  const chunks: Uint8Array[] = []
  let total = 0
  const stream = new Decompress((chunk) => {
    total += chunk.byteLength
    if (total > MAX_BLEND_DECOMPRESSED_BYTES) {
      throw new RangeError('Sıkıştırılmış Blender dosyası 64 MB bellek sınırını aşıyor.')
    }
    chunks.push(chunk)
  })
  stream.push(input, true)
  return Buffer.concat(chunks)
}

function readUInt32(buf: Buffer, offset: number, littleEndian: boolean): number {
  return littleEndian ? buf.readUInt32LE(offset) : buf.readUInt32BE(offset)
}

function encodeBottomUpRgbaThumbnail(payload: Buffer, littleEndian: boolean): string | null {
  if (payload.length < 8) return null
  const width = readUInt32(payload, 0, littleEndian)
  const height = readUInt32(payload, 4, littleEndian)
  if (width < 1 || height < 1 || width > 512 || height > 512) return null
  const expectedBytes = 8 + width * height * 4
  if (payload.length < expectedBytes) return null

  const png = new PNG({ width, height })
  const srcOffset = 8
  for (let y = 0; y < height; y += 1) {
    const srcRow = (height - 1 - y) * width * 4
    const dstRow = y * width * 4
    payload.copy(png.data, dstRow, srcOffset + srcRow, srcOffset + srcRow + width * 4)
  }
  const pngBytes = PNG.sync.write(png)
  return `data:image/png;base64,${pngBytes.toString('base64')}`
}

function countSdnaStructs(payload: Buffer, littleEndian: boolean): number {
  if (payload.length < 16 || payload.subarray(0, 4).toString('ascii') !== 'SDNA') return 0
  let offset = 4
  const align4 = (value: number): number => (value + 3) & ~3

  if (
    offset + 8 > payload.length ||
    payload.subarray(offset, offset + 4).toString('ascii') !== 'NAME'
  ) {
    return 0
  }
  const nameCount = readUInt32(payload, offset + 4, littleEndian)
  offset += 8
  for (let i = 0; i < nameCount && offset < payload.length; i += 1) {
    const nul = payload.indexOf(0, offset)
    if (nul < 0) return 0
    offset = nul + 1
  }
  offset = align4(offset)

  if (
    offset + 8 > payload.length ||
    payload.subarray(offset, offset + 4).toString('ascii') !== 'TYPE'
  ) {
    return 0
  }
  const typeCount = readUInt32(payload, offset + 4, littleEndian)
  offset += 8
  for (let i = 0; i < typeCount && offset < payload.length; i += 1) {
    const nul = payload.indexOf(0, offset)
    if (nul < 0) return 0
    offset = nul + 1
  }
  offset = align4(offset)

  if (
    offset + 4 > payload.length ||
    payload.subarray(offset, offset + 4).toString('ascii') !== 'TLEN'
  ) {
    return 0
  }
  offset = align4(offset + 4 + typeCount * 2)

  if (
    offset + 8 > payload.length ||
    payload.subarray(offset, offset + 4).toString('ascii') !== 'STRC'
  ) {
    return 0
  }
  return readUInt32(payload, offset + 4, littleEndian)
}

function stripControlChars(text: string, asciiOnly = false): string {
  return [...text]
    .filter((ch) => {
      const code = ch.charCodeAt(0)
      return asciiOnly ? code >= 0x20 && code <= 0x7e : code >= 0x20
    })
    .join('')
}

function extractIdBlockName(payload: Buffer, cleanCode: string, pointerSize: number): string {
  const candidates = [pointerSize * 4 + 8, pointerSize * 3 + 8, pointerSize * 2]
  for (const offset of candidates) {
    if (offset + 3 >= payload.length) continue
    if (payload.subarray(offset, offset + 2).toString('ascii') === cleanCode) {
      const nul = payload.indexOf(0, offset + 2)
      const end =
        nul > offset + 2 ? Math.min(nul, offset + 66) : Math.min(payload.length, offset + 66)
      const name = stripControlChars(payload.subarray(offset + 2, end).toString('utf8'))
      if (name.length > 0) return name
    }
  }
  const searchWindow = payload.subarray(0, Math.min(payload.length, 128))
  const idx = searchWindow.indexOf(cleanCode)
  if (idx >= 0 && idx + 2 < searchWindow.length) {
    const nul = searchWindow.indexOf(0, idx + 2)
    const end = nul > idx + 2 ? nul : searchWindow.length
    const name = stripControlChars(
      searchWindow.subarray(idx + 2, Math.min(end, idx + 66)).toString('utf8'),
      true
    )
    if (name.length > 0) return name
  }
  return '—'
}

export async function openBlendFile(filePath: string): Promise<BlendDocument> {
  const info = await stat(filePath)
  if (info.size > MAX_BLEND_COMPRESSED_BYTES) {
    throw new RangeError('Blender dosyası 32 MB okuma sınırını aşıyor.')
  }

  const raw = await readFile(filePath)
  if (raw.length < 12) {
    throw new Error('Geçersiz Blender (.blend) dosyası: dosya başlığı çok kısa.')
  }

  let data: Buffer = raw
  let compression: BlendDocument['compression'] = 'none'
  try {
    if (raw[0] === 0x1f && raw[1] === 0x8b) {
      compression = 'gzip'
      data = gunzipSync(raw, { maxOutputLength: MAX_BLEND_DECOMPRESSED_BYTES })
    } else if (raw[0] === 0x28 && raw[1] === 0xb5 && raw[2] === 0x2f && raw[3] === 0xfd) {
      compression = 'zstd'
      data = decompressZstdBounded(raw)
    }
  } catch (error) {
    if (error instanceof RangeError) throw error
    throw new Error(
      `Sıkıştırılmış Blender verisi açılamadı: ${error instanceof Error ? error.message : 'bilinmeyen hata'}`,
      { cause: error }
    )
  }

  if (data.length < 12 || data.subarray(0, 7).toString('ascii') !== 'BLENDER') {
    throw new Error('Geçersiz Blender (.blend) başlığı: BLENDER imzası bulunamadı.')
  }

  const pointerToken = String.fromCharCode(data[7])
  const endianToken = String.fromCharCode(data[8])
  const versionDigits = data.subarray(9, 12).toString('ascii')
  if (
    (pointerToken !== '_' && pointerToken !== '-') ||
    (endianToken !== 'v' && endianToken !== 'V') ||
    !/^\d{3}$/.test(versionDigits)
  ) {
    throw new Error('Geçersiz Blender (.blend) sürüm veya işaretçi başlığı.')
  }

  const pointerSize = pointerToken === '-' ? 8 : 4
  const pointerSizeBits: 32 | 64 = pointerToken === '-' ? 64 : 32
  const littleEndian = endianToken === 'v'
  const endianness: 'little' | 'big' = littleEndian ? 'little' : 'big'
  const version = `${Number.parseInt(versionDigits[0], 10)}.${versionDigits.slice(1)}`
  const blockHeaderSize = 16 + pointerSize

  let offset = 12
  let totalBlocks = 0
  let sdnaStructCount = 0
  let thumbnailDataUrl: string | null = null
  const blockCounts: Record<string, number> = {}
  const idBlocks: BlendBlockSummary[] = []
  let truncated = false
  const warnings: string[] = []
  let foundEndb = false

  while (offset + blockHeaderSize <= data.length) {
    if (totalBlocks >= MAX_BLEND_BLOCKS) {
      truncated = true
      warnings.push(`Blok sınırı (${MAX_BLEND_BLOCKS}) nedeniyle geri kalanı kesildi.`)
      break
    }

    const rawCode = data.subarray(offset, offset + 4).toString('ascii')
    const cleanCode = rawCode.replace(/\0+$/, '') || '????'
    const size = readUInt32(data, offset + 4, littleEndian)
    const addrBytes = data.subarray(offset + 8, offset + 8 + pointerSize)
    const addrValue = littleEndian ? Buffer.from(addrBytes).reverse() : addrBytes
    const address = `0x${addrValue.toString('hex')}`
    const count = readUInt32(data, offset + 12 + pointerSize, littleEndian)

    const payloadStart = offset + blockHeaderSize
    const payloadEnd = payloadStart + size
    if (payloadEnd > data.length) {
      truncated = true
      warnings.push('Blok yükü dosya sonunu aştığı için okuma durduruldu.')
      break
    }

    totalBlocks += 1
    blockCounts[cleanCode] = (blockCounts[cleanCode] ?? 0) + 1
    const payload = data.subarray(payloadStart, payloadEnd)

    if (cleanCode === 'TEST' && !thumbnailDataUrl) {
      thumbnailDataUrl = encodeBottomUpRgbaThumbnail(payload, littleEndian)
    } else if (cleanCode === 'DNA1' && sdnaStructCount === 0) {
      sdnaStructCount = countSdnaStructs(payload, littleEndian)
    } else if (ID_BLOCK_CODES.has(cleanCode) && idBlocks.length < MAX_BLEND_ID_BLOCKS) {
      idBlocks.push({
        code: cleanCode,
        name: extractIdBlockName(payload, cleanCode, pointerSize),
        address,
        count,
        size
      })
    } else if (cleanCode === 'ENDB') {
      foundEndb = true
      break
    }

    offset = payloadEnd
  }

  if (totalBlocks === 0) {
    throw new Error('Blender dosyasında geçerli dosya bloğu bulunamadı.')
  }
  if (!foundEndb && !truncated) {
    warnings.push('ENDB sonlandırma bloğu bulunamadı.')
  }

  return {
    kind: 'blend',
    version,
    pointerSizeBits,
    endianness,
    compression,
    thumbnailDataUrl,
    sdnaStructCount,
    totalBlocks,
    blockCounts,
    idBlocks,
    truncated,
    warnings
  }
}
