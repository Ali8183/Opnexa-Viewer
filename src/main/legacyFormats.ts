import { X509Certificate } from 'node:crypto'
import { open } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import * as bplist from 'bplist-parser'
import { XMLParser } from 'fast-xml-parser'
import { decodeText } from './textEncoding'
import type { LegacyAttachment, LegacyDocument, LegacyKeyValue } from '../shared/types'

const MAX_LEGACY_BYTES = 32 * 1024 * 1024
const MAX_BENCODE_DEPTH = 32
const MAX_TABLE_ROWS = 2000

function decodeBencode(buf: Buffer): unknown {
  let pos = 0

  const parseValue = (depth: number): unknown => {
    if (depth > MAX_BENCODE_DEPTH) {
      throw new Error('Bencode derinlik sınırı aşıldı.')
    }
    if (pos >= buf.length) {
      throw new Error('Beklenmeyen Bencode dosya sonu.')
    }
    const ch = buf[pos]

    if (ch === 0x69) {
      // 'i<int>e'
      pos += 1
      const end = buf.indexOf(0x65, pos)
      if (end < 0) throw new Error('Geçersiz Bencode tam sayı sonlandırıcısı.')
      const numStr = buf.subarray(pos, end).toString('ascii')
      if (!/^-?\d+$/.test(numStr)) throw new Error('Geçersiz Bencode tam sayısı.')
      pos = end + 1
      return Number(numStr)
    }

    if (ch === 0x6c) {
      // 'l...e'
      pos += 1
      const list: unknown[] = []
      while (pos < buf.length && buf[pos] !== 0x65) {
        list.push(parseValue(depth + 1))
      }
      if (pos >= buf.length || buf[pos] !== 0x65) {
        throw new Error('Kapatılmamış Bencode listesi.')
      }
      pos += 1
      return list
    }

    if (ch === 0x64) {
      // 'd...e'
      pos += 1
      const dict: Record<string, unknown> = {}
      while (pos < buf.length && buf[pos] !== 0x65) {
        const keyRaw = parseValue(depth + 1)
        const key = Buffer.isBuffer(keyRaw) ? keyRaw.toString('utf8') : String(keyRaw)
        const val = parseValue(depth + 1)
        if (key !== '__proto__' && key !== 'constructor' && key !== 'prototype') {
          dict[key] = val
        }
      }
      if (pos >= buf.length || buf[pos] !== 0x65) {
        throw new Error('Kapatılmamış Bencode sözlüğü.')
      }
      pos += 1
      return dict
    }

    if (ch >= 0x30 && ch <= 0x39) {
      const colon = buf.indexOf(0x3a, pos)
      if (colon < 0) throw new Error('Geçersiz Bencode bayt dizisi uzunluğu.')
      const lenStr = buf.subarray(pos, colon).toString('ascii')
      if (!/^\d+$/.test(lenStr)) throw new Error('Geçersiz Bencode uzunluk değeri.')
      const len = Number.parseInt(lenStr, 10)
      const start = colon + 1
      if (start + len > buf.length) throw new Error('Bencode bayt dizisi dosya sınırını aşıyor.')
      pos = start + len
      return buf.subarray(start, pos)
    }

    throw new Error('Geçersiz Bencode belirteci.')
  }

  const root = parseValue(0)
  if (!root || typeof root !== 'object' || Array.isArray(root) || Buffer.isBuffer(root)) {
    throw new Error('Torrent kök nesnesi bir Bencode sözlüğü değil.')
  }
  return root
}

function bencodeStr(val: unknown): string {
  if (Buffer.isBuffer(val)) return val.toString('utf8')
  if (typeof val === 'string' || typeof val === 'number') return String(val)
  return ''
}

