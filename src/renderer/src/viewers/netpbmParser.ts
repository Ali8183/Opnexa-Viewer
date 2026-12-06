export interface NetpbmImage {
  magic: 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'P6'
  width: number
  height: number
  maxVal: number
  rgba: Uint8ClampedArray
}

const MAX_NETPBM_DIM = 4096
const MAX_NETPBM_PIXELS = 4096 * 4096

function isWhitespace(byte: number): boolean {
  return byte === 0x20 || byte === 0x09 || byte === 0x0a || byte === 0x0d
}

function readAsciiTokens(
  bytes: Uint8Array,
  tokenCount: number
): { tokens: string[]; dataOffset: number } {
  const tokens: string[] = []
  let i = 0
  while (i < bytes.length && tokens.length < tokenCount) {
    const b = bytes[i]
    if (isWhitespace(b)) {
      i += 1
      continue
    }
    if (b === 0x23) {
      // '#' yorum satırı sonuna kadar atla
      while (i < bytes.length && bytes[i] !== 0x0a && bytes[i] !== 0x0d) {
        i += 1
      }
      continue
    }
    const start = i
    while (i < bytes.length && !isWhitespace(bytes[i]) && bytes[i] !== 0x23) {
      i += 1
    }
    tokens.push(new TextDecoder('ascii').decode(bytes.subarray(start, i)))
  }
  // İkili biçimlerde başlık sonrasında tam olarak 1 boşluk karakteri tüketilir
  if (i < bytes.length && isWhitespace(bytes[i])) {
    if (bytes[i] === 0x0d && bytes[i + 1] === 0x0a) i += 2
    else i += 1
  }
  return { tokens, dataOffset: i }
}

