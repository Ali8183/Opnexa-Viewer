import { createSign, generateKeyPairSync } from 'node:crypto'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  openLegacyFormatFile,
  parseCalendarOrContactText,
  parseCertificateBuffer,
  parseEmlText,
  parseHarText,
  parseJsonlText,
  parseLnkBuffer,
  parsePlistBuffer,
  parsePlaylistText,
  parseRegistryText,
  parseShortcutIniText,
  parseSubtitleText,
  parseTorrentBuffer
} from './legacyFormats'

function derLen(len: number): Buffer {
  if (len < 128) return Buffer.from([len])
  if (len < 256) return Buffer.from([0x81, len])
  return Buffer.from([0x82, len >> 8, len & 0xff])
}

function derTlv(tag: number, content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([tag]), derLen(content.length), content])
}

function createSelfSignedX509Der(): Buffer {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const spki = publicKey.export({ type: 'spki', format: 'der' }) as Buffer
  const algId = Buffer.from([
    0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x0b, 0x05, 0x00
  ]) // sha256WithRSAEncryption
  const cnVal = derTlv(0x0c, Buffer.from('test.example.local', 'utf8'))
  const atv = derTlv(0x30, Buffer.concat([Buffer.from([0x06, 0x03, 0x55, 0x04, 0x03]), cnVal]))
  const name = derTlv(0x30, derTlv(0x31, atv))
  const validity = derTlv(
    0x30,
    Buffer.concat([
      derTlv(0x17, Buffer.from('260101000000Z', 'ascii')),
      derTlv(0x17, Buffer.from('300101000000Z', 'ascii'))
    ])
  )
  const tbs = derTlv(
    0x30,
    Buffer.concat([
      derTlv(0xa0, derTlv(0x02, Buffer.from([2]))),
      derTlv(0x02, Buffer.from([1])),
      algId,
      name,
      validity,
      name,
      spki
    ])
  )
  const signer = createSign('sha256')
  signer.update(tbs)
  const sig = signer.sign(privateKey)
  const sigBitString = derTlv(0x03, Buffer.concat([Buffer.from([0x00]), sig]))
  return derTlv(0x30, Buffer.concat([tbs, algId, sigBitString]))
}

function createMinimalLnk(relativePath: string, workingDir: string): Buffer {
  const hdr = Buffer.alloc(76, 0)
  hdr.writeUInt32LE(0x0000004c, 0)
  hdr.set([0x01, 0x14, 0x02, 0x00], 4)
  hdr.writeUInt32LE(0x08 | 0x10 | 0x80, 20) // HasRelativePath | HasWorkingDir | IsUnicode

  const encodeStr = (s: string): Buffer => {
    const strBuf = Buffer.from(s, 'utf16le')
    const len = Buffer.alloc(2)
    len.writeUInt16LE(s.length, 0)
    return Buffer.concat([len, strBuf])
  }
  return Buffer.concat([hdr, encodeStr(relativePath), encodeStr(workingDir)])
}