export function parseTorrentBuffer(buf: Buffer): LegacyDocument {
  const root = decodeBencode(buf) as Record<string, unknown>
  const info = root.info as Record<string, unknown> | undefined
  if (!info || typeof info !== 'object') {
    throw new Error('Torrent info sözlüğü eksik.')
  }

  const name = bencodeStr(info.name) || '(isimsiz torrent)'
  const announce = bencodeStr(root.announce)
  const announceList = Array.isArray(root['announce-list'])
    ? (root['announce-list'] as unknown[])
        .flatMap((tier) => (Array.isArray(tier) ? tier.map(bencodeStr) : [bencodeStr(tier)]))
        .filter(Boolean)
    : []
  const trackers = Array.from(new Set([announce, ...announceList].filter(Boolean)))

  const rows: string[][] = []
  let totalSize = 0
  if (Array.isArray(info.files)) {
    for (const fileItem of info.files.slice(0, MAX_TABLE_ROWS)) {
      const f = fileItem as Record<string, unknown>
      const len = typeof f.length === 'number' ? f.length : 0
      totalSize += len
      const pathParts = Array.isArray(f.path) ? f.path.map(bencodeStr) : []
      rows.push([pathParts.join('/') || '(dosya)', `${len.toLocaleString()} B`])
    }
  } else if (typeof info.length === 'number') {
    totalSize = info.length
    rows.push([name, `${info.length.toLocaleString()} B`])
  } else {
    throw new Error('Torrent dosya boyut bilgisi eksik.')
  }

  const createdUnix = typeof root['creation date'] === 'number' ? root['creation date'] : null
  const summary: LegacyKeyValue[] = [
    { key: 'Ad', value: name },
    { key: 'Toplam Boyut', value: `${totalSize.toLocaleString()} bayt` },
    { key: 'İzleyiciler (Trackers)', value: trackers.join(', ') || '—' },
    {
      key: 'Oluşturulma',
      value: createdUnix ? new Date(createdUnix * 1000).toISOString() : '—'
    },
    ...(root.comment ? [{ key: 'Açıklama', value: bencodeStr(root.comment) }] : [])
  ]

  return {
    kind: 'legacy',
    subKind: 'torrent',
    title: name,
    summary,
    table: {
      columns: ['Dosya Yolu', 'Boyut'],
      rows,
      truncated: Array.isArray(info.files) && info.files.length > MAX_TABLE_ROWS
    },
    warnings: []
  }
}

function unfoldIcsLines(text: string): string[] {
  return text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)
}

export function parseCalendarOrContactText(text: string, isVcard: boolean): LegacyDocument {
  const lines = unfoldIcsLines(text).filter((l) => l.trim().length > 0)
  if (isVcard) {
    if (!lines.some((l) => l.toUpperCase().startsWith('BEGIN:VCARD'))) {
      throw new Error('Geçerli vCard (BEGIN:VCARD) başlığı bulunamadı.')
    }
    const rows: string[][] = []
    let current = { fn: '', email: '', tel: '', org: '' }
    for (const line of lines) {
      const upper = line.toUpperCase()
      if (upper === 'BEGIN:VCARD') current = { fn: '', email: '', tel: '', org: '' }
      else if (upper === 'END:VCARD')
        rows.push([current.fn || '—', current.email || '—', current.tel || '—', current.org || '—'])
      else {
        const sep = line.indexOf(':')
        if (sep < 0) continue
        const key = line.slice(0, sep).split(';')[0].toUpperCase()
        const val = line.slice(sep + 1).trim()
        if (key === 'FN') current.fn = val
        else if (key === 'EMAIL') current.email = current.email ? `${current.email}, ${val}` : val
        else if (key === 'TEL') current.tel = current.tel ? `${current.tel}, ${val}` : val
        else if (key === 'ORG') current.org = val
      }
      if (rows.length >= MAX_TABLE_ROWS) break
    }
    return {
      kind: 'legacy',
      subKind: 'contact',
      title: 'vCard Kişileri',
      summary: [{ key: 'Kişi Sayısı', value: String(rows.length) }],
      table: { columns: ['Ad Soyad', 'E-posta', 'Telefon', 'Kurum'], rows },
      warnings: []
    }
  }

  if (!lines.some((l) => l.toUpperCase().startsWith('BEGIN:VCALENDAR'))) {
    throw new Error('Geçerli iCalendar (BEGIN:VCALENDAR) başlığı bulunamadı.')
  }
  const rows: string[][] = []
  let inEvent = false
  let ev = { summary: '', start: '', end: '', location: '' }
  for (const line of lines) {
    const upper = line.toUpperCase()
    if (upper === 'BEGIN:VEVENT') {
      inEvent = true
      ev = { summary: '', start: '', end: '', location: '' }
    } else if (upper === 'END:VEVENT' && inEvent) {
      inEvent = false
      rows.push([ev.summary || '—', ev.start || '—', ev.end || '—', ev.location || '—'])
      if (rows.length >= MAX_TABLE_ROWS) break
    } else if (inEvent) {
      const sep = line.indexOf(':')
      if (sep < 0) continue
      const key = line.slice(0, sep).split(';')[0].toUpperCase()
      const val = line.slice(sep + 1).trim()
      if (key === 'SUMMARY') ev.summary = val
      else if (key === 'DTSTART') ev.start = val
      else if (key === 'DTEND') ev.end = val
      else if (key === 'LOCATION') ev.location = val
    }
  }
  return {
    kind: 'legacy',
    subKind: 'calendar',
    title: 'iCalendar Etkinlikleri',
    summary: [{ key: 'Etkinlik Sayısı', value: String(rows.length) }],
    table: { columns: ['Başlık', 'Başlangıç', 'Bitiş', 'Konum'], rows },
    warnings: []
  }
}

