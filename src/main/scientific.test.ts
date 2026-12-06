import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { zipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  openScientificFile,
  parseDicomBuffer,
  parseFitsBuffer,
  parseHdf5Buffer,
  parseMatlabBuffer,
  parseNetcdfBuffer,
  parseNpyBuffer
} from './scientific'

function createMinimalHdf5V2(): Buffer {
  // Superblock v2 (48B) -> Root Group Object Header v2 ('OHDR') at offset 48
  // Root Group contains 1 Link message ('val' -> Dataset OHDR at offset 96)
  // Dataset OHDR at offset 96 has Dataspace ([3]) + Datatype (<f4) + Data Layout (contiguous at offset 200)
  const buf = Buffer.alloc(240, 0)
  // Superblock v2
  buf.set([0x89, 0x48, 0x44, 0x46, 0x0d, 0x0a, 0x1a, 0x0a], 0)
  buf[8] = 2 // version 2
  buf[9] = 8 // offset_size
  buf[10] = 8 // length_size
  buf[11] = 0 // consistency flags
  buf.writeBigUInt64LE(0n, 12) // base_address
  buf.writeBigUInt64LE(0xffffffffffffffffn, 20) // superblock_extension_address
  buf.writeBigUInt64LE(240n, 28) // end_of_file_address
  buf.writeBigUInt64LE(48n, 36) // root_group_address

  // Link message payload (type=6): version(1)=1, flags(1)=0, name_len(1)=3, name='val', addr(8)=96 -> 14 bytes
  const linkMsg = Buffer.alloc(14, 0)
  linkMsg[0] = 1
  linkMsg[1] = 0
  linkMsg[2] = 3
  linkMsg.write('val', 3, 'ascii')
  linkMsg.writeBigUInt64LE(96n, 6)

  // Root OHDR at 48: 'OHDR'(4), ver(1)=2, flags(1)=0 (chunk0 size 1 byte), chunk0_size(1)=18
  // Message info v2: type(1)=6, size(2)=14, flags(1)=0 -> 4 bytes + 14 bytes = 18 bytes
  buf.write('OHDR', 48, 'ascii')
  buf[52] = 2
  buf[53] = 0
  buf[54] = 18
  buf[55] = 6 // LINK_MSG_TYPE
  buf.writeUInt16LE(14, 56)
  buf[58] = 0
  linkMsg.copy(buf, 59)

  // Dataset OHDR at 96:
  // Msg 1: Dataspace (type=1), ver=2, ndims=1, flags=0, type=1 -> [2, 1, 0, 1, 3(8B)] = 12 bytes + 4B header
  const dsSpace = Buffer.alloc(12, 0)
  dsSpace[0] = 2
  dsSpace[1] = 1
  dsSpace[2] = 0
  dsSpace[3] = 1
  dsSpace.writeBigUInt64LE(3n, 4)

  // Msg 2: Datatype (type=3), <f4 IEEE float32: class_and_ver=0x11 (class 1|ver 1), bf1=0x20(LE), bf2=0, bf3=0, size=4, props(12) -> 20B
  const dsType = Buffer.alloc(20, 0)
  dsType[0] = 0x11
  dsType[1] = 0x20
  dsType.writeUInt32LE(4, 4)
  dsType.writeUInt16LE(32, 8) // bit precision = 32
  dsType[12] = 23 // mantissa pos
  dsType[13] = 8 // exp size
  dsType.writeUInt32LE(127, 16) // exp bias

  // Msg 3: Data layout (type=8), ver=3, class=1 (contiguous): [3, 1, addr(8)=200, size(8)=12] -> 18B
  const dsLayout = Buffer.alloc(18, 0)
  dsLayout[0] = 3
  dsLayout[1] = 1
  dsLayout.writeBigUInt64LE(200n, 2)
  dsLayout.writeBigUInt64LE(12n, 10)

  const dsChunkSize = 4 + dsSpace.length + 4 + dsType.length + 4 + dsLayout.length
  buf.write('OHDR', 96, 'ascii')
  buf[100] = 2
  buf[101] = 0
  buf[102] = dsChunkSize
  let p = 103
  for (const [mType, mBuf] of [
    [1, dsSpace],
    [3, dsType],
    [8, dsLayout]
  ] as const) {
    buf[p] = mType
    buf.writeUInt16LE(mBuf.length, p + 1)
    buf[p + 3] = 0
    mBuf.copy(buf, p + 4)
    p += 4 + mBuf.length
  }

  // Float32 data at offset 200: [1.5, 2.5, 3.5]
  buf.writeFloatLE(1.5, 200)
  buf.writeFloatLE(2.5, 204)
  buf.writeFloatLE(3.5, 208)

  return buf
}

