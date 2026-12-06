import { open } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import { inflateSync } from 'node:zlib'
import dicomParser from 'dicom-parser'
import * as hdf5 from 'jsfive'
import { NetCDFReader } from 'netcdfjs'
import { listZipEntries, readZipEntry } from './archive'
import type {
  DicomImagePreview,
  DicomTagEntry,
  FitsHeaderCard,
  FitsHduInfo,
  FitsImagePreview,
  MatlabVariableSummary,
  NumpyArraySummary,
  ScientificAttribute,
  ScientificDocument,
  ScientificTreeNode
} from '../shared/types'

const MAX_SCIENTIFIC_BYTES = 64 * 1024 * 1024
const MAX_TREE_NODES = 500
const MAX_PREVIEW_VALUES = 100
const MAX_FITS_HDUS = 32
const MAX_FITS_PREVIEW_DIM = 512
const MAX_DICOM_TAGS = 1000
const MAX_DICOM_PREVIEW_DIM = 1024
const MAX_MAT_INFLATE_BYTES = 16 * 1024 * 1024

const HDF5_MAGIC = Buffer.from([0x89, 0x48, 0x44, 0x46, 0x0d, 0x0a, 0x1a, 0x0a])

const DICOM_TAG_NAMES: Record<string, string> = {
  x00080005: 'SpecificCharacterSet',
  x00080016: 'SOPClassUID',
  x00080018: 'SOPInstanceUID',
  x00080020: 'StudyDate',
  x00080030: 'StudyTime',
  x00080050: 'AccessionNumber',
  x00080060: 'Modality',
  x00080070: 'Manufacturer',
  x00080080: 'InstitutionName',
  x00081030: 'StudyDescription',
  x0008103e: 'SeriesDescription',
  x00100010: 'PatientName',
  x00100020: 'PatientID',
  x00100030: 'PatientBirthDate',
  x00100040: 'PatientSex',
  x00101000: 'OtherPatientIDs',
  x00101001: 'OtherPatientNames',
  x00101040: 'PatientAddress',
  x001021b0: 'AdditionalPatientHistory',
  x0020000d: 'StudyInstanceUID',
  x0020000e: 'SeriesInstanceUID',
  x00200011: 'SeriesNumber',
  x00200013: 'InstanceNumber',
  x00280002: 'SamplesPerPixel',
  x00280004: 'PhotometricInterpretation',
  x00280010: 'Rows',
  x00280011: 'Columns',
  x00280100: 'BitsAllocated',
  x00280101: 'BitsStored',
  x00280102: 'HighBit',
  x00280103: 'PixelRepresentation',
  x7fe00010: 'PixelData'
}

const SENSITIVE_DICOM_TAGS = new Set([
  'x00100010',
  'x00100020',
  'x00100030',
  'x00100040',
  'x00101000',
  'x00101001',
  'x00101040',
  'x001021b0'
])

function formatScalarPreview(value: unknown): string | number | boolean | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'boolean') return value
  if (typeof value === 'number')
    return Number.isFinite(value) ? Number(value.toFixed(6)) : String(value)
  if (typeof value === 'bigint') return value.toString()
  if (typeof value === 'string') return value.slice(0, 120)
  return String(value).slice(0, 120)
}

function collectPreviewArray(
  raw: unknown,
  limit = MAX_PREVIEW_VALUES
): Array<string | number | boolean | null> {
  if (raw === null || raw === undefined) return []
  if (Array.isArray(raw) || ArrayBuffer.isView(raw)) {
    const out: Array<string | number | boolean | null> = []
    const len = (raw as ArrayLike<unknown>).length
    const count = Math.min(len, limit)
    for (let i = 0; i < count; i += 1) {
      out.push(formatScalarPreview((raw as ArrayLike<unknown>)[i]))
    }
    return out
  }
  return [formatScalarPreview(raw)]
}

function attrsToList(attrs: Record<string, unknown> | undefined): ScientificAttribute[] {
  if (!attrs || typeof attrs !== 'object') return []
  return Object.entries(attrs)
    .slice(0, 64)
    .map(([name, value]) => ({
      name,
      value: Array.isArray(value) ? value.slice(0, 16).map(String).join(', ') : String(value ?? '')
    }))
}