function decodeQuotedPrintable(input: string): string {
  const joined = input.replace(/=\r?\n/g, '')
  const bytes: number[] = []
  for (let i = 0; i < joined.length; i += 1) {
    if (joined[i] === '=' && /^[0-9a-fA-F]{2}$/.test(joined.slice(i + 1, i + 3))) {
      bytes.push(Number.parseInt(joined.slice(i + 1, i + 3), 16))
      i += 2
    } else {
      bytes.push(joined.charCodeAt(i) & 0xff)
    }
  }
  return Buffer.from(bytes).toString('utf8')
}

function decodeMimePartBody(rawBody: string, transferEncoding: string): Buffer {
  const enc = transferEncoding.trim().toLowerCase()
  if (enc === 'base64') {
    return Buffer.from(rawBody.replace(/\s+/g, ''), 'base64')
  }
  if (enc === 'quoted-printable') {
    return Buffer.from(decodeQuotedPrintable(rawBody), 'utf8')
  }
  return Buffer.from(rawBody, 'utf8')
}

function splitHeadersAndBody(raw: string): { headers: Record<string, string>; body: string } {
  const match = /\r?\n\r?\n/.exec(raw)
  const headerPart = match ? raw.slice(0, match.index) : raw
  const body = match ? raw.slice(match.index + match[0].length) : ''
  const unfolded = headerPart.replace(/\r?\n[ \t]+/g, ' ')
  const headers: Record<string, string> = {}
  for (const line of unfolded.split(/\r?\n/)) {
    const colon = line.indexOf(':')
    if (colon <= 0) continue
    const key = line.slice(0, colon).trim().toLowerCase()
    const val = line.slice(colon + 1).trim()
    if (!headers[key]) headers[key] = val
  }
  return { headers, body }
}

export function parseEmlText(raw: string): LegacyDocument {
  const { headers } = splitHeadersAndBody(raw)
  if (!headers['from'] && !headers['subject'] && !headers['date'] && !headers['content-type']) {
    throw new Error('Geçerli EML (RFC 5322) başlıkları bulunamadı.')
  }

  let textBody: string | null = null
  let htmlBody: string | null = null
  const attachments: LegacyAttachment[] = []

  const walkPart = (partRaw: string, depth: number): void => {
    if (depth > 8) return
    const part = splitHeadersAndBody(partRaw)
    const ct = part.headers['content-type'] ?? 'text/plain'
    const cte = part.headers['content-transfer-encoding'] ?? ''
    const disp = part.headers['content-disposition'] ?? ''
    const boundary =
      ct.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i)?.[1] ??
      ct.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i)?.[2]

    if (boundary && ct.toLowerCase().includes('multipart/')) {
      const segments = part.body.split(`--${boundary}`)
      for (const seg of segments.slice(1)) {
        if (seg.startsWith('--')) break
        walkPart(seg.replace(/^\r?\n/, '').replace(/\r?\n$/, ''), depth + 1)
      }
      return
    }

    const decodedBuf = decodeMimePartBody(part.body, cte)
    const filename =
      disp.match(/filename="?([^";\r\n]+)"?/i)?.[1] ??
      ct.match(/name="?([^";\r\n]+)"?/i)?.[1] ??
      null

    if (
      disp.toLowerCase().includes('attachment') ||
      (filename && !ct.toLowerCase().startsWith('text/'))
    ) {
      attachments.push({
        filename: filename ?? 'ek-dosya',
        mimeType: ct.split(';')[0].trim(),
        size: decodedBuf.length
      })
      return
    }

    if (ct.toLowerCase().includes('text/html') && !htmlBody) {
      htmlBody = decodedBuf.toString('utf8')
    } else if (ct.toLowerCase().includes('text/plain') && !textBody) {
      textBody = decodedBuf.toString('utf8')
    } else if (!textBody && !htmlBody) {
      textBody = decodedBuf.toString('utf8')
    }
  }

  walkPart(raw, 0)

  const displayHeaders: LegacyKeyValue[] = [
    { key: 'Konu', value: headers['subject'] ?? '—' },
    { key: 'Kimden', value: headers['from'] ?? '—' },
    { key: 'Kime', value: headers['to'] ?? '—' },
    { key: 'Tarih', value: headers['date'] ?? '—' }
  ]

  return {
    kind: 'legacy',
    subKind: 'email',
    title: headers['subject'] || 'E-posta İletisi',
    headers: displayHeaders,
    textBody,
    htmlBody,
    attachments,
    warnings: []
  }
}

