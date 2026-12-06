import { existsSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { gzipSync, zstdCompressSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openBlendFile } from './blend'
import { tessellateCadFile } from './cadMesh'
import { normalizeChmPath, openChmFile, readChmPage } from './chm'
import { openAccessDatabase, readAccessDatabasePage } from './database'
import { detectFormat } from './detect'
import { openPstFile, readPstFolder, readPstMessage } from './pst'

function rc4Xor(key: number[], data: Buffer): Buffer {
  const s = Array.from({ length: 256 }, (_, i) => i)
  let j = 0
  for (let i = 0; i < 256; i += 1) {
    j = (j + s[i] + key[i % key.length]) & 0xff
    ;[s[i], s[j]] = [s[j], s[i]]
  }
  const out = Buffer.alloc(data.length)
  let i = 0
  j = 0
  for (let k = 0; k < data.length; k += 1) {
    i = (i + 1) & 0xff
    j = (j + s[i]) & 0xff
    ;[s[i], s[j]] = [s[j], s[i]]
    out[k] = data[k] ^ s[(s[i] + s[j]) & 0xff]
  }
  return out
}

interface Jet4ColSpec {
  name: string
  type: number
  size: number
  fixed: boolean
}

function buildJet4TableDefPage(
  pageBuf: Buffer,
  rowCount: number,
  usagePageRow: number,
  cols: Jet4ColSpec[]
): void {
  pageBuf[0] = 0x02
  pageBuf.writeUInt32LE(0, 4)
  pageBuf.writeUInt32LE(rowCount, 16)
  let fixedCount = 0
  let varCount = 0
  let fixedOffset = 0
  const defs = cols.map((col, idx) => {
    const varIdx = col.fixed ? 0 : varCount++
    const fixIdx = col.fixed ? fixedOffset : 0
    if (col.fixed) {
      fixedCount += 1
      fixedOffset += col.size
    }
    return { ...col, index: idx, varIdx, fixIdx }
  })
  void fixedCount
  pageBuf.writeUInt16LE(varCount, 43)
  pageBuf.writeUInt16LE(cols.length, 45)
  pageBuf.writeInt32LE(0, 47)
  pageBuf.writeInt32LE(0, 51)
  pageBuf.writeUInt32LE(usagePageRow, 55)

  let pos = 63
  for (const col of defs) {
    pageBuf.writeUInt8(col.type, pos)
    pageBuf.writeUInt8(col.index, pos + 5)
    pageBuf.writeUInt8(col.varIdx, pos + 7)
    pageBuf.writeUInt8(col.fixed ? 0x01 : 0x02, pos + 15)
    pageBuf.writeUInt16LE(col.fixIdx, pos + 21)
    pageBuf.writeUInt16LE(col.size, pos + 23)
    pos += 25
  }
  for (const col of defs) {
    const nameBytes = Buffer.from(col.name, 'utf16le')
    pageBuf.writeUInt16LE(nameBytes.length, pos)
    nameBytes.copy(pageBuf, pos + 2)
    pos += 2 + nameBytes.length
  }
}

function encodeJet4Row(cols: Jet4ColSpec[], values: Array<number | string>): Buffer {
  const fixedChunks: Buffer[] = []
  const varChunks: Buffer[] = []
  cols.forEach((col, i) => {
    const val = values[i]
    if (col.fixed) {
      const b = Buffer.alloc(col.size)
      if (col.type === 0x04) b.writeInt32LE(Number(val), 0)
      else if (col.type === 0x03) b.writeInt16LE(Number(val), 0)
      fixedChunks.push(b)
    } else {
      varChunks.push(Buffer.from(String(val), 'utf16le'))
    }
  })

  const head = Buffer.alloc(2)
  head.writeUInt16LE(cols.length, 0)
  const fixedBuf = Buffer.concat(fixedChunks)
  const varBuf = Buffer.concat(varChunks)

  let varOffset = head.length + fixedBuf.length
  const varOffsets: number[] = [varOffset]
  for (const vc of varChunks) {
    varOffset += vc.length
    varOffsets.push(varOffset)
  }

  const varTable = Buffer.alloc((varChunks.length + 1) * 2 + 2)
  for (let i = 0; i < varOffsets.length; i += 1) {
    varTable.writeUInt16LE(varOffsets[i], varTable.length - 4 - i * 2)
  }
  varTable.writeUInt16LE(varChunks.length, varTable.length - 2)

  const bitmaskLen = Math.ceil(cols.length / 8)
  const nullMask = Buffer.alloc(bitmaskLen, 0xff)

  return varChunks.length > 0
    ? Buffer.concat([head, fixedBuf, varBuf, varTable, nullMask])
    : Buffer.concat([head, fixedBuf, nullMask])
}

function buildJet4DataPage(pageBuf: Buffer, ownerPage: number, rows: Buffer[]): void {
  pageBuf[0] = 0x01
  pageBuf.writeUInt32LE(ownerPage, 4)
  pageBuf.writeUInt16LE(rows.length, 12)
  let endCursor = 4096
  rows.forEach((row, i) => {
    endCursor -= row.length
    row.copy(pageBuf, endCursor)
    pageBuf.writeUInt16LE(endCursor, 14 + i * 2)
  })
}

function createMinimalJet4MdbBuffer(): Buffer {
  const PAGE = 4096
  const pages = Array.from({ length: 6 }, () => Buffer.alloc(PAGE, 0))

  // Page 0: Database Definition Page
  pages[0][0] = 0x00
  Buffer.from('Standard Jet DB\0', 'ascii').copy(pages[0], 4)
  pages[0][0x14] = 0x01 // Jet4
  const zeroHeader = Buffer.alloc(128, 0)
  rc4Xor([0xc7, 0xda, 0x39, 0x6b], zeroHeader).copy(pages[0], 0x18)

  // Page 5: Usage Maps (Page 0..4 bitmap)
  const msysUsage = Buffer.from([0x00, 0x00, 0x00, 0x00, 0x00, 0b0000_0010]) // Page 1
  const itemsUsage = Buffer.from([0x00, 0x00, 0x00, 0x00, 0x00, 0b0001_0000]) // Page 4
  buildJet4DataPage(pages[5], 0, [msysUsage, itemsUsage])

  const msysCols: Jet4ColSpec[] = [
    { name: 'Id', type: 0x04, size: 4, fixed: true },
    { name: 'Type', type: 0x03, size: 2, fixed: true },
    { name: 'Flags', type: 0x04, size: 4, fixed: true },
    { name: 'Name', type: 0x0a, size: 256, fixed: false }
  ]
  buildJet4TableDefPage(pages[2], 1, (5 << 8) | 0, msysCols)
  buildJet4DataPage(pages[1], 2, [encodeJet4Row(msysCols, [3, 1, 0, 'Items'])])

  const itemsCols: Jet4ColSpec[] = [
    { name: 'Id', type: 0x04, size: 4, fixed: true },
    { name: 'Title', type: 0x0a, size: 120, fixed: false }
  ]
  buildJet4TableDefPage(pages[3], 2, (5 << 8) | 1, itemsCols)
  buildJet4DataPage(pages[4], 3, [
    encodeJet4Row(itemsCols, [1, 'Alpha Kaydı']),
    encodeJet4Row(itemsCols, [2, 'Beta Örnek'])
  ])

  return Buffer.concat(pages)
}

function cword(value: number): Buffer {
  const bytes: number[] = []
  let remainder = BigInt(value)
  do {
    bytes.unshift(Number(remainder & 0x7fn) | (bytes.length > 0 ? 0x80 : 0))
    remainder >>= 7n
  } while (remainder > 0n)
  return Buffer.from(bytes)
}

function createMinimalChmBuffer(entries: Array<{ path: string; data: Buffer }>): Buffer {
  const sorted = [...entries].sort((a, b) =>
    a.path.toLowerCase().localeCompare(b.path.toLowerCase())
  )
  const blockLen = 4096
  const dirOffset = 0x60n
  const dirLen = BigInt(0x54 + blockLen)
  const dataOffset = dirOffset + dirLen

  const itsf = Buffer.alloc(0x60, 0)
  itsf.write('ITSF', 0)
  itsf.writeInt32LE(3, 4)
  itsf.writeInt32LE(0x60, 8)
  itsf.writeUInt32LE(1033, 0x14)
  itsf.writeBigUInt64LE(dirOffset, 0x48)
  itsf.writeBigUInt64LE(dirLen, 0x50)
  itsf.writeBigUInt64LE(dataOffset, 0x58)

  const itsp = Buffer.alloc(0x54, 0)
  itsp.write('ITSP', 0)
  itsp.writeInt32LE(1, 4)
  itsp.writeInt32LE(0x54, 8)
  itsp.writeUInt32LE(blockLen, 0x10)
  itsp.writeInt32LE(1, 0x18)
  itsp.writeInt32LE(-1, 0x1c)
  itsp.writeInt32LE(0, 0x20)
  itsp.writeUInt32LE(1, 0x28)

  const pmgl = Buffer.alloc(blockLen, 0)
  pmgl.write('PMGL', 0)
  pmgl.writeInt32LE(-1, 0x0c)
  pmgl.writeInt32LE(-1, 0x10)

  let pos = 0x14
  let dataCursor = 0
  const chunks: Buffer[] = []
  for (const entry of sorted) {
    const pathBuf = Buffer.from(entry.path, 'utf8')
    const rec = Buffer.concat([
      cword(pathBuf.length),
      pathBuf,
      cword(0),
      cword(dataCursor),
      cword(entry.data.length)
    ])
    rec.copy(pmgl, pos)
    pos += rec.length
    chunks.push(entry.data)
    dataCursor += entry.data.length
  }
  pmgl.writeUInt32LE(blockLen - pos, 0x04)
  return Buffer.concat([itsf, itsp, pmgl, ...chunks])
}

function createBlendBlock(
  code: string,
  payload: Buffer,
  addr: number,
  sdnaIndex: number,
  count: number
): Buffer {
  const header = Buffer.alloc(24, 0)
  header.write(code.slice(0, 4), 0, 'ascii')
  header.writeUInt32LE(payload.length, 4)
  header.writeBigUInt64LE(BigInt(addr), 8)
  header.writeUInt32LE(sdnaIndex, 16)
  header.writeUInt32LE(count, 20)
  return Buffer.concat([header, payload])
}

function createMinimalBlendBuffer(): Buffer {
  const fileHeader = Buffer.from('BLENDER-v402', 'ascii')

  const testPayload = Buffer.alloc(8 + 2 * 2 * 4, 0)
  testPayload.writeUInt32LE(2, 0)
  testPayload.writeUInt32LE(2, 4)
  for (let i = 8; i < testPayload.length; i += 4) {
    testPayload[i] = 255
    testPayload[i + 1] = 128
    testPayload[i + 2] = 0
    testPayload[i + 3] = 255
  }

  const obPayload = Buffer.alloc(96, 0)
  Buffer.from('OBTestCube\0', 'ascii').copy(obPayload, 40)

  const mePayload = Buffer.alloc(96, 0)
  Buffer.from('METestMesh\0', 'ascii').copy(mePayload, 40)

  const strcCount = Buffer.alloc(4)
  strcCount.writeUInt32LE(1, 0)
  const sdnaPayload = Buffer.concat([
    Buffer.from('SDNA'),
    Buffer.from('NAME'),
    Buffer.from([0, 0, 0, 0]),
    Buffer.from('TYPE'),
    Buffer.from([0, 0, 0, 0]),
    Buffer.from('TLEN'),
    Buffer.from('STRC'),
    strcCount
  ])

  return Buffer.concat([
    fileHeader,
    createBlendBlock('TEST', testPayload, 0x1000, 0, 1),
    createBlendBlock('OB\0\0', obPayload, 0x2000, 0, 1),
    createBlendBlock('ME\0\0', mePayload, 0x3000, 0, 1),
    createBlendBlock('DNA1', sdnaPayload, 0x4000, 0, 1),
    createBlendBlock('ENDB', Buffer.alloc(0), 0, 0, 0)
  ])
}

describe('CHM, DjVu, Access MDB, PST/OST, Blend & STEP integration', () => {
  let dir: string

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'new-formats-'))
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('opens CHM archive, extracts TOC + sanitized page, blocks traversal, rejects corrupt', async () => {
    expect(() => normalizeChmPath('/../secret.html')).toThrow()
    expect(normalizeChmPath('\\docs\\intro.html?a=1#top')).toBe('/docs/intro.html')

    const chmBytes = createMinimalChmBuffer([
      {
        path: '/#SYSTEM',
        data: (() => {
          const titleBuf = Buffer.from('Türkçe Yardım\0', 'utf8')
          const defaultBuf = Buffer.from('/index.html\0', 'utf8')
          const tocBuf = Buffer.from('/toc.hhc\0', 'utf8')
          return Buffer.concat([
            Buffer.from([4, 0, 0, 0]),
            Buffer.from([3, 0, titleBuf.length, 0]),
            titleBuf,
            Buffer.from([2, 0, defaultBuf.length, 0]),
            defaultBuf,
            Buffer.from([0, 0, tocBuf.length, 0]),
            tocBuf
          ])
        })()
      },
      {
        path: '/toc.hhc',
        data: Buffer.from(
          '<ul><li><object type="text/sitemap"><param name="Name" value="Giriş"><param name="Local" value="/index.html"></object></li></ul>'
        )
      },
      {
        path: '/index.html',
        data: Buffer.from('<html><body><h1>CHM Merhaba</h1><p>Güvenli sayfa</p></body></html>')
      }
    ])

    const chmPath = join(dir, 'sample.chm')
    await writeFile(chmPath, chmBytes)
    const doc = await openChmFile(chmPath)
    expect(doc.kind).toBe('chm')
    expect(doc.title).toBe('Türkçe Yardım')
    expect(doc.defaultPage).toBe('/index.html')
    expect(doc.toc[0]?.title).toBe('Giriş')

    const page = await readChmPage(chmPath, '/index.html')
    expect(page.html).toContain('CHM Merhaba')
    expect(page.plainText).toContain('Güvenli sayfa')
    await expect(readChmPage(chmPath, '/../etc/passwd')).rejects.toThrow()

    const badChmPath = join(dir, 'corrupt.chm')
    await writeFile(badChmPath, Buffer.from('NOT_A_CHM'))
    await expect(openChmFile(badChmPath)).rejects.toThrow()
  })

  it('parses uncompressed, gzip, and zstd Blender (.blend) files with thumbnails and blocks', async () => {
    const rawBlend = createMinimalBlendBuffer()
    const rawPath = join(dir, 'raw.blend')
    await writeFile(rawPath, rawBlend)
    const rawDoc = await openBlendFile(rawPath)
    expect(rawDoc.kind).toBe('blend')
    expect(rawDoc.version).toBe('4.02')
    expect(rawDoc.pointerSizeBits).toBe(64)
    expect(rawDoc.endianness).toBe('little')
    expect(rawDoc.compression).toBe('none')
    expect(rawDoc.thumbnailDataUrl).toMatch(/^data:image\/png;base64,/)
    expect(rawDoc.sdnaStructCount).toBe(1)
    expect(rawDoc.idBlocks.map((b) => b.name)).toEqual(['TestCube', 'TestMesh'])

    const gzPath = join(dir, 'compressed-gz.blend')
    await writeFile(gzPath, gzipSync(rawBlend))
    expect((await openBlendFile(gzPath)).compression).toBe('gzip')

    const zstdPath = join(dir, 'compressed-zst.blend')
    await writeFile(zstdPath, zstdCompressSync(rawBlend))
    const zstdDoc = await openBlendFile(zstdPath)
    expect(zstdDoc.compression).toBe('zstd')
    expect(zstdDoc.idBlocks).toHaveLength(2)

    const badBlendPath = join(dir, 'bad.blend')
    await writeFile(badBlendPath, Buffer.from('BADBLENDER0000'))
    await expect(openBlendFile(badBlendPath)).rejects.toThrow()
  })

  it('renders DjVu pages with djvu-rs WASM and validates Access / STEP samples', async () => {
    const djvu = await import('djvu-rs')
    const { readFile } = await import('node:fs/promises')
    const wasmBytes = await readFile(resolve('node_modules/djvu-rs/scalar/djvu_rs_bg.wasm'))
    await djvu.default(wasmBytes)

    const u32 = (n: number): Buffer =>
      Buffer.from([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255])
    const u16 = (n: number): Buffer => Buffer.from([(n >>> 8) & 255, n & 255])
    const info = Buffer.concat([
      Buffer.from('INFO'),
      u32(10),
      u16(8),
      u16(8),
      Buffer.from([26, 0, 100, 0, 22, 0])
    ])
    const bg44 = Buffer.concat([Buffer.from('BG44'), u32(4), Buffer.from([0, 1, 0, 0])])
    const body = Buffer.concat([Buffer.from('DJVU'), info, bg44])
    const djvuForm = Buffer.concat([Buffer.from('AT&TFORM'), u32(body.length), body])

    const doc = djvu.WasmDocument.from_bytes(new Uint8Array(djvuForm))
    expect(doc.page_count()).toBe(1)
    const page = doc.page(0)
    expect(page.render(100).length).toBe(8 * 8 * 4)
    page.free()
    doc.free()

    const initOcct = (await import('occt-import-js')).default
    const occt = await initOcct()
    const stepBytes = await readFile(resolve('test-fixtures/sample.step'))
    const stepResult = occt.ReadStepFile(new Uint8Array(stepBytes), null)
    expect(stepResult.success).toBe(true)
    expect(stepResult.meshes.length).toBeGreaterThan(0)

    const tessellated = await tessellateCadFile(resolve('test-fixtures/sample.step'))
    expect(tessellated.meshes.length).toBe(1)
    expect(tessellated.triangleCount).toBe(12)
    await expect(tessellateCadFile(join(dir, 'not-cad.txt'))).rejects.toThrow(TypeError)

    const mdbPath = join(dir, 'sample.mdb')
    await writeFile(mdbPath, createMinimalJet4MdbBuffer())
    const mdbDoc = await openAccessDatabase(mdbPath)
    expect(mdbDoc.format).toBe('access')
    expect(mdbDoc.selectedTable).toBe('Items')
    expect(mdbDoc.totalRows).toBe(2)
    expect(mdbDoc.previewRows).toEqual([
      { Id: 1, Title: 'Alpha Kaydı' },
      { Id: 2, Title: 'Beta Örnek' }
    ])

    const mdbSearch = await readAccessDatabasePage(mdbPath, 'Items', 0, 'Beta')
    expect(mdbSearch.totalRows).toBe(1)
    expect(mdbSearch.rows[0]?.Title).toBe('Beta Örnek')

    const badMdb = join(dir, 'bad.mdb')
    await writeFile(badMdb, Buffer.from('\x00\x01\x00\x00Standard Jet DB\x00truncated'))
    await expect(openAccessDatabase(badMdb)).rejects.toThrow()
    await expect(readAccessDatabasePage(badMdb, 'T1', -1, '')).rejects.toThrow(TypeError)
  })

  it('opens real PST/OST archives safely when sample is present and rejects corrupt files', async () => {
    const badPst = join(dir, 'bad.pst')
    await writeFile(badPst, Buffer.from('!BDNcorrupt'))
    await expect(openPstFile(badPst)).rejects.toThrow()
    await expect(readPstFolder(badPst, 'invalid-id')).rejects.toThrow(TypeError)
    await expect(readPstMessage(badPst, 'invalid-id')).rejects.toThrow(TypeError)

    const samplePst = resolve('node_modules/pst-extractor/example/testdata/enron.pst')
    if (existsSync(samplePst)) {
      const doc = await openPstFile(samplePst)
      expect(doc.kind).toBe('pst')
      expect(doc.format).toBe('PST')
      expect(doc.folders.length).toBeGreaterThan(0)
      if (doc.initialMessages[0]) {
        const msg = await readPstMessage(samplePst, doc.initialMessages[0].id)
        expect(msg.subject.length).toBeGreaterThan(0)
      }
    }
  })

  it('detects magic headers for new formats', async () => {
    expect((await detectFormat(Buffer.from('ITSF\x03\x00\x00\x00'), 'bin')).detectedFormat).toBe(
      'chm'
    )
    expect(
      (await detectFormat(Buffer.from('AT&TFORM\x00\x00\x00\x10DJVU'), 'bin')).detectedFormat
    ).toBe('djvu')
    expect(
      (
        await detectFormat(
          Buffer.concat([Buffer.from([0, 1, 0, 0]), Buffer.from('Standard Jet DB')]),
          'bin'
        )
      ).detectedFormat
    ).toBe('mdb')
    expect(
      (
        await detectFormat(
          Buffer.concat([Buffer.from([0, 1, 0, 0]), Buffer.from('Standard ACE DB')]),
          'bin'
        )
      ).detectedFormat
    ).toBe('accdb')
    expect((await detectFormat(Buffer.from('!BDN\x00\x00\x00\x00'), 'bin')).detectedFormat).toBe(
      'pst'
    )
    expect((await detectFormat(Buffer.from('BLENDER-v402'), 'bin')).detectedFormat).toBe('blend')
  })
})