function collectHdf5Nodes(file: hdf5.File): {
  nodes: ScientificTreeNode[]
  truncated: boolean
  globalAttributes: ScientificAttribute[]
} {
  const nodes: ScientificTreeNode[] = []
  let truncated = false
  const globalAttributes = attrsToList(file.attrs)

  const walkGroup = (group: hdf5.Group, prefix: string, depth: number): void => {
    if (depth > 16 || truncated) return
    let keys: string[]
    try {
      keys = group.keys
    } catch {
      return
    }
    for (const key of keys) {
      if (nodes.length >= MAX_TREE_NODES) {
        truncated = true
        return
      }
      const fullPath = prefix === '/' ? `/${key}` : `${prefix}/${key}`
      let item: hdf5.Group | hdf5.Dataset
      try {
        item = group.get(key)
      } catch {
        continue
      }
      if (item instanceof hdf5.Dataset) {
        let previewValues: Array<string | number | boolean | null> = []
        const shape = Array.isArray(item.shape) ? item.shape : []
        const total = shape.length > 0 ? shape.reduce((acc, dim) => acc * Math.max(0, dim), 1) : 1
        if (total > 0 && total <= 1_000_000) {
          try {
            previewValues = collectPreviewArray(item.value, MAX_PREVIEW_VALUES)
          } catch {
            previewValues = []
          }
        }
        nodes.push({
          path: fullPath,
          name: key,
          nodeType: 'dataset',
          shape,
          dtype: item.dtype ? String(item.dtype) : null,
          attributes: attrsToList(item.attrs),
          previewValues,
          totalValues: total
        })
      } else if (item instanceof hdf5.Group) {
        nodes.push({
          path: fullPath,
          name: key,
          nodeType: 'group',
          shape: [],
          dtype: null,
          attributes: attrsToList(item.attrs),
          previewValues: []
        })
        walkGroup(item, fullPath, depth + 1)
      }
    }
  }

  walkGroup(file, '/', 0)
  return { nodes, truncated, globalAttributes }
}

export function parseHdf5Buffer(buf: Buffer, filename = 'data.h5'): ScientificDocument {
  if (buf.length < 8 || !buf.subarray(0, 8).equals(HDF5_MAGIC)) {
    throw new Error('Geçerli HDF5 süperblok imzası bulunamadı.')
  }
  try {
    const ab = Uint8Array.from(buf).buffer
    const file = new hdf5.File(ab, filename)
    const { nodes, truncated, globalAttributes } = collectHdf5Nodes(file)
    return {
      kind: 'scientific',
      format: 'HDF5',
      version: 'HDF5',
      nodes,
      truncated,
      globalAttributes
    }
  } catch (error) {
    throw error instanceof Error
      ? error
      : new Error(`HDF5 dosyası ayrıştırılamadı: ${String(error)}`)
  }
}

export function parseNetcdfBuffer(buf: Buffer): ScientificDocument {
  if (buf.length < 4 || buf.subarray(0, 3).toString('ascii') !== 'CDF') {
    throw new Error('Geçerli NetCDF (CDF) başlığı bulunamadı.')
  }
  const reader = new NetCDFReader(buf)
  const dims = reader.dimensions
  const nodes: ScientificTreeNode[] = []
  let truncated = false

  for (const variable of reader.variables) {
    if (nodes.length >= MAX_TREE_NODES) {
      truncated = true
      break
    }
    const shape = variable.dimensions.map((dimIndex) => dims[dimIndex]?.size ?? 0)
    let previewValues: Array<string | number | boolean | null>
    try {
      const data = reader.getDataVariable(variable.name)
      previewValues = collectPreviewArray(data, MAX_PREVIEW_VALUES)
    } catch {
      previewValues = []
    }
    nodes.push({
      path: `/${variable.name}`,
      name: variable.name,
      nodeType: 'variable',
      shape,
      dtype: variable.type,
      attributes: (variable.attributes as Array<{ name: string; value: unknown }>).map((a) => ({
        name: a.name,
        value: String(a.value ?? '')
      })),
      previewValues,
      totalValues: shape.reduce((acc, dim) => acc * Math.max(1, dim), 1)
    })
  }

  return {
    kind: 'scientific',
    format: 'NetCDF',
    version: reader.version,
    nodes,
    truncated,
    globalAttributes: reader.globalAttributes.map((attr) => ({
      name: attr.name,
      value: String(attr.value ?? '')
    }))
  }
}