export function parseMsgBuffer(buf: Buffer): LegacyDocument {
  if (
    buf.length < 512 ||
    buf[0] !== 0xd0 ||
    buf[1] !== 0xcf ||
    buf[2] !== 0x11 ||
    buf[3] !== 0xe0
  ) {
    throw new Error('Geçerli Outlook .msg (OLE2/CFB) imzası bulunamadı.')
  }
  // CFB içerisindeki okunabilir UTF-16LE metin bloklarından güvenli önizleme çıkarımı
  const extracted: string[] = []
  let current = ''
  for (let i = 512; i + 1 < buf.length && extracted.length < 40; i += 2) {
    const code = buf.readUInt16LE(i)
    if (code >= 0x20 && code <= 0x7e) {
      current += String.fromCharCode(code)
    } else {
      if (current.length >= 6) extracted.push(current)
      current = ''
    }
  }
  if (extracted.length === 0) {
    throw new Error('MSG içeriğinden okunabilir MAPI metni çıkarılamadı.')
  }
  return {
    kind: 'legacy',
    subKind: 'email',
    title: 'Outlook .msg İletisi',
    headers: [{ key: 'Biçim', value: 'Microsoft Outlook MSG (OLE2 Compound Binary)' }],
    textBody: extracted.join('\n'),
    htmlBody: null,
    attachments: [],
    warnings: ['MSG ikili kapsayıcısından çıkarılan okunabilir metin alanları gösteriliyor.']
  }
}

export function parsePlistBuffer(buf: Buffer): LegacyDocument {
  if (buf.length >= 6 && buf.subarray(0, 6).toString('ascii') === 'bplist') {
    const parsed = bplist.parseBuffer(buf)
    return {
      kind: 'legacy',
      subKind: 'plist',
      title: 'Binary Property List',
      summary: [{ key: 'Biçim', value: 'Apple Binary Plist (bplist)' }],
      rawJson: JSON.stringify(parsed[0] ?? parsed, null, 2),
      warnings: []
    }
  }

  const text = decodeText(buf).text
  if (/<!ENTITY\b/i.test(text)) {
    throw new Error('XML Plist içindeki ENTITY bildirimi güvenlik nedeniyle reddedildi.')
  }
  if (!text.includes('<plist')) {
    throw new Error('Geçerli XML veya binary Plist yapısı bulunamadı.')
  }
  const parser = new XMLParser({
    ignoreAttributes: false,
    processEntities: false
  })
  const parsed = parser.parse(text)
  return {
    kind: 'legacy',
    subKind: 'plist',
    title: 'XML Property List',
    summary: [{ key: 'Biçim', value: 'Apple XML Plist' }],
    rawJson: JSON.stringify(parsed, null, 2),
    warnings: []
  }
}

export function parseRegistryText(text: string): LegacyDocument {
  const lines = text.split(/\r?\n/)
  const firstNonEmpty = lines.find((l) => l.trim().length > 0)?.trim() ?? ''
  if (!/^Windows Registry Editor Version\s+|^REGEDIT4/i.test(firstNonEmpty)) {
    throw new Error('Geçerli Windows Kayıt Defteri (.reg) başlığı bulunamadı.')
  }

  const rows: string[][] = []
  let currentSection = ''
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith(';')) continue
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      currentSection = trimmed.slice(1, -1)
    } else {
      const eq = trimmed.indexOf('=')
      if (eq > 0 && currentSection) {
        rows.push([
          currentSection,
          trimmed.slice(0, eq).replace(/^"|"$/g, ''),
          trimmed.slice(eq + 1)
        ])
        if (rows.length >= MAX_TABLE_ROWS) break
      }
    }
  }
  return {
    kind: 'legacy',
    subKind: 'registry',
    title: 'Windows Kayıt Defteri Dosyası',
    summary: [
      { key: 'Başlık', value: firstNonEmpty },
      { key: 'Girdi Sayısı', value: String(rows.length) }
    ],
    table: { columns: ['Anahtar', 'Ad', 'Değer'], rows },
    warnings: []
  }
}