/** P1-P6 Netpbm (.pbm/.pgm/.ppm) tamponunu RGBA piksel dizisine ayrıştırır. */
export function parseNetpbm(bytes: Uint8Array): NetpbmImage {
  if (bytes.length < 7) {
    throw new Error('Netpbm dosyası çok kısa.')
  }
  const magicProbe = new TextDecoder('ascii').decode(bytes.subarray(0, 2))
  if (!/^P[1-6]$/.test(magicProbe)) {
    throw new Error('Geçersiz Netpbm sihirli başlığı (P1-P6 bekleniyordu).')
  }
  const magic = magicProbe as NetpbmImage['magic']
  const needsMaxVal = magic !== 'P1' && magic !== 'P4'
  const headerTokenCount = needsMaxVal ? 4 : 3
  const { tokens, dataOffset } = readAsciiTokens(bytes, headerTokenCount)
  if (tokens.length < headerTokenCount) {
    throw new Error('Eksik Netpbm başlık bilgisi.')
  }

  const width = Number.parseInt(tokens[1], 10)
  const height = Number.parseInt(tokens[2], 10)
  const maxVal = needsMaxVal ? Number.parseInt(tokens[3], 10) : 1
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > MAX_NETPBM_DIM ||
    height > MAX_NETPBM_DIM ||
    width * height > MAX_NETPBM_PIXELS
  ) {
    throw new RangeError('Netpbm boyutları geçersiz veya 4096x4096 sınırını aşıyor.')
  }
  if (!Number.isSafeInteger(maxVal) || maxVal < 1 || maxVal > 65535) {
    throw new RangeError('Netpbm maxval aralığı geçersiz.')
  }

  const pixelCount = width * height
  const rgba = new Uint8ClampedArray(pixelCount * 4)

  if (magic === 'P1' || magic === 'P2' || magic === 'P3') {
    const restText = new TextDecoder('ascii')
      .decode(bytes.subarray(dataOffset))
      .replace(/#[^\r\n]*/g, ' ')
    const values =
      magic === 'P1'
        ? restText.replace(/\s+/g, '').split('')
        : restText.trim().split(/\s+/).filter(Boolean)

    if (magic === 'P1') {
      if (values.length < pixelCount) throw new Error('Eksik P1 piksel verisi.')
      for (let idx = 0; idx < pixelCount; idx += 1) {
        const shade = values[idx] === '1' ? 0 : 255
        rgba[idx * 4] = shade
        rgba[idx * 4 + 1] = shade
        rgba[idx * 4 + 2] = shade
        rgba[idx * 4 + 3] = 255
      }
    } else if (magic === 'P2') {
      if (values.length < pixelCount) throw new Error('Eksik P2 piksel verisi.')
      for (let idx = 0; idx < pixelCount; idx += 1) {
        const val = Math.min(maxVal, Math.max(0, Number.parseInt(values[idx], 10) || 0))
        const shade = Math.round((val / maxVal) * 255)
        rgba[idx * 4] = shade
        rgba[idx * 4 + 1] = shade
        rgba[idx * 4 + 2] = shade
        rgba[idx * 4 + 3] = 255
      }
    } else {
      if (values.length < pixelCount * 3) throw new Error('Eksik P3 piksel verisi.')
      for (let idx = 0; idx < pixelCount; idx += 1) {
        const r = Math.min(maxVal, Math.max(0, Number.parseInt(values[idx * 3], 10) || 0))
        const g = Math.min(maxVal, Math.max(0, Number.parseInt(values[idx * 3 + 1], 10) || 0))
        const b = Math.min(maxVal, Math.max(0, Number.parseInt(values[idx * 3 + 2], 10) || 0))
        rgba[idx * 4] = Math.round((r / maxVal) * 255)
        rgba[idx * 4 + 1] = Math.round((g / maxVal) * 255)
        rgba[idx * 4 + 2] = Math.round((b / maxVal) * 255)
        rgba[idx * 4 + 3] = 255
      }
    }
    return { magic, width, height, maxVal, rgba }
  }

  const payload = bytes.subarray(dataOffset)
  if (magic === 'P4') {
    const rowBytes = Math.ceil(width / 8)
    if (payload.length < rowBytes * height) throw new Error('Eksik P4 ikili piksel verisi.')
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const bit = (payload[y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1
        const shade = bit === 1 ? 0 : 255
        const dst = (y * width + x) * 4
        rgba[dst] = shade
        rgba[dst + 1] = shade
        rgba[dst + 2] = shade
        rgba[dst + 3] = 255
      }
    }
    return { magic, width, height, maxVal, rgba }
  }

  const bytesPerSample = maxVal > 255 ? 2 : 1
  const readSample = (offset: number): number =>
    bytesPerSample === 2 ? (payload[offset] << 8) | payload[offset + 1] : payload[offset]

  if (magic === 'P5') {
    if (payload.length < pixelCount * bytesPerSample) {
      throw new Error('Eksik P5 ikili piksel verisi.')
    }
    for (let idx = 0; idx < pixelCount; idx += 1) {
      const sample = Math.min(maxVal, readSample(idx * bytesPerSample))
      const shade = Math.round((sample / maxVal) * 255)
      rgba[idx * 4] = shade
      rgba[idx * 4 + 1] = shade
      rgba[idx * 4 + 2] = shade
      rgba[idx * 4 + 3] = 255
    }
    return { magic, width, height, maxVal, rgba }
  }

  // P6 RGB
  if (payload.length < pixelCount * 3 * bytesPerSample) {
    throw new Error('Eksik P6 ikili piksel verisi.')
  }
  for (let idx = 0; idx < pixelCount; idx += 1) {
    const base = idx * 3 * bytesPerSample
    const r = Math.min(maxVal, readSample(base))
    const g = Math.min(maxVal, readSample(base + bytesPerSample))
    const b = Math.min(maxVal, readSample(base + bytesPerSample * 2))
    rgba[idx * 4] = Math.round((r / maxVal) * 255)
    rgba[idx * 4 + 1] = Math.round((g / maxVal) * 255)
    rgba[idx * 4 + 2] = Math.round((b / maxVal) * 255)
    rgba[idx * 4 + 3] = 255
  }
  return { magic, width, height, maxVal, rgba }
}