function parseFitsCard(card: string): FitsHeaderCard | null {
  const key = card.slice(0, 8).trim()
  if (!key || key === 'END') return null
  if (card[8] !== '=' || card[9] !== ' ') {
    return { key, value: card.slice(8).trim(), comment: '' }
  }
  const rest = card.slice(10)
  const slashIndex = rest.indexOf('/')
  const valuePart = (slashIndex >= 0 ? rest.slice(0, slashIndex) : rest)
    .trim()
    .replace(/^'|'$/g, '')
    .trim()
  const commentPart = slashIndex >= 0 ? rest.slice(slashIndex + 1).trim() : ''
  return { key, value: valuePart, comment: commentPart }
}

function readFitsPixel(buf: Buffer, offset: number, bitpix: number): number {
  if (bitpix === 8) return buf.readUInt8(offset)
  if (bitpix === 16) return buf.readInt16BE(offset)
  if (bitpix === 32) return buf.readInt32BE(offset)
  if (bitpix === -32) return buf.readFloatBE(offset)
  if (bitpix === -64) return buf.readDoubleBE(offset)
  return 0
}

export function parseFitsBuffer(buf: Buffer): ScientificDocument {
  if (buf.length < 2880 || !buf.subarray(0, 80).toString('ascii').startsWith('SIMPLE  =')) {
    throw new Error('Geçerli FITS (SIMPLE =) başlığı bulunamadı.')
  }

  const hdus: FitsHduInfo[] = []
  let image: FitsImagePreview | null = null
  let truncated = false
  let offset = 0

  while (offset + 2880 <= buf.length && hdus.length < MAX_FITS_HDUS) {
    const cards: FitsHeaderCard[] = []
    let foundEnd = false
    let headerBlocks = 0

    while (offset + (headerBlocks + 1) * 2880 <= buf.length && headerBlocks < 64) {
      const block = buf.subarray(offset + headerBlocks * 2880, offset + (headerBlocks + 1) * 2880)
      headerBlocks += 1
      for (let c = 0; c < 36; c += 1) {
        const cardStr = block.subarray(c * 80, (c + 1) * 80).toString('ascii')
        if (cardStr.slice(0, 8).trim() === 'END') {
          foundEnd = true
          break
        }
        const parsedCard = parseFitsCard(cardStr)
        if (parsedCard && cards.length < 500) cards.push(parsedCard)
      }
      if (foundEnd) break
    }

    if (!foundEnd) break

    const getNum = (k: string): number | null => {
      const card = cards.find((c) => c.key === k)
      if (!card) return null
      const num = Number(card.value)
      return Number.isFinite(num) ? num : null
    }
    const bitpix = getNum('BITPIX')
    const naxisCount = getNum('NAXIS') ?? 0
    const naxis: number[] = []
    for (let axis = 1; axis <= Math.min(naxisCount, 8); axis += 1) {
      const dim = getNum(`NAXIS${axis}`)
      if (dim !== null) naxis.push(dim)
    }

    const extName = cards.find((c) => c.key === 'EXTNAME')?.value
    hdus.push({
      index: hdus.length,
      name: extName || (hdus.length === 0 ? 'Primary HDU' : `HDU #${hdus.length}`),
      bitpix,
      naxis,
      cards
    })

    const dataStart = offset + headerBlocks * 2880
    const bytesPerPixel = bitpix ? Math.abs(bitpix) / 8 : 0
    const elementCount = naxis.length > 0 ? naxis.reduce((a, b) => a * b, 1) : 0
    const dataBytes = elementCount * bytesPerPixel

    if (
      !image &&
      bitpix &&
      [8, 16, 32, -32, -64].includes(bitpix) &&
      naxis.length >= 2 &&
      naxis[0] > 0 &&
      naxis[1] > 0
    ) {
      const srcW = naxis[0]
      const srcH = naxis[1]
      const bscale = getNum('BSCALE') ?? 1
      const bzero = getNum('BZERO') ?? 0
      const stepX = Math.max(1, Math.ceil(srcW / MAX_FITS_PREVIEW_DIM))
      const stepY = Math.max(1, Math.ceil(srcH / MAX_FITS_PREVIEW_DIM))
      const outW = Math.ceil(srcW / stepX)
      const outH = Math.ceil(srcH / stepY)
      const data: number[] = []
      const finiteSamples: number[] = []
      let min = Infinity
      let max = -Infinity

      for (let y = 0; y < srcH; y += stepY) {
        for (let x = 0; x < srcW; x += stepX) {
          const pixelOffset = dataStart + (y * srcW + x) * bytesPerPixel
          if (pixelOffset + bytesPerPixel > buf.length) {
            data.push(0)
            continue
          }
          const rawVal = readFitsPixel(buf, pixelOffset, bitpix)
          const val = Number.isFinite(rawVal) ? rawVal * bscale + bzero : 0
          data.push(val)
          if (Number.isFinite(val)) {
            if (val < min) min = val
            if (val > max) max = val
            finiteSamples.push(val)
          }
        }
      }

      if (finiteSamples.length > 0) {
        finiteSamples.sort((a, b) => a - b)
        const zMin = finiteSamples[Math.floor(finiteSamples.length * 0.02)] ?? min
        const zMax = finiteSamples[Math.floor(finiteSamples.length * 0.98)] ?? max
        image = {
          width: outW,
          height: outH,
          min,
          max,
          zMin: zMax > zMin ? zMin : min,
          zMax: zMax > zMin ? zMax : max,
          data
        }
      }
    }

    const paddedDataBlocks = Math.ceil(dataBytes / 2880) * 2880
    offset = dataStart + paddedDataBlocks
    if (hdus.length >= MAX_FITS_HDUS && offset < buf.length) {
      truncated = true
    }
  }

  return {
    kind: 'scientific',
    format: 'FITS',
    hdus,
    image,
    truncated
  }
}