export function parseLnkBuffer(buf: Buffer): LegacyDocument {
  if (buf.length < 76 || buf.readUInt32LE(0) !== 0x0000004c) {
    throw new Error('Geçerli Windows Kısayol (.lnk) başlığı bulunamadı.')
  }
  const flags = buf.readUInt32LE(20)
  const hasLinkTargetIdList = (flags & 0x01) !== 0
  const hasLinkInfo = (flags & 0x02) !== 0
  const hasName = (flags & 0x04) !== 0
  const hasRelativePath = (flags & 0x08) !== 0
  const hasWorkingDir = (flags & 0x10) !== 0
  const hasArgs = (flags & 0x20) !== 0
  const isUnicode = (flags & 0x80) !== 0

  let cursor = 76
  if (hasLinkTargetIdList && cursor + 2 <= buf.length) {
    const idListSize = buf.readUInt16LE(cursor)
    cursor += 2 + idListSize
  }

  let localBasePath = ''
  if (hasLinkInfo && cursor + 4 <= buf.length) {
    const linkInfoSize = buf.readUInt32LE(cursor)
    if (linkInfoSize >= 28 && cursor + linkInfoSize <= buf.length) {
      const localBasePathOff = buf.readUInt32LE(cursor + 16)
      if (localBasePathOff > 0 && cursor + localBasePathOff < cursor + linkInfoSize) {
        const end = buf.indexOf(0, cursor + localBasePathOff)
        if (end > cursor + localBasePathOff) {
          localBasePath = buf.subarray(cursor + localBasePathOff, end).toString('utf8')
        }
      }
    }
    cursor += linkInfoSize
  }

  const readStringData = (): string => {
    if (cursor + 2 > buf.length) return ''
    const charCount = buf.readUInt16LE(cursor)
    cursor += 2
    const byteLen = isUnicode ? charCount * 2 : charCount
    if (cursor + byteLen > buf.length) return ''
    const slice = buf.subarray(cursor, cursor + byteLen)
    cursor += byteLen
    return isUnicode ? slice.toString('utf16le') : slice.toString('utf8')
  }

  const description = hasName ? readStringData() : ''
  const relativePath = hasRelativePath ? readStringData() : ''
  const workingDir = hasWorkingDir ? readStringData() : ''
  const args = hasArgs ? readStringData() : ''

  return {
    kind: 'legacy',
    subKind: 'shortcut',
    title: 'Windows Kısayolu (.lnk)',
    summary: [
      { key: 'Hedef Yol', value: localBasePath || relativePath || '—' },
      { key: 'Göreli Yol', value: relativePath || '—' },
      { key: 'Çalışma Klasörü', value: workingDir || '—' },
      { key: 'Argümanlar', value: args || '—' },
      { key: 'Açıklama', value: description || '—' }
    ],
    warnings: ['Kısayol hedefi yalnızca metin olarak gösterilir; çalıştırılmaz.']
  }
}

export function parseShortcutIniText(text: string, ext: string): LegacyDocument {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && !l.startsWith(';'))
  const expectedSection = ext === 'url' ? '[InternetShortcut]' : '[Desktop Entry]'
  if (!lines.some((l) => l.toLowerCase() === expectedSection.toLowerCase())) {
    throw new Error(`Geçerli ${expectedSection} bölümü bulunamadı.`)
  }
  const summary: LegacyKeyValue[] = []
  for (const line of lines) {
    if (line.startsWith('[')) continue
    const eq = line.indexOf('=')
    if (eq > 0) summary.push({ key: line.slice(0, eq).trim(), value: line.slice(eq + 1).trim() })
  }
  return {
    kind: 'legacy',
    subKind: 'shortcut',
    title: ext === 'url' ? 'İnternet Kısayolu (.url)' : 'Masaüstü Girdisi (.desktop)',
    summary,
    warnings: ['Bağlantı veya komut çalıştırılmaz; yalnızca yapılandırma alanları gösterilir.']
  }
}

export function parseCertificateBuffer(buf: Buffer): LegacyDocument {
  const text = buf.toString('utf8')
  const warnings: string[] = []
  const hasPrivateKey = /-----BEGIN [^-]*PRIVATE KEY-----/i.test(text)
  if (hasPrivateKey) {
    warnings.push(
      'Dosya özel anahtar (PRIVATE KEY) içeriyor; güvenlik amacıyla özel anahtar içeriği tamamen gizlendi.'
    )
  }

  // PEM içindeki ilk sertifika bloğunu ayıkla veya doğrudan DER dene
  const certMatch = text.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/)
  let cert: X509Certificate
  if (certMatch) {
    cert = new X509Certificate(certMatch[0])
  } else if (hasPrivateKey) {
    return {
      kind: 'legacy',
      subKind: 'certificate',
      title: 'PEM Özel Anahtar Dosyası (Maskelendi)',
      summary: [
        { key: 'Durum', value: 'Özel anahtar içeriği güvenlik amacıyla gizlendi' },
        { key: 'İçerik', value: '[ÖZEL ANAHTAR GİZLENDİ]' }
      ],
      warnings
    }
  } else {
    cert = new X509Certificate(buf)
  }

  return {
    kind: 'legacy',
    subKind: 'certificate',
    title: 'X.509 Sertifikası',
    summary: [
      { key: 'Konu (Subject)', value: cert.subject || '—' },
      { key: 'Düzenleyen (Issuer)', value: cert.issuer || '—' },
      { key: 'Geçerlilik Başlangıcı', value: cert.validFrom },
      { key: 'Geçerlilik Bitişi', value: cert.validTo },
      { key: 'Seri Numarası', value: cert.serialNumber },
      { key: 'SHA-256 Parmak İzi', value: cert.fingerprint256 },
      ...(cert.subjectAltName
        ? [{ key: 'Alternatif Adlar (SAN)', value: cert.subjectAltName }]
        : [])
    ],
    warnings
  }
}