describe('legacy and rare format parsers', () => {
  let directory: string

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'legacy-test-'))
  })

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true })
  })

  it('parses torrent bencode metadata and file list', () => {
    const bencode = Buffer.from(
      'd8:announce24:https://tracker.test/ann4:infod6:lengthi1024e4:name8:demo.iso12:piece lengthi16384e6:pieces0:ee',
      'ascii'
    )
    const doc = parseTorrentBuffer(bencode)
    expect(doc.subKind).toBe('torrent')
    if (doc.subKind === 'torrent') {
      expect(doc.title).toBe('demo.iso')
      expect(doc.table?.rows[0]).toEqual(['demo.iso', `${(1024).toLocaleString()} B`])
    }
  })

  it('parses .ics calendar and .vcf contact files', () => {
    const ics =
      'BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:Review\nDTSTART:20261206T100000Z\nEND:VEVENT\nEND:VCALENDAR\n'
    const icsDoc = parseCalendarOrContactText(ics, false)
    expect(icsDoc.subKind).toBe('calendar')
    if (icsDoc.subKind === 'calendar') {
      expect(icsDoc.table?.rows[0]?.[0]).toBe('Review')
    }

    const vcf = 'BEGIN:VCARD\nFN:Ada Lovelace\nEMAIL:ada@example.org\nTEL:+12345\nEND:VCARD\n'
    const vcfDoc = parseCalendarOrContactText(vcf, true)
    expect(vcfDoc.subKind).toBe('contact')
    if (vcfDoc.subKind === 'contact') {
      expect(vcfDoc.table?.rows[0]?.[0]).toBe('Ada Lovelace')
    }
  })

  it('parses multipart .eml headers, HTML body, and attachments', async () => {
    const eml = [
      'From: alice@example.com',
      'To: bob@example.com',
      'Subject: Test Multipart',
      'Content-Type: multipart/mixed; boundary="BOUND"',
      '',
      '--BOUND',
      'Content-Type: text/html; charset="utf-8"',
      '',
      '<p>Hello <b>World</b></p><script>alert(1)</script>',
      '--BOUND',
      'Content-Type: text/plain',
      'Content-Disposition: attachment; filename="note.txt"',
      '',
      'attachment bytes',
      '--BOUND--'
    ].join('\r\n')

    const filePath = join(directory, 'örnek &; ileti (çğıöşü).eml')
    await writeFile(filePath, eml, 'utf8')
    const doc = await openLegacyFormatFile(filePath)
    expect(doc.subKind).toBe('email')
    if (doc.subKind === 'email') {
      expect(doc.title).toBe('Test Multipart')
      expect(doc.htmlBody).toContain('<p>Hello <b>World</b></p>')
      expect(doc.attachments).toContainEqual({
        filename: 'note.txt',
        mimeType: 'text/plain',
        size: 16
      })
    }
  })

  it('parses XML/binary .plist, .reg, .lnk, and .url/.desktop files safely', () => {
    const xmlPlist = `<?xml version="1.0"?><plist version="1.0"><dict><key>App</key><string>Demo</string></dict></plist>`
    const plistDoc = parsePlistBuffer(Buffer.from(xmlPlist, 'utf8'))
    expect(plistDoc.subKind).toBe('plist')
    if (plistDoc.subKind === 'plist') expect(plistDoc.rawJson).toContain('Demo')

    const xxePlist = `<!DOCTYPE plist [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><plist><string>&xxe;</string></plist>`
    expect(() => parsePlistBuffer(Buffer.from(xxePlist, 'utf8'))).toThrow(/ENTITY/)

    const reg =
      'Windows Registry Editor Version 5.00\r\n\r\n[HKEY_CURRENT_USER\\Test]\r\n"Key"="Val"\r\n'
    expect(parseRegistryText(reg).subKind).toBe('registry')

    const lnkDoc = parseLnkBuffer(createMinimalLnk('..\\bin\\app.exe', 'C:\\Work'))
    if (lnkDoc.subKind === 'shortcut') {
      expect(lnkDoc.summary[0]?.value).toBe('..\\bin\\app.exe')
    }

    const urlDoc = parseShortcutIniText('[InternetShortcut]\nURL=https://example.org\n', 'url')
    expect(urlDoc.subKind).toBe('shortcut')
  })

  it('parses X.509 certificates and masks private keys in .pem files', () => {
    const der = createSelfSignedX509Der()
    const certDoc = parseCertificateBuffer(der)
    expect(certDoc.subKind).toBe('certificate')
    if (certDoc.subKind === 'certificate') {
      expect(certDoc.summary.some((item) => item.value.includes('test.example.local'))).toBe(true)
    }

    const pemWithKey =
      '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC=\n-----END PRIVATE KEY-----\n'
    const keyDoc = parseCertificateBuffer(Buffer.from(pemWithKey, 'utf8'))
    if (keyDoc.subKind === 'certificate') {
      expect(keyDoc.summary.some((item) => item.value.includes('GİZLENDİ'))).toBe(true)
      expect(JSON.stringify(keyDoc)).not.toContain('MIIEvQIBADAN')
    }
  })

  it('parses .har, .jsonl, .srt/.vtt/.ass, and .m3u/.pls files', () => {
    const har = JSON.stringify({
      log: {
        entries: [
          {
            time: 12.3,
            request: { method: 'GET', url: 'https://a.test' },
            response: { status: 200, content: { mimeType: 'text/html' } }
          }
        ]
      }
    })
    expect(parseHarText(har).subKind).toBe('har')

    const jsonlDoc = parseJsonlText('{"id":1,"name":"first"}\n{"id":2,"name":"second"}\n')
    expect(jsonlDoc.subKind).toBe('jsonl')
    if (jsonlDoc.subKind === 'jsonl') expect(jsonlDoc.table?.rows).toHaveLength(2)

    const srt = '1\n00:00:01,000 --> 00:00:03,000\nMerhaba\n'
    expect(parseSubtitleText(srt, 'srt').subKind).toBe('subtitle')

    const m3u = '#EXTM3U\n#EXTINF:120,Track One\n/music/track1.mp3\n'
    expect(parsePlaylistText(m3u, 'm3u').subKind).toBe('playlist')
  })

  it('throws clean errors on corrupt legacy files so UI can fall back to Analiz', () => {
    expect(() => parseTorrentBuffer(Buffer.from('not bencode'))).toThrow()
    expect(() => parseCalendarOrContactText('bad', false)).toThrow()
    expect(() => parseCalendarOrContactText('bad', true)).toThrow()
    expect(() => parseEmlText('no headers at all')).toThrow()
    expect(() => parsePlistBuffer(Buffer.from('not plist'))).toThrow()
    expect(() => parseRegistryText('not reg')).toThrow()
    expect(() => parseLnkBuffer(Buffer.from('not lnk'))).toThrow()
    expect(() => parseShortcutIniText('not ini', 'url')).toThrow()
    expect(() => parseCertificateBuffer(Buffer.from('not cert'))).toThrow()
    expect(() => parseHarText('{}')).toThrow()
    expect(() => parseJsonlText('')).toThrow()
    expect(() => parseSubtitleText('no cues', 'srt')).toThrow()
    expect(() => parsePlaylistText('#EXTM3U\n', 'm3u')).toThrow()
  })
})