export function parseDicomBuffer(buf: Buffer): ScientificDocument {
  if (buf.length < 132 || buf.subarray(128, 132).toString('ascii') !== 'DICM') {
    throw new Error('Geçerli DICOM (DICM) ön eki bulunamadı.')
  }

  const byteArray = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
  const dataSet = dicomParser.parseDicom(byteArray)
  const tags: DicomTagEntry[] = []
  let truncated = false
  let hasSensitiveTags = false

  for (const [tag, element] of Object.entries(dataSet.elements)) {
    if (tags.length >= MAX_DICOM_TAGS) {
      truncated = true
      break
    }
    const sensitive = SENSITIVE_DICOM_TAGS.has(tag)
    if (sensitive) hasSensitiveTags = true

    let rawValue: string
    if (tag === 'x7fe00010') {
      rawValue = `[Piksel Verisi: ${element.length.toLocaleString()} bayt]`
    } else if (
      element.vr === 'US' ||
      element.vr === 'SS' ||
      element.vr === 'UL' ||
      element.vr === 'SL'
    ) {
      const val =
        element.vr === 'US'
          ? dataSet.uint16(tag)
          : element.vr === 'SS'
            ? dataSet.int16(tag)
            : element.vr === 'UL'
              ? dataSet.uint32(tag)
              : dataSet.int32(tag)
      rawValue = val !== undefined ? String(val) : ''
    } else if (element.vr === 'OB' || element.vr === 'OW' || element.vr === 'UN') {
      rawValue = `[İkili ${element.length} bayt]`
    } else {
      rawValue = (dataSet.string(tag) ?? '').replace(/\0/g, '').trim()
    }

    tags.push({
      tag,
      vr: element.vr ?? '—',
      name: DICOM_TAG_NAMES[tag] ?? tag,
      value: sensitive ? '[GİZLİ — hasta verisi]' : rawValue,
      ...(sensitive ? { unmaskedValue: rawValue || '—' } : {}),
      sensitive
    })
  }

  let image: DicomImagePreview | null = null
  const pixelEl = dataSet.elements['x7fe00010']
  const rows = dataSet.uint16('x00280010') ?? 0
  const cols = dataSet.uint16('x00280011') ?? 0
  const bitsAllocated = dataSet.uint16('x00280100') ?? 8
  const samplesPerPixel = dataSet.uint16('x00280002') ?? 1

  if (
    pixelEl &&
    !pixelEl.encapsulatedPixelData &&
    rows > 0 &&
    cols > 0 &&
    (bitsAllocated === 8 || bitsAllocated === 16) &&
    (samplesPerPixel === 1 || samplesPerPixel === 3)
  ) {
    const stepX = Math.max(1, Math.ceil(cols / MAX_DICOM_PREVIEW_DIM))
    const stepY = Math.max(1, Math.ceil(rows / MAX_DICOM_PREVIEW_DIM))
    const outW = Math.ceil(cols / stepX)
    const outH = Math.ceil(rows / stepY)
    const bytesPerSample = bitsAllocated / 8
    const outPixels = new Uint8Array(outW * outH * samplesPerPixel)

    let minVal = Infinity
    let maxVal = -Infinity
    if (bitsAllocated === 16 && samplesPerPixel === 1) {
      for (let y = 0; y < rows; y += stepY) {
        for (let x = 0; x < cols; x += stepX) {
          const pOff = pixelEl.dataOffset + (y * cols + x) * 2
          if (pOff + 2 <= buf.length) {
            const v = buf.readUInt16LE(pOff)
            if (v < minVal) minVal = v
            if (v > maxVal) maxVal = v
          }
        }
      }
    }

    const span = maxVal > minVal ? maxVal - minVal : 1
    let dst = 0
    for (let y = 0; y < rows; y += stepY) {
      for (let x = 0; x < cols; x += stepX) {
        for (let c = 0; c < samplesPerPixel; c += 1) {
          const pOff = pixelEl.dataOffset + ((y * cols + x) * samplesPerPixel + c) * bytesPerSample
          if (pOff + bytesPerSample > buf.length) {
            outPixels[dst++] = 0
          } else if (bitsAllocated === 8) {
            outPixels[dst++] = buf[pOff]
          } else {
            const v = buf.readUInt16LE(pOff)
            outPixels[dst++] = Math.round(((v - minVal) / span) * 255)
          }
        }
      }
    }

    image = {
      width: outW,
      height: outH,
      samplesPerPixel,
      pixels: outPixels
    }
  }

  return {
    kind: 'scientific',
    format: 'DICOM',
    tags,
    truncated,
    hasSensitiveTags,
    image
  }
}

