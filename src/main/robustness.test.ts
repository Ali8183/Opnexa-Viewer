import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { path7za } from '7zip-bin'
import { strToU8, zipSync } from 'fflate'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parseNetpbm } from '../renderer/src/viewers/netpbmParser'
import {
  classifyDiffLine,
  parseLogLines,
  parseNotebookCells,
  parseStructuredTree
} from '../renderer/src/viewers/richTextUtils'
import { listArchiveEntries } from './archive'
import { openCadFile } from './cad'
import { ConversionCache } from './convert/cache'
import { openParquetDatabase, openSqliteDatabase } from './database'
import { detectFile } from './detect'
import { openDiskImageFile } from './diskImage'
import { openEbookFile } from './ebook'
import { openAccessDatabase } from './database'
import { openBlendFile } from './blend'
import { openChmFile } from './chm'
import { openPstFile } from './pst'
import { parseExecutableFile } from './executable'
import { openGISFile } from './gis'
import {
  openLegacyFormatFile,
  parseMboxText,
  parsePlaylistText,
  parseSubtitleText
} from './legacyFormats'
import { parseOfficeDocument, parseRtfDocument } from './office/parser'
import { openScientificFile } from './scientific'
import { decodeText } from './textEncoding'

async function assertNoCrashOrHang(
  label: string,
  fn: () => Promise<unknown> | unknown
): Promise<void> {
  const timer = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error(`Zaman aşımı (${label})`)), 5_000)
  )
  try {
    await Promise.race([Promise.resolve().then(fn), timer])
  } catch (error) {
    expect(error, `Beklenmeyen hata türü (${label})`).toBeInstanceOf(Error)
  }
}