export function parseHarText(text: string): LegacyDocument {
  const parsed = JSON.parse(text) as { log?: { entries?: Array<Record<string, unknown>> } }
  const entries = parsed?.log?.entries
  if (!Array.isArray(entries)) {
    throw new Error('Geçerli HAR (log.entries) yapısı bulunamadı.')
  }
  const rows: string[][] = entries.slice(0, MAX_TABLE_ROWS).map((entry) => {
    const req = (entry.request ?? {}) as Record<string, unknown>
    const res = (entry.response ?? {}) as Record<string, unknown>
    const content = (res.content ?? {}) as Record<string, unknown>
    return [
      String(req.method ?? '—'),
      String(req.url ?? '—'),
      String(res.status ?? '—'),
      String(content.mimeType ?? '—'),
      typeof entry.time === 'number' ? `${entry.time.toFixed(1)} ms` : '—'
    ]
  })
  return {
    kind: 'legacy',
    subKind: 'har',
    title: 'HTTP Arşivi (HAR)',
    summary: [{ key: 'İstek Sayısı', value: String(entries.length) }],
    table: {
      columns: ['Metot', 'URL', 'Durum', 'MIME', 'Süre'],
      rows,
      truncated: entries.length > MAX_TABLE_ROWS
    },
    warnings: []
  }
}

export function parseJsonlText(text: string): LegacyDocument {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0)
  if (lines.length === 0) throw new Error('JSONL dosyası boş.')

  const parsedRows: Array<Record<string, unknown>> = []
  const columnSet = new Set<string>()

  for (const line of lines.slice(0, MAX_TABLE_ROWS)) {
    const item = JSON.parse(line) as unknown
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const obj = item as Record<string, unknown>
      for (const k of Object.keys(obj)) columnSet.add(k)
      parsedRows.push(obj)
    } else {
      columnSet.add('value')
      parsedRows.push({ value: item })
    }
  }

  const columns = Array.from(columnSet).slice(0, 32)
  const rows = parsedRows.map((row) =>
    columns.map((col) => {
      const val = row[col]
      if (val === undefined || val === null) return ''
      return typeof val === 'object' ? JSON.stringify(val) : String(val)
    })
  )

  return {
    kind: 'legacy',
    subKind: 'jsonl',
    title: 'JSON Lines (JSONL / NDJSON)',
    summary: [{ key: 'Satır Sayısı', value: String(lines.length) }],
    table: { columns, rows, truncated: lines.length > MAX_TABLE_ROWS },
    warnings: []
  }
}

export function parseSubtitleText(text: string, ext: string): LegacyDocument {
  const normalized = ext.toLowerCase()
  const rows: string[][] = []

  if (text.includes('\u0000')) {
    throw new Error('İkili altyazı dosyası metin olarak açılamıyor; Hex görünümünü kullanın.')
  }

  if (normalized === 'ass' || normalized === 'ssa') {
    if (!text.includes('[Events]') && !text.includes('Dialogue:')) {
      throw new Error('Geçerli ASS/SSA altyazı bölümü bulunamadı.')
    }
    let idx = 1
    for (const line of text.split(/\r?\n/)) {
      if (!line.startsWith('Dialogue:')) continue
      const parts = line.slice('Dialogue:'.length).split(',')
      if (parts.length >= 10) {
        const start = parts[1].trim()
        const end = parts[2].trim()
        const content = parts
          .slice(9)
          .join(',')
          .replace(/\{[^}]*\}/g, '')
          .replace(/\\N/g, ' ')
          .trim()
        rows.push([String(idx++), start, end, content])
      }
      if (rows.length >= MAX_TABLE_ROWS) break
    }
  } else if (normalized === 'sub') {
    let idx = 1
    const lines = text.split(/\r?\n/)
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i].trim()
      const microdvd = /^\{(\d+)\}\{(\d+)\}(.*)$/.exec(line)
      if (microdvd) {
        rows.push([
          String(idx++),
          `kare ${microdvd[1]}`,
          `kare ${microdvd[2]}`,
          microdvd[3].replace(/\|/g, ' ').trim()
        ])
      } else {
        const subviewer = /^(\d{2}:\d{2}:\d{2}\.\d+),(\d{2}:\d{2}:\d{2}\.\d+)$/.exec(line)
        if (subviewer) {
          const captionLines: string[] = []
          while (i + 1 < lines.length && lines[i + 1].trim() !== '') {
            i += 1
            captionLines.push(lines[i].trim())
          }
          rows.push([String(idx++), subviewer[1], subviewer[2], captionLines.join(' ')])
        }
      }
      if (rows.length >= MAX_TABLE_ROWS) break
    }
  } else {
    if (normalized === 'vtt' && !text.trimStart().startsWith('WEBVTT')) {
      throw new Error('Geçerli WebVTT (WEBVTT) başlığı bulunamadı.')
    }
    const blocks = text.replace(/\r\n/g, '\n').split(/\n{2,}/)
    let idx = 1
    for (const block of blocks) {
      const lines = block
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
      const timeIdx = lines.findIndex((l) => l.includes('-->'))
      if (timeIdx < 0) continue
      const [start, end] = lines[timeIdx].split('-->').map((p) => p.trim().split(' ')[0])
      const caption = lines.slice(timeIdx + 1).join(' ')
      rows.push([String(idx++), start, end, caption])
      if (rows.length >= MAX_TABLE_ROWS) break
    }
  }

  if (rows.length === 0) {
    throw new Error('Altyazı dosyasında geçerli zaman kodlu satır bulunamadı.')
  }

  return {
    kind: 'legacy',
    subKind: 'subtitle',
    title: `Altyazı (${normalized.toUpperCase()})`,
    summary: [{ key: 'Satır Sayısı', value: String(rows.length) }],
    table: { columns: ['#', 'Başlangıç', 'Bitiş', 'Metin'], rows },
    warnings: []
  }
}