function readNumpyElement(buf: Buffer, offset: number, dtype: string): number | boolean | null {
  if (dtype === '|b1') return buf[offset] !== 0
  if (dtype === '<i1' || dtype === '|i1') return buf.readInt8(offset)
  if (dtype === '<u1' || dtype === '|u1') return buf.readUInt8(offset)
  if (dtype === '<i2') return buf.readInt16LE(offset)
  if (dtype === '>i2') return buf.readInt16BE(offset)
  if (dtype === '<u2') return buf.readUInt16LE(offset)
  if (dtype === '>u2') return buf.readUInt16BE(offset)
  if (dtype === '<i4') return buf.readInt32LE(offset)
  if (dtype === '>i4') return buf.readInt32BE(offset)
  if (dtype === '<u4') return buf.readUInt32LE(offset)
  if (dtype === '>u4') return buf.readUInt32BE(offset)
  if (dtype === '<f4') return Number(buf.readFloatLE(offset).toFixed(6))
  if (dtype === '>f4') return Number(buf.readFloatBE(offset).toFixed(6))
  if (dtype === '<f8') return Number(buf.readDoubleLE(offset).toFixed(6))
  if (dtype === '>f8') return Number(buf.readDoubleBE(offset).toFixed(6))
  return null
}

function getNumpyElementSize(dtype: string): number {
  const match = /^([<>|=])([biuf])(\d+)$/.exec(dtype)
  if (!match) return 0
  return Number.parseInt(match[3], 10)
}