function createMinimalNetcdf3(): Buffer {
  // CDF\x01, numrecs=0, no dims, no attrs, 1 var 'temp' float (type 5) with 1 dim? Or scalar / 1D dim 'x'=3
  const parts: Buffer[] = []
  const u32 = (n: number): Buffer => {
    const b = Buffer.alloc(4)
    b.writeUInt32BE(n, 0)
    return b
  }
  const strPadded = (s: string): Buffer => {
    const raw = Buffer.from(s, 'ascii')
    const pad = (4 - (raw.length % 4)) % 4
    return Buffer.concat([u32(raw.length), raw, Buffer.alloc(pad, 0)])
  }
  // Header: 'CDF\x01' + numrecs(0)
  parts.push(Buffer.from('CDF\x01', 'ascii'), u32(0))
  // Dimensions: NC_DIMENSION (10), nelems=1, dim 'x'=3
  parts.push(u32(10), u32(1), strPadded('x'), u32(3))
  // Global attributes: ABSENT (0, 0)
  parts.push(u32(0), u32(0))
  // Variables: NC_VARIABLE (11), nelems=1, var 'temp' dims=[0], attrs=ABSENT, type=5 (NC_FLOAT), vsize=12, begin=...
  const preVar = Buffer.concat(parts)
  const varName = strPadded('temp')
  // var header size: varName + 4(ndims) + 4(dim0) + 8(attrs absent) + 4(type) + 4(vsize) + 4(begin)
  const dataBegin = preVar.length + 8 + varName.length + 28
  const varEntry = Buffer.concat([
    u32(11),
    u32(1),
    varName,
    u32(1),
    u32(0),
    u32(0),
    u32(0),
    u32(5),
    u32(12),
    u32(dataBegin)
  ])
  const data = Buffer.alloc(12)
  data.writeFloatBE(10.5, 0)
  data.writeFloatBE(20.5, 4)
  data.writeFloatBE(30.5, 8)
  return Buffer.concat([preVar, varEntry, data])
}

function createMinimalFits(): Buffer {
  const cards = [
    'SIMPLE  =                    T / Standard FITS format'.padEnd(80, ' '),
    'BITPIX  =                   16 / 16-bit integer'.padEnd(80, ' '),
    'NAXIS   =                    2 / 2D image'.padEnd(80, ' '),
    'NAXIS1  =                    4 / Width'.padEnd(80, ' '),
    'NAXIS2  =                    4 / Height'.padEnd(80, ' '),
    'END'.padEnd(80, ' ')
  ]
  const headerBlock = Buffer.from(cards.join('').padEnd(2880, ' '), 'ascii')
  const dataBlock = Buffer.alloc(2880, 0)
  for (let i = 0; i < 16; i += 1) {
    dataBlock.writeInt16BE(i * 100, i * 2)
  }
  return Buffer.concat([headerBlock, dataBlock])
}