export function parsePlaylistText(text: string, ext: string): LegacyDocument {
  const normalized = ext.toLowerCase()
  const rows: string[][] = []
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  if (normalized === 'xspf') {
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) {
      throw new Error('XSPF içinde DTD/harici varlık bildirimi güvenlik nedeniyle engellendi.')
    }
    const parser = new XMLParser({ ignoreAttributes: true, processEntities: false })
    const parsed = parser.parse(text) as {
      playlist?: { trackList?: { track?: unknown } }
    }
    const rawTracks = parsed?.playlist?.trackList?.track
    const trackList = Array.isArray(rawTracks) ? rawTracks : rawTracks ? [rawTracks] : []
    for (const entry of trackList.slice(0, MAX_TABLE_ROWS)) {
      if (typeof entry !== 'object' || entry === null) continue
      const rec = entry as Record<string, unknown>
      const title = typeof rec.title === 'string' ? rec.title : '—'
      const duration =
        typeof rec.duration === 'number'
          ? `${Math.round(rec.duration / 1000)} sn`
          : typeof rec.duration === 'string'
            ? rec.duration
            : '—'
      const loc = typeof rec.location === 'string' ? rec.location : '—'
      rows.push([title, duration, loc])
    }
  } else if (normalized === 'pls') {
    if (!lines.some((l) => l.toLowerCase() === '[playlist]')) {
      throw new Error('Geçerli PLS ([playlist]) başlığı bulunamadı.')
    }
    const files = new Map<string, string>()
    const titles = new Map<string, string>()
    const lengths = new Map<string, string>()
    for (const line of lines) {
      const m = /^(File|Title|Length)(\d+)=(.*)$/i.exec(line)
      if (!m) continue
      const kind = m[1].toLowerCase()
      if (kind === 'file') files.set(m[2], m[3])
      else if (kind === 'title') titles.set(m[2], m[3])
      else lengths.set(m[2], m[3])
    }
    for (const [id, uri] of files.entries()) {
      rows.push([titles.get(id) ?? `Parça ${id}`, lengths.get(id) ?? '—', uri])
    }
  } else {
    let pendingTitle = '—'
    let pendingDuration = '—'
    for (const line of lines) {
      if (line.startsWith('#EXTINF:')) {
        const rest = line.slice('#EXTINF:'.length)
        const comma = rest.indexOf(',')
        pendingDuration = comma >= 0 ? `${rest.slice(0, comma).trim()} sn` : rest.trim()
        pendingTitle = comma >= 0 ? rest.slice(comma + 1).trim() || '—' : '—'
      } else if (!line.startsWith('#')) {
        rows.push([pendingTitle, pendingDuration, line])
        pendingTitle = '—'
        pendingDuration = '—'
      }
      if (rows.length >= MAX_TABLE_ROWS) break
    }
  }

  if (rows.length === 0) {
    throw new Error('Oynatma listesinde medya girdisi bulunamadı.')
  }

  return {
    kind: 'legacy',
    subKind: 'playlist',
    title: `Oynatma Listesi (${normalized.toUpperCase()})`,
    summary: [{ key: 'Öğe Sayısı', value: String(rows.length) }],
    table: { columns: ['Başlık', 'Süre', 'Konum / URI'], rows },
    warnings: ['Liste öğeleri yalnızca salt okunur gösterilir; ağ isteği yapılmaz.']
  }
}