export function parseNpyBuffer(buf: Buffer, arrayName = 'array'): NumpyArraySummary {
  if (buf.length < 10 || buf[0] !== 0x93 || buf.subarray(1, 6).toString('ascii') !== 'NUMPY') {
    throw new Error('Geçerli NumPy (.npy) imzası bulunamadı.')
  }

  const major = buf[6]
  let headerLength: number
  let headerOffset: number
  if (major === 1) {
    headerLength = buf.readUInt16LE(8)
    headerOffset = 10
  } else if (major === 2 || major === 3) {
    if (buf.length < 12) throw new Error('NumPy v2/v3 başlığı eksik.')
    headerLength = buf.readUInt32LE(8)
    headerOffset = 12
  } else {
    throw new Error(`Desteklenmeyen NumPy sürümü: ${major}`)
  }

  if (headerLength > 1024 * 1024 || headerOffset + headerLength > buf.length) {
    throw new Error('NumPy başlık boyutu dosya sınırlarını aşıyor.')
  }

  const headerText = buf
    .subarray(headerOffset, headerOffset + headerLength)
    .toString('utf8')
    .trim()
  const descr = headerText.match(/'descr'\s*:\s*'([^']+)'/)?.[1] ?? 'unknown'
  const fortranOrder = /'fortran_order'\s*:\s*True/.test(headerText)
  const shapeText = headerText.match(/'shape'\s*:\s*\(([^)]*)\)/)?.[1] ?? ''
  const shape = shapeText
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => Number.parseInt(part, 10))
    .filter((n) => Number.isFinite(n) && n >= 0)

  const totalElements = shape.length === 0 ? 1 : shape.reduce((a, b) => a * b, 1)
  if (descr.includes('O')) {
    return {
      name: arrayName,
      dtype: descr,
      shape,
      fortranOrder,
      previewValues: [],
      totalElements,
      warning:
        'Object (O) dtype gömülü Pickle verisi içerebileceğinden güvenlik nedeniyle yüklenmedi.'
    }
  }

  const itemSize = getNumpyElementSize(descr)
  const dataOffset = headerOffset + headerLength
  const previewValues: Array<string | number | boolean | null> = []
  if (itemSize > 0) {
    const count = Math.min(totalElements, MAX_PREVIEW_VALUES)
    for (let i = 0; i < count; i += 1) {
      const off = dataOffset + i * itemSize
      if (off + itemSize > buf.length) break
      previewValues.push(readNumpyElement(buf, off, descr))
    }
  }

  return {
    name: arrayName,
    dtype: descr,
    shape,
    fortranOrder,
    previewValues,
    totalElements
  }
}

async function parseNpzFile(filePath: string): Promise<ScientificDocument> {
  const listing = await listZipEntries(filePath, 100)
  const arrays: NumpyArraySummary[] = []
  let truncated = listing.truncated

  const npyEntries = listing.entries.filter((e) => !e.isDirectory && e.name.endsWith('.npy'))
  for (const entry of npyEntries.slice(0, 32)) {
    const bytes = await readZipEntry(filePath, entry.name, 16 * 1024 * 1024)
    arrays.push(parseNpyBuffer(Buffer.from(bytes), entry.name))
  }
  if (npyEntries.length > 32) truncated = true

  return {
    kind: 'scientific',
    format: 'NumPy',
    arrays,
    truncated
  }
}

const MAT_CLASS_NAMES: Record<number, string> = {
  1: 'cell',
  2: 'struct',
  3: 'object',
  4: 'char',
  5: 'sparse',
  6: 'double',
  7: 'single',
  8: 'int8',
  9: 'uint8',
  10: 'int16',
  11: 'uint16',
  12: 'int32',
  13: 'uint32',
  14: 'int64',
  15: 'uint64'
}