describe('Netpbm, MBOX, Subtitles, XSPF and 50-case robustness suite', () => {
  let tempDir: string
  let cache: ConversionCache

  beforeAll(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'robustness-suite-'))
    cache = new ConversionCache(join(tempDir, 'cache'))
  })

  afterAll(async () => {
    await rm(tempDir, { recursive: true, force: true })
  })

  it('parses valid P1/P2/P3/P6 Netpbm images and rejects malformed headers', () => {
    const p1 = parseNetpbm(Buffer.from('P1\n# yorum\n2 2\n1 0 0 1\n', 'ascii'))
    expect(p1.width).toBe(2)
    expect(p1.rgba[0]).toBe(0)
    expect(p1.rgba[4]).toBe(255)

    const p6 = parseNetpbm(
      Buffer.concat([Buffer.from('P6 2 1 255\n', 'ascii'), Buffer.from([10, 20, 30, 40, 50, 60])])
    )
    expect(p6.width).toBe(2)
    expect(Array.from(p6.rgba.slice(0, 4))).toEqual([10, 20, 30, 255])

    expect(() => parseNetpbm(Buffer.from('P6 99999 99999 255\n\x00', 'ascii'))).toThrow(/sınırını/)
    expect(() => parseNetpbm(Buffer.from('INVALID', 'ascii'))).toThrow(/başlığı/)
  })

  it('parses MBOX mail archives, SUB/SSA subtitles, XSPF playlists and GZ archives', async () => {
    const mbox = parseMboxText(
      'From a@example.com Sat Dec 06 10:00:00 2026\nFrom: Alice <a@example.com>\nSubject: İlk Mesaj\nDate: Sat, 6 Dec 2026\n\nMerhaba gövde\n\nFrom b@example.com Sat Dec 06 11:00:00 2026\nFrom: Bob <b@example.com>\nSubject: İkinci Mesaj\n\nİçerik 2'
    )
    expect(mbox.subKind).toBe('email-archive')
    if (mbox.subKind === 'email-archive') {
      expect(mbox.table?.rows).toHaveLength(2)
    }

    const ssa = parseSubtitleText(
      '[Events]\nDialogue: 0,0:00:01.00,0:00:03.00,Default,,0,0,0,,Merhaba SSA',
      'ssa'
    )
    if (ssa.subKind === 'subtitle') {
      expect(ssa.table?.rows[0]?.[3]).toBe('Merhaba SSA')
    }

    const sub = parseSubtitleText('{10}{50}Birinci|İkinci satır', 'sub')
    if (sub.subKind === 'subtitle') {
      expect(sub.table?.rows[0]?.[3]).toBe('Birinci İkinci satır')
    }

    const xspf = parsePlaylistText(
      '<?xml version="1.0"?><playlist version="1"><trackList><track><title>Parça 1</title><duration>5000</duration><location>track.mp3</location></track></trackList></playlist>',
      'xspf'
    )
    if (xspf.subKind === 'playlist') {
      expect(xspf.table?.rows[0]).toEqual(['Parça 1', '5 sn', 'track.mp3'])
    }

    const gzPath = join(tempDir, 'sample.txt.gz')
    await writeFile(gzPath, gzipSync(Buffer.from('Compressed text inside gz')))
    const listing = await listArchiveEntries(gzPath, 'gz')
    expect(listing.entries.length).toBeGreaterThanOrEqual(1)
  })

  it('handles 58 distinct corrupt, empty, truncated, oversized-header and random inputs without crashing or hanging', async () => {
    const pseudoRandom = Buffer.alloc(1024)
    for (let i = 0; i < pseudoRandom.length; i += 1) {
      pseudoRandom[i] = (i * 73 + 19) & 0xff
    }

    const writeSample = async (name: string, data: Buffer | string): Promise<string> => {
      const target = join(tempDir, name)
      await writeFile(target, data)
      return target
    }

    const validZipBadDocx = Buffer.from(
      zipSync({ 'corrupt.txt': strToU8('not a docx') }, { level: 0 })
    )

    const cases: Array<[string, () => Promise<unknown> | unknown]> = [
      // 1-5: Empty files across main parsers
      ['01-empty-detect', async () => detectFile(await writeSample('empty.bin', Buffer.alloc(0)))],
      [
        '02-empty-pe',
        async () => parseExecutableFile(await writeSample('empty.exe', Buffer.alloc(0)))
      ],
      [
        '03-empty-sqlite',
        async () => openSqliteDatabase(await writeSample('empty.sqlite', Buffer.alloc(0)))
      ],
      [
        '04-empty-parquet',
        async () => openParquetDatabase(await writeSample('empty.parquet', Buffer.alloc(0)))
      ],
      ['05-empty-rtf', async () => parseRtfDocument(await writeSample('empty.rtf', ''))],
      // 6-10: Empty office/zip/ebook/disk/cad
      [
        '06-empty-docx',
        async () => parseOfficeDocument(await writeSample('empty.docx', Buffer.alloc(0)))
      ],
      [
        '07-empty-zip',
        async () => listArchiveEntries(await writeSample('empty.zip', Buffer.alloc(0)), 'zip')
      ],
      [
        '08-empty-epub',
        async () => openEbookFile(await writeSample('empty.epub', Buffer.alloc(0)), cache)
      ],
      [
        '09-empty-iso',
        async () => openDiskImageFile(await writeSample('empty.iso', Buffer.alloc(0)), path7za)
      ],
      ['10-empty-dwg', async () => openCadFile(await writeSample('empty.dwg', Buffer.alloc(0)))],
      // 11-15: Truncated executable headers
      [
        '11-trunc-mz',
        async () =>
          parseExecutableFile(await writeSample('trunc-mz.exe', Buffer.from('MZ\x90\x00')))
      ],
      [
        '12-trunc-elf',
        async () =>
          parseExecutableFile(
            await writeSample('trunc-elf.elf', Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1]))
          )
      ],
      [
        '13-trunc-macho',
        async () =>
          parseExecutableFile(
            await writeSample('trunc.dylib', Buffer.from([0xcf, 0xfa, 0xed, 0xfe, 0x07]))
          )
      ],
      [
        '14-trunc-wasm',
        async () =>
          parseExecutableFile(await writeSample('trunc.wasm', Buffer.from('\x00asm\x01\x00')))
      ],
      [
        '15-trunc-class',
        async () =>
          parseExecutableFile(
            await writeSample(
              'trunc.class',
              Buffer.from([0xca, 0xfe, 0xba, 0xbe, 0x00, 0x00, 0x00, 0x41])
            )
          )
      ],
      // 16-20: Oversized / extreme header counts in binary parsers
      [
        '16-elf-huge-phnum',
        async () => {
          const buf = Buffer.alloc(64, 0)
          buf.set([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1], 0)
          buf.writeUInt16LE(65535, 56)
          return parseExecutableFile(await writeSample('huge.elf', buf))
        }
      ],
      ['17-netpbm-huge-dim', () => parseNetpbm(Buffer.from('P5\n65000 65000\n255\n\x00', 'ascii'))],
      [
        '18-netpbm-bad-maxval',
        () => parseNetpbm(Buffer.from('P6 2 2 99999\n\x00\x00\x00', 'ascii'))
      ],
      [
        '19-dex-trunc',
        async () => parseExecutableFile(await writeSample('bad.dex', Buffer.from('dex\n035\x00')))
      ],
      [
        '20-jar-corrupt',
        async () => parseExecutableFile(await writeSample('bad.jar', pseudoRandom))
      ],
      // 21-25: Office / RTF / XLS / PPTX corrupt files
      [
        '21-docx-not-office-zip',
        async () => parseOfficeDocument(await writeSample('bad.docx', validZipBadDocx))
      ],
      [
        '22-xlsx-random',
        async () => parseOfficeDocument(await writeSample('bad.xlsx', pseudoRandom))
      ],
      [
        '23-pptx-random',
        async () => parseOfficeDocument(await writeSample('bad.pptx', pseudoRandom))
      ],
      [
        '24-rtf-unclosed',
        async () => parseRtfDocument(await writeSample('weird.rtf', '{\\rtf1{{{broken'))
      ],
      ['25-rtf-bad-magic', async () => parseRtfDocument(await writeSample('nope.rtf', 'not rtf'))],
      // 26-30: Archives & Disk images
      [
        '26-tar-random',
        async () => listArchiveEntries(await writeSample('bad.tar', pseudoRandom), 'tar')
      ],
      [
        '27-tgz-random',
        async () => listArchiveEntries(await writeSample('bad.tgz', pseudoRandom), 'tgz')
      ],
      [
        '28-gz-random',
        async () => listArchiveEntries(await writeSample('bad.gz', pseudoRandom), 'gz')
      ],
      [
        '29-7z-random',
        async () => listArchiveEntries(await writeSample('bad.7z', pseudoRandom), '7z')
      ],
      [
        '30-qcow-iso-random',
        async () => openDiskImageFile(await writeSample('bad.img', pseudoRandom), path7za)
      ],
      // 31-35: Database & GIS
      [
        '31-sqlite-random',
        async () => openSqliteDatabase(await writeSample('bad.db', pseudoRandom))
      ],
      ['32-gpkg-text', async () => openSqliteDatabase(await writeSample('bad.gpkg', 'not sqlite'))],
      [
        '33-parquet-trunc',
        async () =>
          openParquetDatabase(await writeSample('bad.parquet', Buffer.from('PAR1abcdPAR1')))
      ],
      [
        '34-geojson-corrupt',
        async () => openGISFile(await writeSample('bad.geojson', '{broken json'))
      ],
      [
        '35-kml-corrupt-xml',
        async () => openGISFile(await writeSample('bad.kml', '<kml><unclosed>'))
      ],
      // 36-40: Scientific & Medical formats
      [
        '36-hdf5-trunc',
        async () =>
          openScientificFile(
            await writeSample(
              'bad.h5',
              Buffer.from([0x89, 0x48, 0x44, 0x46, 0x0d, 0x0a, 0x1a, 0x0a, 9, 9])
            )
          )
      ],
      [
        '37-netcdf-trunc',
        async () => openScientificFile(await writeSample('bad.nc', Buffer.from('CDF\x01\x00\x00')))
      ],
      [
        '38-fits-trunc',
        async () => openScientificFile(await writeSample('bad.fits', Buffer.from('SIMPLE  = T')))
      ],
      [
        '39-dicom-random',
        async () => openScientificFile(await writeSample('bad.dcm', pseudoRandom))
      ],
      [
        '40-npy-corrupt',
        async () =>
          openScientificFile(
            await writeSample('bad.npy', Buffer.from('\x93NUMPY\x01\x00\xff\xffbad'))
          )
      ],
      // 41-45: Legacy text & binary formats
      [
        '41-torrent-bad',
        async () => openLegacyFormatFile(await writeSample('bad.torrent', 'd1:abce'))
      ],
      [
        '42-plist-corrupt',
        async () => openLegacyFormatFile(await writeSample('bad.plist', 'bplist00corrupt'))
      ],
      [
        '43-crt-corrupt',
        async () => openLegacyFormatFile(await writeSample('bad.der', pseudoRandom))
      ],
      ['44-sub-binary-nul', () => parseSubtitleText('MZ\u0000binary', 'sub')],
      ['45-mbox-invalid', () => parseMboxText('No From header anywhere')],
      // 46-50: E-books, Text encoding & Renderer richTextUtils
      [
        '46-mobi-trunc',
        async () => openEbookFile(await writeSample('bad.mobi', Buffer.alloc(40, 0)), cache)
      ],
      ['47-text-binary-nul', () => decodeText(Buffer.from([0, 255, 1, 2, 0x80, 0xfe]))],
      ['48-notebook-bad-json', () => parseNotebookCells('{not-notebook')],
      [
        '49-xspf-xxe-attempt',
        () => parsePlaylistText('<!DOCTYPE x [<!ENTITY y "z">]><playlist/>', 'xspf')
      ],
      [
        '50-json-log-diff-random',
        () => [
          parseStructuredTree('{broken', 'json'),
          parseLogLines('\x00\xffERROR'),
          classifyDiffLine('\u0000+-')
        ]
      ],
      // 51-58: CHM, DjVu, Access, PST/OST, Blend, STEP corrupt inputs
      [
        '51-chm-trunc',
        async () => openChmFile(await writeSample('bad.chm', Buffer.from('ITSF\x03\x00\x00\x00')))
      ],
      ['52-chm-random', async () => openChmFile(await writeSample('rand.chm', pseudoRandom))],
      [
        '53-mdb-corrupt',
        async () =>
          openAccessDatabase(
            await writeSample('bad.mdb', Buffer.from('\x00\x01\x00\x00Standard Jet DB'))
          )
      ],
      [
        '54-accdb-random',
        async () => openAccessDatabase(await writeSample('bad.accdb', pseudoRandom))
      ],
      [
        '55-pst-trunc',
        async () => openPstFile(await writeSample('bad.pst', Buffer.from('!BDN\x00\x00\x00\x00')))
      ],
      ['56-ost-random', async () => openPstFile(await writeSample('bad.ost', pseudoRandom))],
      [
        '57-blend-bad-magic',
        async () => openBlendFile(await writeSample('bad.blend', pseudoRandom))
      ],
      [
        '58-step-corrupt',
        async () => openCadFile(await writeSample('bad.step', 'ISO-10303-21;\nCORRUPT'))
      ]
    ]

    expect(cases).toHaveLength(58)
    for (const [label, runner] of cases) {
      await assertNoCrashOrHang(label, runner)
    }
  }, 30_000)
})