export function parseMboxText(text: string): LegacyDocument {
  const chunks = text.split(/(?:^|\r?\n)From (?=\S)/)
  const messages = chunks.slice(1, 201)
  if (messages.length === 0 && !text.startsWith('From ')) {
    throw new Error('Geçerli MBOX ileti sınırı ("From ") bulunamadı.')
  }

  const rows: string[][] = []
  messages.forEach((rawMessage, index) => {
    const splitMatch = /\r?\n\r?\n/.exec(rawMessage)
    const headerBlock = splitMatch ? rawMessage.slice(0, splitMatch.index) : rawMessage
    const bodyBlock = splitMatch ? rawMessage.slice(splitMatch.index + splitMatch[0].length) : ''
    let fromVal = '—'
    let subjectVal = '(Konu yok)'
    let dateVal = '—'
    for (const line of headerBlock.split(/\r?\n/)) {
      const colon = line.indexOf(':')
      if (colon <= 0) continue
      const key = line.slice(0, colon).trim().toLowerCase()
      const value = line.slice(colon + 1).trim()
      if (key === 'from' && fromVal === '—') fromVal = value
      else if (key === 'subject' && subjectVal === '(Konu yok)') subjectVal = value
      else if (key === 'date' && dateVal === '—') dateVal = value
    }
    const snippet = bodyBlock.replace(/\s+/g, ' ').trim().slice(0, 120) || '—'
    rows.push([String(index + 1), fromVal, subjectVal, dateVal, snippet])
  })

  if (rows.length === 0) {
    throw new Error('MBOX arşivinde görüntülenecek ileti bulunamadı.')
  }

  return {
    kind: 'legacy',
    subKind: 'email-archive',
    title: 'MBOX E-Posta Arşivi',
    summary: [
      { key: 'Listelenen İleti', value: String(rows.length) },
      { key: 'Durum', value: chunks.length - 1 > 200 ? 'İlk 200 ileti gösteriliyor' : 'Tam liste' }
    ],
    table: {
      columns: ['#', 'Gönderen', 'Konu', 'Tarih', 'Özet'],
      rows,
      truncated: chunks.length - 1 > 200
    },
    warnings: ['Uzak görseller ve betikler yüklenmez; yalnızca düz metin başlık/özet gösterilir.']
  }
}

export async function openLegacyFormatFile(filePath: string): Promise<LegacyDocument> {
  const ext = extname(filePath).slice(1).toLowerCase()

  const file = await open(filePath, 'r')
  let buf: Buffer
  try {
    const { size } = await file.stat()
    if (size > MAX_LEGACY_BYTES) {
      throw new RangeError('Dosya 32 MB önizleme sınırını aşıyor.')
    }
    buf = Buffer.allocUnsafe(size)
    const { bytesRead } = await file.read(buf, 0, size, 0)
    buf = buf.subarray(0, bytesRead)
  } finally {
    await file.close()
  }

  if (ext === 'torrent') return parseTorrentBuffer(buf)
  if (ext === 'ics') return parseCalendarOrContactText(decodeText(buf).text, false)
  if (ext === 'vcf') return parseCalendarOrContactText(decodeText(buf).text, true)
  if (ext === 'eml') return parseEmlText(decodeText(buf).text)
  if (ext === 'mbox') return parseMboxText(decodeText(buf).text)
  if (ext === 'msg') return parseMsgBuffer(buf)
  if (ext === 'plist') return parsePlistBuffer(buf)
  if (ext === 'reg') return parseRegistryText(decodeText(buf).text)
  if (ext === 'lnk') return parseLnkBuffer(buf)
  if (ext === 'url' || ext === 'desktop') return parseShortcutIniText(decodeText(buf).text, ext)
  if (ext === 'pem' || ext === 'crt' || ext === 'cer' || ext === 'der')
    return parseCertificateBuffer(buf)
  if (ext === 'har') return parseHarText(decodeText(buf).text)
  if (ext === 'jsonl' || ext === 'ndjson') return parseJsonlText(decodeText(buf).text)
  if (ext === 'srt' || ext === 'vtt' || ext === 'ass' || ext === 'ssa' || ext === 'sub')
    return parseSubtitleText(decodeText(buf).text, ext)
  if (ext === 'm3u' || ext === 'm3u8' || ext === 'pls' || ext === 'xspf')
    return parsePlaylistText(decodeText(buf).text, ext)

  throw new TypeError(`Desteklenmeyen dosya uzantısı (${basename(filePath)}).`)
}