function parseMat5MatrixElement(buf: Buffer, isLe: boolean): MatlabVariableSummary | null {
  const readU32 = (off: number): number => (isLe ? buf.readUInt32LE(off) : buf.readUInt32BE(off))
  const readI32 = (off: number): number => (isLe ? buf.readInt32LE(off) : buf.readInt32BE(off))
  const readTag = (
    off: number
  ): { type: number; bytes: number; dataStart: number; next: number } | null => {
    if (off + 4 > buf.length) return null
    const upper = isLe ? buf.readUInt16LE(off + 2) : buf.readUInt16BE(off)
    if (upper !== 0) {
      // Küçük veri elemanı (4 bayt başlık + en fazla 4 bayt veri)
      const type = isLe ? buf.readUInt16LE(off) : buf.readUInt16BE(off + 2)
      const bytes = upper
      return { type, bytes, dataStart: off + 4, next: off + 8 }
    }
    if (off + 8 > buf.length) return null
    const type = readU32(off)
    const bytes = readU32(off + 4)
    const padded = Math.ceil(bytes / 8) * 8
    return { type, bytes, dataStart: off + 8, next: off + 8 + padded }
  }

  let cursor = 0
  const flagsTag = readTag(cursor)
  if (!flagsTag || flagsTag.dataStart + 4 > buf.length) return null
  const flagsVal = readU32(flagsTag.dataStart)
  const matClass = flagsVal & 0xff
  cursor = flagsTag.next

  const dimsTag = readTag(cursor)
  if (!dimsTag) return null
  const dimensions: number[] = []
  for (let i = 0; i + 4 <= dimsTag.bytes && dimsTag.dataStart + i + 4 <= buf.length; i += 4) {
    dimensions.push(readI32(dimsTag.dataStart + i))
  }
  cursor = dimsTag.next

  const nameTag = readTag(cursor)
  if (!nameTag) return null
  const nameEnd = Math.min(buf.length, nameTag.dataStart + nameTag.bytes)
  const name =
    buf.subarray(nameTag.dataStart, nameEnd).toString('utf8').replace(/\0+$/g, '') || '(isimsiz)'
  cursor = nameTag.next

  const previewValues: Array<string | number | boolean | null> = []
  if (matClass >= 6 && matClass <= 13 && cursor < buf.length) {
    const dataTag = readTag(cursor)
    if (dataTag && dataTag.dataStart < buf.length) {
      const slice = buf.subarray(
        dataTag.dataStart,
        Math.min(buf.length, dataTag.dataStart + dataTag.bytes)
      )
      if (dataTag.type === 9) {
        for (let i = 0; i + 8 <= slice.length && previewValues.length < 20; i += 8) {
          previewValues.push(
            Number((isLe ? slice.readDoubleLE(i) : slice.readDoubleBE(i)).toFixed(6))
          )
        }
      } else if (dataTag.type === 7) {
        for (let i = 0; i + 4 <= slice.length && previewValues.length < 20; i += 4) {
          previewValues.push(
            Number((isLe ? slice.readFloatLE(i) : slice.readFloatBE(i)).toFixed(6))
          )
        }
      } else if (dataTag.type === 5) {
        for (let i = 0; i + 4 <= slice.length && previewValues.length < 20; i += 4) {
          previewValues.push(isLe ? slice.readInt32LE(i) : slice.readInt32BE(i))
        }
      }
    }
  }

  return {
    name,
    className: MAT_CLASS_NAMES[matClass] ?? `class_${matClass}`,
    dimensions,
    previewValues
  }
}