function createMinimalDicom(): Buffer {
  // 128-byte preamble + 'DICM' + explicit VR little-endian elements
  const preamble = Buffer.alloc(132, 0)
  preamble.write('DICM', 128, 'ascii')

  const makeTag = (group: number, elem: number, vr: string, data: Buffer): Buffer => {
    const isLongVr = ['OB', 'OW', 'OF', 'SQ', 'UT', 'UN'].includes(vr)
    const hdr = Buffer.alloc(isLongVr ? 12 : 8)
    hdr.writeUInt16LE(group, 0)
    hdr.writeUInt16LE(elem, 2)
    hdr.write(vr, 4, 'ascii')
    if (isLongVr) {
      hdr.writeUInt16LE(0, 6)
      hdr.writeUInt32LE(data.length, 8)
    } else {
      hdr.writeUInt16LE(data.length, 6)
    }
    return Buffer.concat([hdr, data])
  }
  const makeEvenStr = (s: string): Buffer => Buffer.from(s.length % 2 === 1 ? `${s} ` : s, 'ascii')
  const u16 = (v: number): Buffer => {
    const b = Buffer.alloc(2)
    b.writeUInt16LE(v, 0)
    return b
  }

  return Buffer.concat([
    preamble,
    makeTag(0x0002, 0x0010, 'UI', Buffer.from('1.2.840.10008.1.2.1\0', 'ascii')),
    makeTag(0x0008, 0x0060, 'CS', makeEvenStr('CT')),
    makeTag(0x0010, 0x0010, 'PN', makeEvenStr('DOE^JOHN')),
    makeTag(0x0010, 0x0020, 'LO', makeEvenStr('PAT-9988')),
    makeTag(0x0010, 0x0030, 'DA', makeEvenStr('19800101')),
    makeTag(0x0028, 0x0002, 'US', u16(1)),
    makeTag(0x0028, 0x0010, 'US', u16(2)),
    makeTag(0x0028, 0x0011, 'US', u16(2)),
    makeTag(0x0028, 0x0100, 'US', u16(8)),
    makeTag(0x7fe0, 0x0010, 'OB', Buffer.from([0, 85, 170, 255]))
  ])
}

function createMinimalNpy(dtype = '<f4', values = [1.5, 2.5]): Buffer {
  const dict = `{'descr': '${dtype}', 'fortran_order': False, 'shape': (${values.length},), }`
  const preambleLen = 10
  const padLen = (64 - ((preambleLen + dict.length + 1) % 64)) % 64
  const headerStr = dict + ' '.repeat(padLen) + '\n'
  const header = Buffer.alloc(preambleLen + headerStr.length)
  header[0] = 0x93
  header.write('NUMPY', 1, 'ascii')
  header[6] = 1
  header[7] = 0
  header.writeUInt16LE(headerStr.length, 8)
  header.write(headerStr, 10, 'ascii')

  const data = Buffer.alloc(values.length * 4)
  values.forEach((v, i) => data.writeFloatLE(v, i * 4))
  return Buffer.concat([header, data])
}

function createMinimalMat5(): Buffer {
  const header = Buffer.alloc(128, 0)
  header.write('MATLAB 5.0 MAT-file, Created in Vitest', 0, 'ascii')
  header.writeUInt16LE(0x0100, 124)
  header.write('IM', 126, 'ascii')

  // miMATRIX payload: array flags(8+8) + dims(8+8) + name(8+8) + double data(8+8) = 64 bytes
  const matPayload = Buffer.alloc(64, 0)
  // Array Flags (miUINT32 = 6, 8 bytes): class = 6 (mxDOUBLE_CLASS)
  matPayload.writeUInt32LE(6, 0)
  matPayload.writeUInt32LE(8, 4)
  matPayload.writeUInt32LE(6, 8)
  // Dimensions (miINT32 = 5, 8 bytes): [1, 1]
  matPayload.writeUInt32LE(5, 16)
  matPayload.writeUInt32LE(8, 20)
  matPayload.writeInt32LE(1, 24)
  matPayload.writeInt32LE(1, 28)
  // Name (miINT8 = 1, 2 bytes -> 'x' + pad)
  matPayload.writeUInt32LE(1, 32)
  matPayload.writeUInt32LE(1, 36)
  matPayload.write('x', 40, 'ascii')
  // Data (miDOUBLE = 9, 8 bytes): 42.5
  matPayload.writeUInt32LE(9, 48)
  matPayload.writeUInt32LE(8, 52)
  matPayload.writeDoubleLE(42.5, 56)

  const elemTag = Buffer.alloc(8)
  elemTag.writeUInt32LE(14, 0) // miMATRIX
  elemTag.writeUInt32LE(matPayload.length, 4)
  return Buffer.concat([header, elemTag, matPayload])
}