export function parseMatlabBuffer(buf: Buffer, filename = 'data.mat'): ScientificDocument {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(HDF5_MAGIC)) {
    const hdf5Doc = parseHdf5Buffer(buf, filename)
    if (hdf5Doc.kind !== 'scientific' || hdf5Doc.format !== 'HDF5') {
      throw new Error('MATLAB v7.3 HDF5 ayrıştırılamadı.')
    }
    return {
      kind: 'scientific',
      format: 'MATLAB',
      version: 'v7.3 (HDF5)',
      description: 'MATLAB v7.3 (HDF5 tabanlı)',
      variables: hdf5Doc.nodes
        .filter((n) => n.nodeType === 'dataset')
        .map((n) => ({
          name: n.path,
          className: n.dtype ?? 'dataset',
          dimensions: n.shape,
          previewValues: n.previewValues.slice(0, 20)
        })),
      hdf5Nodes: hdf5Doc.nodes,
      truncated: hdf5Doc.truncated
    }
  }

  if (buf.length < 128) {
    throw new Error('MATLAB MAT-file başlığı çok kısa.')
  }
  const description = buf.subarray(0, 116).toString('ascii').replace(/\0+$/g, '').trim()
  if (!description.includes('MATLAB')) {
    throw new Error('Geçerli MATLAB 5.0/7.3 başlığı bulunamadı.')
  }

  const endianChars = buf.subarray(126, 128).toString('ascii')
  const isLe = endianChars === 'IM'
  const readU32 = (off: number): number => (isLe ? buf.readUInt32LE(off) : buf.readUInt32BE(off))
  const variables: MatlabVariableSummary[] = []
  let truncated = false

  let cursor = 128
  while (cursor + 8 <= buf.length && variables.length < 500) {
    const dataType = readU32(cursor)
    const numBytes = readU32(cursor + 4)
    const payloadStart = cursor + 8
    if (numBytes === 0 || payloadStart + numBytes > buf.length) break
    const payload = buf.subarray(payloadStart, payloadStart + numBytes)

    if (dataType === 14) {
      const variable = parseMat5MatrixElement(payload, isLe)
      if (variable) variables.push(variable)
    } else if (dataType === 15) {
      try {
        const inflated = inflateSync(payload, { maxOutputLength: MAX_MAT_INFLATE_BYTES })
        if (inflated.length >= 8) {
          const innerType = isLe ? inflated.readUInt32LE(0) : inflated.readUInt32BE(0)
          const innerLen = isLe ? inflated.readUInt32LE(4) : inflated.readUInt32BE(4)
          if (innerType === 14 && 8 + innerLen <= inflated.length) {
            const variable = parseMat5MatrixElement(inflated.subarray(8, 8 + innerLen), isLe)
            if (variable) variables.push(variable)
          }
        }
      } catch {
        // Sıkıştırılmış eleman bozuk veya sınırı aşıyorsa atla
      }
    }

    const padded = dataType === 15 ? numBytes : Math.ceil(numBytes / 8) * 8
    cursor = payloadStart + padded
    if (variables.length >= 500 && cursor < buf.length) truncated = true
  }

  return {
    kind: 'scientific',
    format: 'MATLAB',
    version: 'v5',
    description,
    variables,
    truncated
  }
}

export async function openScientificFile(filePath: string): Promise<ScientificDocument> {
  const extension = extname(filePath).slice(1).toLowerCase()

  if (extension === 'pkl' || extension === 'pickle') {
    return {
      kind: 'scientific',
      format: 'Pickle',
      blocked: true,
      blockReason:
        'Python Pickle dosyaları rastgele kod çalıştırma riski taşıdığı için güvenlik nedeniyle yüklenmez. Ham içeriği Analiz (Hex) görünümünde inceleyebilirsiniz.'
    }
  }

  if (extension === 'npz') {
    return parseNpzFile(filePath)
  }

  const file = await open(filePath, 'r')
  let buf: Buffer
  try {
    const { size } = await file.stat()
    if (size > MAX_SCIENTIFIC_BYTES) {
      throw new RangeError('Bilimsel veri dosyası 64 MB önizleme sınırını aşıyor.')
    }
    buf = Buffer.allocUnsafe(size)
    const { bytesRead } = await file.read(buf, 0, size, 0)
    buf = buf.subarray(0, bytesRead)
  } finally {
    await file.close()
  }

  if (extension === 'mat') {
    return parseMatlabBuffer(buf, basename(filePath))
  }
  if (extension === 'npy') {
    return {
      kind: 'scientific',
      format: 'NumPy',
      arrays: [parseNpyBuffer(buf, basename(filePath))],
      truncated: false
    }
  }
  if (extension === 'fits' || extension === 'fit' || extension === 'fts') {
    return parseFitsBuffer(buf)
  }
  if (extension === 'dcm' || extension === 'dicom') {
    return parseDicomBuffer(buf)
  }

  // HDF5 veya NetCDF (magic bytes ile öncelik)
  if (buf.length >= 8 && buf.subarray(0, 8).equals(HDF5_MAGIC)) {
    return parseHdf5Buffer(buf, basename(filePath))
  }
  if (buf.length >= 4 && buf.subarray(0, 3).toString('ascii') === 'CDF') {
    return parseNetcdfBuffer(buf)
  }

  if (extension === 'h5' || extension === 'hdf5' || extension === 'hdf') {
    return parseHdf5Buffer(buf, basename(filePath))
  }
  if (extension === 'nc' || extension === 'cdf') {
    return parseNetcdfBuffer(buf)
  }

  throw new Error('Desteklenen bilimsel veri biçimi ayrıştırılamadı.')
}