describe('scientific format parsers', () => {
  let directory: string

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'sci-test-'))
  })

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true })
  })

  it('parses HDF5 via jsfive and NetCDF-3 via netcdfjs', () => {
    const hdf5Doc = parseHdf5Buffer(createMinimalHdf5V2(), 'test.h5')
    expect(hdf5Doc.format).toBe('HDF5')
    if (hdf5Doc.format === 'HDF5') {
      expect(hdf5Doc.nodes[0]).toMatchObject({
        path: '/val',
        nodeType: 'dataset',
        shape: [3],
        previewValues: [1.5, 2.5, 3.5]
      })
    }

    const ncDoc = parseNetcdfBuffer(createMinimalNetcdf3())
    expect(ncDoc.format).toBe('NetCDF')
    if (ncDoc.format === 'NetCDF') {
      expect(ncDoc.nodes[0]?.name).toBe('temp')
      expect(ncDoc.nodes[0]?.previewValues).toEqual([10.5, 20.5, 30.5])
    }
  })

  it('parses FITS header cards and 2D image pixels', () => {
    const fitsDoc = parseFitsBuffer(createMinimalFits())
    expect(fitsDoc.format).toBe('FITS')
    if (fitsDoc.format === 'FITS') {
      expect(fitsDoc.hdus).toHaveLength(1)
      expect(fitsDoc.image?.width).toBe(4)
      expect(fitsDoc.image?.height).toBe(4)
      expect(fitsDoc.image?.max).toBe(1500)
    }
  })

  it('parses DICOM tags, masks patient PHI by default, and extracts pixel preview', () => {
    const dcmDoc = parseDicomBuffer(createMinimalDicom())
    expect(dcmDoc.format).toBe('DICOM')
    if (dcmDoc.format === 'DICOM') {
      expect(dcmDoc.hasSensitiveTags).toBe(true)
      const patientName = dcmDoc.tags.find((t) => t.name === 'PatientName')
      expect(patientName?.sensitive).toBe(true)
      expect(patientName?.value).toContain('GİZLİ')
      expect(patientName?.unmaskedValue).toBe('DOE^JOHN')
      expect(dcmDoc.image?.width).toBe(2)
      expect(dcmDoc.image?.height).toBe(2)
    }
  })

  it('parses NPY/NPZ arrays, rejects object dtype, and blocks Pickle files safely', async () => {
    const arr = parseNpyBuffer(createMinimalNpy(), 'weights.npy')
    expect(arr.dtype).toBe('<f4')
    expect(arr.shape).toEqual([2])
    expect(arr.previewValues).toEqual([1.5, 2.5])

    const objNpy = parseNpyBuffer(createMinimalNpy('|O', []), 'unsafe.npy')
    expect(objNpy.warning).toContain('Pickle')

    const npzPath = join(directory, 'bundle.npz')
    await writeFile(npzPath, zipSync({ 'a.npy': new Uint8Array(createMinimalNpy()) }))
    const npzDoc = await openScientificFile(npzPath)
    expect(npzDoc.format).toBe('NumPy')

    const pklPath = join(directory, 'model.pkl')
    await writeFile(pklPath, Buffer.from([0x80, 0x04, 0x95]))
    const pklDoc = await openScientificFile(pklPath)
    expect(pklDoc.format).toBe('Pickle')
    if (pklDoc.format === 'Pickle') {
      expect(pklDoc.blocked).toBe(true)
    }
  })

  it('parses MATLAB v5 variables and rejects corrupt scientific buffers', () => {
    const matDoc = parseMatlabBuffer(createMinimalMat5(), 'vars.mat')
    expect(matDoc.format).toBe('MATLAB')
    if (matDoc.format === 'MATLAB') {
      expect(matDoc.version).toBe('v5')
      expect(matDoc.variables[0]).toMatchObject({
        name: 'x',
        className: 'double',
        dimensions: [1, 1],
        previewValues: [42.5]
      })
    }

    expect(() => parseHdf5Buffer(Buffer.from('bad'))).toThrow()
    expect(() => parseNetcdfBuffer(Buffer.from('bad'))).toThrow()
    expect(() => parseFitsBuffer(Buffer.from('bad'))).toThrow()
    expect(() => parseDicomBuffer(Buffer.from('bad'))).toThrow()
    expect(() => parseNpyBuffer(Buffer.from('bad'))).toThrow()
    expect(() => parseMatlabBuffer(Buffer.from('bad'))).toThrow()
  })
})
