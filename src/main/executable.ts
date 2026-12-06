import { open } from 'node:fs/promises'
import { extname } from 'node:path'
import * as elfy from 'elfy'
import * as macho from 'macho'
import { Format, NtExecutable, NtExecutableResource } from 'pe-library'
import { listZipEntries, readZipEntry } from './archive'
import { calculateShannonEntropy } from './analysis'
import type {
  ExecutableDocument,
  ExecutableExport,
  ExecutableImport,
  ExecutableResource,
  ExecutableSection
} from '../shared/types'

export const MAX_EXECUTABLE_BYTES = 32 * 1024 * 1024
const MAX_SECTIONS = 256
const MAX_IMPORTS = 1000
const MAX_EXPORTS = 1000
const MAX_RESOURCES = 500
const MAX_FAT_SLICES = 16
const MAX_MACH_COMMANDS = 4096
const PARSE_DEADLINE_MS = 5000

const PE_MACHINE_NAMES: Record<number, string> = {
  0x014c: 'x86 (i386)',
  0x01c0: 'ARM',
  0x01c4: 'ARM Thumb-2',
  0x0200: 'IA-64',
  0x8664: 'x86-64 (AMD64)',
  0xaa64: 'ARM64 (AArch64)'
}

const PE_SUBSYSTEM_NAMES: Record<number, string> = {
  0: 'Bilinmiyor',
  1: 'Native (Sürücü)',
  2: 'Windows GUI',
  3: 'Windows Konsol (CUI)',
  5: 'OS/2 CUI',
  7: 'POSIX CUI',
  9: 'Windows CE GUI',
  10: 'EFI Uygulaması',
  11: 'EFI Boot Service Driver',
  12: 'EFI Runtime Driver',
  14: 'Xbox',
  16: 'Windows Boot Application'
}

const PE_SECTION_FLAGS: Array<[number, string]> = [
  [0x00000020, 'CODE'],
  [0x00000040, 'INITIALIZED_DATA'],
  [0x00000080, 'UNINITIALIZED_DATA'],
  [0x20000000, 'EXECUTE'],
  [0x40000000, 'READ'],
  [0x80000000, 'WRITE']
]

const RESOURCE_TYPE_NAMES: Record<number, string> = {
  1: 'RT_CURSOR',
  2: 'RT_BITMAP',
  3: 'RT_ICON',
  4: 'RT_MENU',
  5: 'RT_DIALOG',
  6: 'RT_STRING',
  9: 'RT_ACCELERATOR',
  10: 'RT_RCDATA',
  14: 'RT_GROUP_ICON',
  16: 'RT_VERSION',
  24: 'RT_MANIFEST'
}

function toHex(value: number | bigint): string {
  return `0x${value.toString(16)}`
}

function readCString(buffer: Buffer, offset: number, maxLength = 512): string {
  if (offset < 0 || offset >= buffer.length) return ''
  const endLimit = Math.min(buffer.length, offset + maxLength)
  let end = offset
  while (end < endLimit && buffer[end] !== 0) end += 1
  return buffer.subarray(offset, end).toString('utf8')
}

function readUnixTimestamp(seconds: number): string | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return null
  const date = new Date(seconds * 1000)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString()
}

function detectPePackerHints(sections: ExecutableSection[], buf: Buffer): string[] {
  const hints = new Set<string>()
  const knownPackers: Array<[RegExp, string]> = [
    [/^upx/i, 'UPX paketleyici bölümü tespit edildi'],
    [/^\.?aspack/i, 'ASPack paketleyici bölümü tespit edildi'],
    [/^\.?mpress/i, 'MPRESS paketleyici bölümü tespit edildi'],
    [/^\.?vmp/i, 'VMProtect koruma bölümü tespit edildi'],
    [/themida/i, 'Themida koruma ipucu tespit edildi'],
    [/^\.?nsp/i, 'NsPack bölümü tespit edildi']
  ]

  for (const section of sections) {
    for (const [pattern, label] of knownPackers) {
      if (pattern.test(section.name)) hints.add(label)
    }
    if (section.entropy > 7.2 && section.rawSize >= 512 && section.flags.includes('EXECUTE')) {
      hints.add(`Yüksek entropili çalıştırılabilir bölüm (${section.name}: ${section.entropy})`)
    }
  }

  if (buf.subarray(0, Math.min(buf.length, 4096)).includes(Buffer.from('UPX!'))) {
    hints.add('UPX! imzası bulundu')
  }
  return Array.from(hints)
}

function rvaToFileOffset(
  rva: number,
  sections: Array<{
    virtualAddress: number
    virtualSize: number
    sizeOfRawData: number
    pointerToRawData: number
  }>
): number | null {
  if (rva <= 0) return null
  for (const section of sections) {
    const span = Math.max(section.virtualSize, section.sizeOfRawData)
    if (rva >= section.virtualAddress && rva < section.virtualAddress + span) {
      const offset = section.pointerToRawData + (rva - section.virtualAddress)
      return offset >= 0 ? offset : null
    }
  }
  return null
}

function parsePeImports(
  buf: Buffer,
  importRva: number,
  sections: Array<{
    virtualAddress: number
    virtualSize: number
    sizeOfRawData: number
    pointerToRawData: number
  }>,
  is32Bit: boolean,
  deadline: number
): { imports: ExecutableImport[]; truncated: boolean } {
  const imports: ExecutableImport[] = []
  let truncated = false
  const dirOffset = rvaToFileOffset(importRva, sections)
  if (dirOffset === null || dirOffset + 20 > buf.length) {
    return { imports, truncated }
  }

  const visitedDescriptors = new Set<number>()
  let cursor = dirOffset

  for (let dllIndex = 0; dllIndex < 512; dllIndex += 1) {
    if (Date.now() > deadline || cursor + 20 > buf.length || visitedDescriptors.has(cursor)) break
    visitedDescriptors.add(cursor)

    const originalFirstThunk = buf.readUInt32LE(cursor)
    const nameRva = buf.readUInt32LE(cursor + 12)
    const firstThunk = buf.readUInt32LE(cursor + 16)
    cursor += 20

    if (originalFirstThunk === 0 && nameRva === 0 && firstThunk === 0) break

    const nameOffset = rvaToFileOffset(nameRva, sections)
    const library =
      nameOffset !== null ? readCString(buf, nameOffset) || '(isimsiz)' : '(geçersiz RVA)'

    const thunkRva = originalFirstThunk !== 0 ? originalFirstThunk : firstThunk
    const thunkOffset = rvaToFileOffset(thunkRva, sections)
    if (thunkOffset === null) continue

    const entrySize = is32Bit ? 4 : 8
    const visitedThunks = new Set<number>()
    let thunkCursor = thunkOffset

    for (let symIndex = 0; symIndex < MAX_IMPORTS; symIndex += 1) {
      if (
        Date.now() > deadline ||
        thunkCursor + entrySize > buf.length ||
        visitedThunks.has(thunkCursor)
      ) {
        break
      }
      visitedThunks.add(thunkCursor)

      let isOrdinal: boolean
      let ordinal: number
      let hintNameRva: number

      if (is32Bit) {
        const value = buf.readUInt32LE(thunkCursor)
        if (value === 0) break
        isOrdinal = (value & 0x80000000) !== 0
        ordinal = value & 0xffff
        hintNameRva = value & 0x7fffffff
      } else {
        const value = buf.readBigUInt64LE(thunkCursor)
        if (value === 0n) break
        isOrdinal = (value & 0x8000000000000000n) !== 0n
        ordinal = Number(value & 0xffffn)
        hintNameRva = Number(value & 0x7fffffffn)
      }
      thunkCursor += entrySize

      if (imports.length >= MAX_IMPORTS) {
        truncated = true
        return { imports, truncated }
      }

      if (isOrdinal) {
        imports.push({ library, symbol: `Ordinal #${ordinal}` })
      } else {
        const hintOffset = rvaToFileOffset(hintNameRva, sections)
        const symbol =
          hintOffset !== null && hintOffset + 2 < buf.length
            ? readCString(buf, hintOffset + 2) || '(isimsiz)'
            : '(geçersiz sembol)'
        imports.push({ library, symbol })
      }
    }
  }

  return { imports, truncated }
}

function parsePeExports(
  buf: Buffer,
  exportRva: number,
  sections: Array<{
    virtualAddress: number
    virtualSize: number
    sizeOfRawData: number
    pointerToRawData: number
  }>,
  deadline: number
): { exports: ExecutableExport[]; truncated: boolean } {
  const exports: ExecutableExport[] = []
  let truncated = false
  const dirOffset = rvaToFileOffset(exportRva, sections)
  if (dirOffset === null || dirOffset + 40 > buf.length) {
    return { exports, truncated }
  }

  const ordinalBase = buf.readUInt32LE(dirOffset + 16)
  const numberOfFunctions = Math.min(buf.readUInt32LE(dirOffset + 20), MAX_EXPORTS + 1)
  const numberOfNames = Math.min(buf.readUInt32LE(dirOffset + 24), MAX_EXPORTS + 1)
  const functionsRva = buf.readUInt32LE(dirOffset + 28)
  const namesRva = buf.readUInt32LE(dirOffset + 32)
  const ordinalsRva = buf.readUInt32LE(dirOffset + 36)

  const functionsOffset = rvaToFileOffset(functionsRva, sections)
  const namesOffset = rvaToFileOffset(namesRva, sections)
  const ordinalsOffset = rvaToFileOffset(ordinalsRva, sections)

  const ordinalToName = new Map<number, string>()
  if (namesOffset !== null && ordinalsOffset !== null) {
    for (let i = 0; i < numberOfNames; i += 1) {
      if (Date.now() > deadline) break
      if (namesOffset + (i + 1) * 4 > buf.length || ordinalsOffset + (i + 1) * 2 > buf.length) {
        break
      }
      const namePtr = buf.readUInt32LE(namesOffset + i * 4)
      const ordinalIdx = buf.readUInt16LE(ordinalsOffset + i * 2)
      const nameOff = rvaToFileOffset(namePtr, sections)
      if (nameOff !== null) {
        ordinalToName.set(
          ordinalIdx,
          readCString(buf, nameOff) || `Ordinal #${ordinalBase + ordinalIdx}`
        )
      }
    }
  }

  if (functionsOffset !== null) {
    for (let i = 0; i < numberOfFunctions; i += 1) {
      if (Date.now() > deadline || functionsOffset + (i + 1) * 4 > buf.length) break
      const fnRva = buf.readUInt32LE(functionsOffset + i * 4)
      if (fnRva === 0) continue
      if (exports.length >= MAX_EXPORTS) {
        truncated = true
        break
      }
      exports.push({
        name: ordinalToName.get(i) ?? `Ordinal #${ordinalBase + i}`,
        ordinal: ordinalBase + i,
        address: toHex(fnRva)
      })
    }
  }

  return { exports, truncated }
}

function parsePeBuffer(buf: Buffer, deadline: number): ExecutableDocument {
  const warnings: string[] = []
  if (buf.length < 64) {
    throw new Error('PE DOS başlığı eksik veya bozuk.')
  }

  const binaryView = Uint8Array.from(buf)
  const dosHeader = Format.ImageDosHeader.from(binaryView.buffer)
  if (!dosHeader.isValid()) {
    throw new Error('Geçersiz PE DOS imzası.')
  }
  const ntOffset = dosHeader.newHeaderAddress
  if (ntOffset < 64 || ntOffset + 24 > buf.length) {
    throw new Error('PE NT başlık konumu dosya sınırları dışında.')
  }

  const ntHeaders = Format.ImageNtHeaders.from(binaryView.buffer, ntOffset)
  if (!ntHeaders.isValid()) {
    throw new Error('Geçersiz PE NT başlık imzası.')
  }

  const fileHeader = ntHeaders.fileHeader
  if (fileHeader.numberOfSections > MAX_SECTIONS) {
    warnings.push(
      `Bölüm sayısı (${fileHeader.numberOfSections}) güvenlik sınırını (${MAX_SECTIONS}) aşıyor; başlık kısaltıldı.`
    )
  }

  let exe: NtExecutable | null = null
  if (fileHeader.numberOfSections <= MAX_SECTIONS) {
    try {
      exe = NtExecutable.from(buf, { ignoreCert: true })
    } catch (error) {
      warnings.push(
        `Tam PE gövdesi ayrıştırılamadı, yalnızca başlık bilgileri gösteriliyor: ${
          error instanceof Error ? error.message : 'Bilinmeyen hata'
        }`
      )
    }
  }

  const is32Bit = ntHeaders.is32bit()
  const optionalHeader = ntHeaders.optionalHeader
  const dataDirs = ntHeaders.optionalHeaderDataDirectory
  const machine = fileHeader.machine
  const architecture = PE_MACHINE_NAMES[machine] ?? `Bilinmeyen (${toHex(machine)})`
  const isDll = (fileHeader.characteristics & 0x2000) !== 0
  const baseSubsystem =
    PE_SUBSYSTEM_NAMES[optionalHeader.subsystem] ?? `Alt sistem ${optionalHeader.subsystem}`
  const subsystem = isDll ? `${baseSubsystem} (DLL)` : baseSubsystem
  const compileTime = readUnixTimestamp(fileHeader.timeDateStamp)
  const entryPoint = toHex(optionalHeader.addressOfEntryPoint)

  const clrDir = dataDirs.get(14)
  const isDotNet = Boolean(clrDir && clrDir.virtualAddress > 0 && clrDir.size > 0)
  const certDir = dataDirs.get(4)
  const hasDigitalSignature = Boolean(certDir && certDir.virtualAddress > 0 && certDir.size > 0)
  const signatureDetails = hasDigitalSignature
    ? `Authenticode sertifika tablosu mevcut (${certDir.size.toLocaleString()} bayt; kriptografik doğrulama yapılmaz)`
    : null

  const rawSectionInfos: Array<{
    name: string
    virtualAddress: number
    virtualSize: number
    sizeOfRawData: number
    pointerToRawData: number
    characteristics: number
  }> = []

  if (exe) {
    for (const sec of exe.getAllSections().slice(0, MAX_SECTIONS)) {
      rawSectionInfos.push(sec.info)
    }
  } else {
    const secOffset = ntHeaders.getSectionHeaderOffset()
    const count = Math.min(fileHeader.numberOfSections, MAX_SECTIONS)
    for (let i = 0; i < count; i += 1) {
      const off = secOffset + i * 40
      if (off + 40 > buf.length) break
      rawSectionInfos.push({
        name: readCString(buf, off, 8),
        virtualSize: buf.readUInt32LE(off + 8),
        virtualAddress: buf.readUInt32LE(off + 12),
        sizeOfRawData: buf.readUInt32LE(off + 16),
        pointerToRawData: buf.readUInt32LE(off + 20),
        characteristics: buf.readUInt32LE(off + 36)
      })
    }
  }

  const sections: ExecutableSection[] = rawSectionInfos.map((info) => {
    const start = Math.max(0, Math.min(buf.length, info.pointerToRawData))
    const end = Math.max(start, Math.min(buf.length, start + info.sizeOfRawData))
    const slice = buf.subarray(start, end)
    const flags = PE_SECTION_FLAGS.filter(([bit]) => (info.characteristics & bit) !== 0).map(
      ([, label]) => label
    )
    return {
      name: info.name || '(isimsiz)',
      virtualAddress: toHex(info.virtualAddress),
      virtualSize: info.virtualSize,
      rawSize: info.sizeOfRawData,
      entropy: calculateShannonEntropy(slice),
      flags
    }
  })

  const importDir = dataDirs.get(1)
  const { imports, truncated: importsTruncated } =
    importDir && importDir.virtualAddress > 0
      ? parsePeImports(buf, importDir.virtualAddress, rawSectionInfos, is32Bit, deadline)
      : { imports: [], truncated: false }

  const exportDir = dataDirs.get(0)
  const { exports, truncated: exportsTruncated } =
    exportDir && exportDir.virtualAddress > 0
      ? parsePeExports(buf, exportDir.virtualAddress, rawSectionInfos, deadline)
      : { exports: [], truncated: false }

  const resources: ExecutableResource[] = []
  let resourcesTruncated = false
  if (exe) {
    try {
      const resourceSet = NtExecutableResource.from(exe, true)
      for (const entry of resourceSet.entries) {
        if (resources.length >= MAX_RESOURCES) {
          resourcesTruncated = true
          break
        }
        const typeLabel =
          typeof entry.type === 'number'
            ? (RESOURCE_TYPE_NAMES[entry.type] ?? `Tip #${entry.type}`)
            : String(entry.type)
        resources.push({
          type: typeLabel,
          name: String(entry.id),
          language: String(entry.lang),
          size: entry.bin.byteLength
        })
      }
    } catch {
      warnings.push('PE kaynak tablosu okunamadı.')
    }
  }

  return {
    kind: 'executable',
    format: 'PE',
    architecture,
    subsystem,
    compileTime,
    entryPoint,
    isDotNet,
    hasDigitalSignature,
    signatureDetails,
    packerHints: detectPePackerHints(sections, buf),
    sections,
    imports,
    importsTruncated,
    exports,
    exportsTruncated,
    resources,
    resourcesTruncated,
    warnings
  }
}

function parseElfBuffer(buf: Buffer, deadline: number): ExecutableDocument {
  if (buf.length < 52) {
    throw new Error('ELF başlığı çok kısa veya kesik.')
  }
  const elfClass = buf[4]
  const is64 = elfClass === 2
  const isLe = buf[5] === 1
  if ((elfClass !== 1 && elfClass !== 2) || (buf[5] !== 1 && buf[5] !== 2)) {
    throw new Error('Geçersiz ELF sınıfı veya bayt sırası.')
  }

  const readU16 = (off: number): number => (isLe ? buf.readUInt16LE(off) : buf.readUInt16BE(off))
  const phnum = readU16(is64 ? 56 : 44)
  const shnum = readU16(is64 ? 60 : 48)
  if (phnum > 1024 || shnum > 4096) {
    throw new Error('ELF program/bölüm sayısı güvenlik sınırını aşıyor.')
  }

  const parsed = elfy.parse(buf)
  const warnings: string[] = []
  const rawSections = parsed.body.sections.slice(0, MAX_SECTIONS)
  if (parsed.body.sections.length > MAX_SECTIONS) {
    warnings.push(`Bölüm listesi ${MAX_SECTIONS} ile sınırlandı.`)
  }

  const sections: ExecutableSection[] = rawSections.map((sec) => ({
    name: sec.name || '(isimsiz)',
    virtualAddress: toHex(sec.addr ?? 0),
    virtualSize: sec.size ?? 0,
    rawSize: sec.data?.length ?? 0,
    entropy: calculateShannonEntropy(sec.data ?? Buffer.alloc(0)),
    flags: Object.entries(sec.flags ?? {})
      .filter(([, enabled]) => Boolean(enabled))
      .map(([flag]) => flag.toUpperCase())
  }))

  const imports: ExecutableImport[] = []
  const exports: ExecutableExport[] = []
  let importsTruncated = false
  let exportsTruncated = false

  // DT_NEEDED dinamik kütüphaneleri
  for (const sec of parsed.body.sections) {
    if (Date.now() > deadline) break
    if (sec.type === 'dynamic' && sec.data && sec.data.length > 0) {
      const strSec = parsed.body.sections[sec.link]
      if (!strSec?.data) continue
      const entrySize = is64 ? 16 : 8
      for (let off = 0; off + entrySize <= sec.data.length; off += entrySize) {
        const tag = is64
          ? Number(isLe ? sec.data.readBigInt64LE(off) : sec.data.readBigInt64BE(off))
          : isLe
            ? sec.data.readInt32LE(off)
            : sec.data.readInt32BE(off)
        if (tag === 0) break
        if (tag === 1) {
          const val = is64
            ? Number(isLe ? sec.data.readBigUInt64LE(off + 8) : sec.data.readBigUInt64BE(off + 8))
            : isLe
              ? sec.data.readUInt32LE(off + 4)
              : sec.data.readUInt32BE(off + 4)
          const libName = readCString(strSec.data, val)
          if (libName) {
            if (imports.length < MAX_IMPORTS)
              imports.push({ library: libName, symbol: '(DT_NEEDED)' })
            else importsTruncated = true
          }
        }
      }
    }
  }

  // Sembol tabloları (.dynsym / .symtab)
  for (const sec of parsed.body.sections) {
    if (Date.now() > deadline) break
    if ((sec.type === 'dynsym' || sec.type === 'symtab') && sec.data && sec.data.length > 0) {
      const strSec = parsed.body.sections[sec.link]
      if (!strSec?.data) continue
      const entrySize = is64 ? 24 : 16
      for (let off = 0; off + entrySize <= sec.data.length; off += entrySize) {
        const stName = isLe ? sec.data.readUInt32LE(off) : sec.data.readUInt32BE(off)
        if (stName === 0) continue
        const symbolName = readCString(strSec.data, stName)
        if (!symbolName) continue

        const stInfo = is64 ? sec.data[off + 4] : sec.data[off + 12]
        const stShndx = is64
          ? isLe
            ? sec.data.readUInt16LE(off + 6)
            : sec.data.readUInt16BE(off + 6)
          : isLe
            ? sec.data.readUInt16LE(off + 14)
            : sec.data.readUInt16BE(off + 14)
        const stValue = is64
          ? isLe
            ? sec.data.readBigUInt64LE(off + 8)
            : sec.data.readBigUInt64BE(off + 8)
          : BigInt(isLe ? sec.data.readUInt32LE(off + 4) : sec.data.readUInt32BE(off + 4))

        const bind = stInfo >> 4
        if (stShndx === 0) {
          if (imports.length < MAX_IMPORTS) {
            imports.push({ library: sec.name || 'ELF', symbol: symbolName })
          } else {
            importsTruncated = true
          }
        } else if (bind === 1 || bind === 2) {
          if (exports.length < MAX_EXPORTS) {
            exports.push({ name: symbolName, address: toHex(stValue) })
          } else {
            exportsTruncated = true
          }
        }
      }
    }
  }

  const packerHints: string[] = []
  if (buf.subarray(0, Math.min(buf.length, 4096)).includes(Buffer.from('UPX!'))) {
    packerHints.push('UPX! imzası bulundu')
  }
  for (const sec of sections) {
    if (sec.entropy > 7.2 && sec.rawSize >= 512 && sec.flags.includes('EXECINSTR')) {
      packerHints.push(`Yüksek entropili çalıştırılabilir bölüm (${sec.name}: ${sec.entropy})`)
    }
  }

  return {
    kind: 'executable',
    format: 'ELF',
    architecture: `${parsed.machine ?? 'Bilinmeyen'} (${parsed.class}-bit ${parsed.endian.toUpperCase()})`,
    subsystem: `${parsed.type ?? 'ELF'} / ${parsed.osabi ?? 'System V'}`,
    compileTime: null,
    entryPoint: toHex(parsed.entry ?? 0),
    isDotNet: false,
    hasDigitalSignature: false,
    signatureDetails: null,
    packerHints,
    sections,
    imports,
    importsTruncated,
    exports,
    exportsTruncated,
    resources: [],
    resourcesTruncated: false,
    warnings
  }
}

function validateMachOCommandsBeforeParse(slice: Buffer): void {
  if (slice.length < 28) throw new Error('Mach-O başlığı çok kısa.')
  const magic = slice.readUInt32LE(0)
  const is64 = magic === 0xfeedfacf || magic === 0xcffaedfe
  const isBe = (magic & 0xff) === 0xfe
  const headerSize = is64 ? 32 : 28
  if (slice.length < headerSize) throw new Error('Mach-O 64-bit başlığı eksik.')

  const readU32 = (off: number): number =>
    isBe ? slice.readUInt32BE(off) : slice.readUInt32LE(off)
  const ncmds = readU32(16)
  if (ncmds > MAX_MACH_COMMANDS) {
    throw new Error(`Mach-O load command sayısı (${ncmds}) sınırı aşıyor.`)
  }

  const align = is64 ? 8 : 4
  let offset = headerSize
  for (let i = 0; i < ncmds; i += 1) {
    if (offset + 8 > slice.length) {
      throw new Error('Mach-O load command dosya sınırını aşıyor.')
    }
    const cmdSize = readU32(offset + 4)
    if (cmdSize < 8 || offset + cmdSize > slice.length) {
      throw new Error('Mach-O load command boyutu geçersiz veya döngüsel.')
    }
    offset += cmdSize
    if (offset & (align - 1)) {
      offset += align - (offset & (align - 1))
    }
  }
}

function parseSingleMachOSlice(
  slice: Buffer,
  warnings: string[]
): {
  arch: string
  filetype: string
  sections: ExecutableSection[]
  imports: ExecutableImport[]
  hasSignature: boolean
} {
  validateMachOCommandsBeforeParse(slice)
  const parsed = macho.parse(slice)
  const sections: ExecutableSection[] = []
  const imports: ExecutableImport[] = []
  let hasSignature = false

  for (const cmd of parsed.cmds) {
    if (cmd.type === 'code_signature') {
      hasSignature = true
    }
    if (
      (cmd.type === 'load_dylib' ||
        cmd.type === 'load_weak_dylib' ||
        cmd.type === 'reexport_dylib') &&
      cmd.name
    ) {
      if (imports.length < MAX_IMPORTS) {
        imports.push({ library: cmd.name, symbol: `(${cmd.type})` })
      }
    }
    if ((cmd.type === 'segment' || cmd.type === 'segment_64') && Array.isArray(cmd.sections)) {
      for (const sec of cmd.sections) {
        if (sections.length >= MAX_SECTIONS) {
          warnings.push(`Bölüm sayısı ${MAX_SECTIONS} ile sınırlandı.`)
          break
        }
        const start = Math.max(0, Math.min(slice.length, sec.offset ?? 0))
        const end = Math.max(start, Math.min(slice.length, start + (sec.size ?? 0)))
        sections.push({
          name: `${sec.segname}.${sec.sectname}`,
          virtualAddress: toHex(sec.addr ?? 0),
          virtualSize: sec.size ?? 0,
          rawSize: end - start,
          entropy: calculateShannonEntropy(slice.subarray(start, end)),
          flags: [toHex(sec.flags ?? 0)]
        })
      }
    }
  }

  return {
    arch: `${parsed.cpu.type ?? 'Bilinmeyen'} (${parsed.bits}-bit)`,
    filetype: parsed.filetype ?? 'Mach-O',
    sections,
    imports,
    hasSignature
  }
}

function parseMachOBuffer(buf: Buffer): ExecutableDocument {
  if (buf.length < 8) throw new Error('Mach-O dosyası çok kısa.')
  const magicBe = buf.readUInt32BE(0)
  const warnings: string[] = []

  // Universal / Fat binary (0xCAFEBABE, nfat_arch makul sınırda)
  if (magicBe === 0xcafebabe || magicBe === 0xbebafeca) {
    const isBe = magicBe === 0xcafebabe
    const nfat = isBe ? buf.readUInt32BE(4) : buf.readUInt32LE(4)
    if (nfat === 0 || nfat > 32) {
      throw new Error('Geçersiz Universal Mach-O dilim sayısı.')
    }
    const sliceCount = Math.min(nfat, MAX_FAT_SLICES)
    const archs: string[] = []
    const sections: ExecutableSection[] = []
    const imports: ExecutableImport[] = []
    let hasSignature = false
    let filetype = 'Universal Mach-O'

    for (let i = 0; i < sliceCount; i += 1) {
      const entryOffset = 8 + i * 20
      if (entryOffset + 20 > buf.length) break
      const sliceOffset = isBe
        ? buf.readUInt32BE(entryOffset + 8)
        : buf.readUInt32LE(entryOffset + 8)
      const sliceSize = isBe
        ? buf.readUInt32BE(entryOffset + 12)
        : buf.readUInt32LE(entryOffset + 12)
      if (sliceOffset < 8 || sliceOffset + sliceSize > buf.length) {
        warnings.push(`Fat Mach-O dilimi #${i + 1} dosya sınırları dışında.`)
        continue
      }
      const res = parseSingleMachOSlice(
        buf.subarray(sliceOffset, sliceOffset + sliceSize),
        warnings
      )
      archs.push(res.arch)
      filetype = res.filetype
      hasSignature = hasSignature || res.hasSignature
      for (const s of res.sections) {
        if (sections.length < MAX_SECTIONS) sections.push(s)
      }
      for (const imp of res.imports) {
        if (imports.length < MAX_IMPORTS) imports.push(imp)
      }
    }

    return {
      kind: 'executable',
      format: 'Mach-O',
      architecture: `Universal (${archs.join(', ') || 'boş'})`,
      subsystem: filetype,
      compileTime: null,
      entryPoint: null,
      isDotNet: false,
      hasDigitalSignature: hasSignature,
      signatureDetails: hasSignature
        ? 'LC_CODE_SIGNATURE komutu mevcut (doğrulama yapılmaz)'
        : null,
      packerHints: [],
      sections,
      imports,
      importsTruncated: false,
      exports: [],
      exportsTruncated: false,
      resources: [],
      resourcesTruncated: false,
      warnings
    }
  }

  const single = parseSingleMachOSlice(buf, warnings)
  return {
    kind: 'executable',
    format: 'Mach-O',
    architecture: single.arch,
    subsystem: single.filetype,
    compileTime: null,
    entryPoint: null,
    isDotNet: false,
    hasDigitalSignature: single.hasSignature,
    signatureDetails: single.hasSignature
      ? 'LC_CODE_SIGNATURE komutu mevcut (doğrulama yapılmaz)'
      : null,
    packerHints: [],
    sections: single.sections,
    imports: single.imports,
    importsTruncated: false,
    exports: [],
    exportsTruncated: false,
    resources: [],
    resourcesTruncated: false,
    warnings
  }
}

function readLeb128(buf: Buffer, offset: number): { value: number; nextOffset: number } {
  let result = 0
  let shift = 0
  let pos = offset
  for (let i = 0; i < 5; i += 1) {
    if (pos >= buf.length) throw new Error('WASM LEB128 beklenmedik şekilde kesildi.')
    const byte = buf[pos]
    pos += 1
    result |= (byte & 0x7f) << shift
    if ((byte & 0x80) === 0) return { value: result >>> 0, nextOffset: pos }
    shift += 7
  }
  throw new Error('Geçersiz WASM LEB128 kodlaması.')
}

const WASM_SECTION_NAMES: Record<number, string> = {
  0: 'custom',
  1: 'type',
  2: 'import',
  3: 'function',
  4: 'table',
  5: 'memory',
  6: 'global',
  7: 'export',
  8: 'start',
  9: 'element',
  10: 'code',
  11: 'data',
  12: 'datacount'
}

function parseWasmBuffer(buf: Buffer): ExecutableDocument {
  if (buf.length < 8 || buf.subarray(0, 4).toString('binary') !== '\x00asm') {
    throw new Error('Geçersiz WebAssembly başlığı.')
  }
  const version = buf.readUInt32LE(4)
  const sections: ExecutableSection[] = []
  const imports: ExecutableImport[] = []
  const exports: ExecutableExport[] = []
  const warnings: string[] = []
  let importsTruncated = false
  let exportsTruncated = false

  let offset = 8
  while (offset < buf.length && sections.length < MAX_SECTIONS) {
    const id = buf[offset]
    offset += 1
    const sizeInfo = readLeb128(buf, offset)
    const sectionSize = sizeInfo.value
    const payloadStart = sizeInfo.nextOffset
    if (payloadStart + sectionSize > buf.length) {
      warnings.push('WASM bölümü dosya sonunu aşıyor; okuma durduruldu.')
      break
    }
    const payload = buf.subarray(payloadStart, payloadStart + sectionSize)
    let name = WASM_SECTION_NAMES[id] ?? `section_${id}`

    if (id === 0 && payload.length > 0) {
      try {
        const nameLen = readLeb128(payload, 0)
        if (nameLen.nextOffset + nameLen.value <= payload.length) {
          name = `custom:${payload.subarray(nameLen.nextOffset, nameLen.nextOffset + nameLen.value).toString('utf8')}`
        }
      } catch {
        // Özel bölüm adı okunamazsa varsayılan ad korunur
      }
    } else if (id === 2) {
      try {
        const countInfo = readLeb128(payload, 0)
        let pos = countInfo.nextOffset
        for (let i = 0; i < Math.min(countInfo.value, MAX_IMPORTS + 1); i += 1) {
          const modLen = readLeb128(payload, pos)
          const modName = payload
            .subarray(modLen.nextOffset, modLen.nextOffset + modLen.value)
            .toString('utf8')
          pos = modLen.nextOffset + modLen.value
          const fieldLen = readLeb128(payload, pos)
          const fieldName = payload
            .subarray(fieldLen.nextOffset, fieldLen.nextOffset + fieldLen.value)
            .toString('utf8')
          pos = fieldLen.nextOffset + fieldLen.value
          const kind = payload[pos]
          pos += 1
          if (kind === 0) pos = readLeb128(payload, pos).nextOffset
          else if (kind === 1) {
            pos += 1
            const flags = readLeb128(payload, pos)
            pos = readLeb128(payload, flags.nextOffset).nextOffset
            if ((flags.value & 1) !== 0) pos = readLeb128(payload, pos).nextOffset
          } else if (kind === 2) {
            const flags = readLeb128(payload, pos)
            pos = readLeb128(payload, flags.nextOffset).nextOffset
            if ((flags.value & 1) !== 0) pos = readLeb128(payload, pos).nextOffset
          } else if (kind === 3) {
            pos += 2
          } else break

          if (imports.length < MAX_IMPORTS) imports.push({ library: modName, symbol: fieldName })
          else importsTruncated = true
        }
      } catch {
        warnings.push('WASM import bölümü kısmen ayrıştırılabildi.')
      }
    } else if (id === 7) {
      try {
        const countInfo = readLeb128(payload, 0)
        let pos = countInfo.nextOffset
        for (let i = 0; i < Math.min(countInfo.value, MAX_EXPORTS + 1); i += 1) {
          const nameLen = readLeb128(payload, pos)
          const expName = payload
            .subarray(nameLen.nextOffset, nameLen.nextOffset + nameLen.value)
            .toString('utf8')
          pos = nameLen.nextOffset + nameLen.value
          pos += 1 // export kind
          const idxInfo = readLeb128(payload, pos)
          pos = idxInfo.nextOffset
          if (exports.length < MAX_EXPORTS) exports.push({ name: expName, ordinal: idxInfo.value })
          else exportsTruncated = true
        }
      } catch {
        warnings.push('WASM export bölümü kısmen ayrıştırılabildi.')
      }
    }

    sections.push({
      name,
      virtualAddress: toHex(payloadStart),
      virtualSize: sectionSize,
      rawSize: sectionSize,
      entropy: calculateShannonEntropy(payload),
      flags: [`ID:${id}`]
    })
    offset = payloadStart + sectionSize
  }

  return {
    kind: 'executable',
    format: 'WASM',
    architecture: 'WebAssembly (wasm32)',
    subsystem: `WASM Binary v${version}`,
    compileTime: null,
    entryPoint: null,
    isDotNet: false,
    hasDigitalSignature: false,
    signatureDetails: null,
    packerHints: [],
    sections,
    imports,
    importsTruncated,
    exports,
    exportsTruncated,
    resources: [],
    resourcesTruncated: false,
    warnings
  }
}

function parseJavaClassBuffer(buf: Buffer): ExecutableDocument {
  if (buf.length < 10 || buf.readUInt32BE(0) !== 0xcafebabe) {
    throw new Error('Geçersiz Java .class imzası.')
  }
  const minor = buf.readUInt16BE(4)
  const major = buf.readUInt16BE(6)
  const cpCount = buf.readUInt16BE(8)
  const javaVersion =
    major >= 45 ? `Java ${major - 44} (sınıf ${major}.${minor})` : `Sınıf ${major}.${minor}`

  return {
    kind: 'executable',
    format: 'Java Class',
    architecture: 'JVM Bytecode',
    subsystem: javaVersion,
    compileTime: null,
    entryPoint: null,
    isDotNet: false,
    hasDigitalSignature: false,
    signatureDetails: null,
    packerHints: [],
    sections: [
      {
        name: 'Constant Pool',
        virtualAddress: '0x0000000a',
        virtualSize: cpCount,
        rawSize: buf.length - 10,
        entropy: calculateShannonEntropy(buf),
        flags: [`Entries:${cpCount}`]
      }
    ],
    imports: [],
    importsTruncated: false,
    exports: [],
    exportsTruncated: false,
    resources: [],
    resourcesTruncated: false,
    warnings: []
  }
}

function parseDexBuffer(buf: Buffer): ExecutableDocument {
  if (buf.length < 112 || buf.subarray(0, 4).toString('ascii') !== 'dex\n') {
    throw new Error('Geçersiz Android DEX başlığı.')
  }
  const version = readCString(buf, 4, 4)
  const stringIdsSize = buf.readUInt32LE(56)
  const typeIdsSize = buf.readUInt32LE(64)
  const methodIdsSize = buf.readUInt32LE(88)
  const classDefsSize = buf.readUInt32LE(96)

  return {
    kind: 'executable',
    format: 'DEX',
    architecture: 'Dalvik / ART Bytecode',
    subsystem: `Android DEX v${version || '?'}`,
    compileTime: null,
    entryPoint: null,
    isDotNet: false,
    hasDigitalSignature: false,
    signatureDetails: null,
    packerHints: [],
    sections: [
      {
        name: 'DEX Tables',
        virtualAddress: '0x00000070',
        virtualSize: buf.readUInt32LE(32),
        rawSize: buf.length,
        entropy: calculateShannonEntropy(buf),
        flags: [
          `Strings:${stringIdsSize}`,
          `Types:${typeIdsSize}`,
          `Methods:${methodIdsSize}`,
          `Classes:${classDefsSize}`
        ]
      }
    ],
    imports: [],
    importsTruncated: false,
    exports: [],
    exportsTruncated: false,
    resources: [],
    resourcesTruncated: false,
    warnings: []
  }
}

async function parseJarOrApkFile(filePath: string, isApk: boolean): Promise<ExecutableDocument> {
  const listing = await listZipEntries(filePath)
  const warnings: string[] = []
  if (listing.truncated) {
    warnings.push('Arşiv girdileri 10.000 sınırında kesildi.')
  }

  const signatureEntries = listing.entries.filter((entry) =>
    /^META-INF\/[^/]+\.(rsa|dsa|ec|sf)$/i.test(entry.name)
  )
  let hasSignature = signatureEntries.length > 0

  if (isApk && !hasSignature) {
    // APK Signing Block v2/v3 imzası kontrolü (ZIP EOCD öncesinde "APK Sig Block 42")
    const file = await open(filePath, 'r')
    try {
      const { size } = await file.stat()
      const tailLength = Math.min(size, 64 * 1024)
      const tail = Buffer.allocUnsafe(tailLength)
      await file.read(tail, 0, tailLength, size - tailLength)
      if (tail.includes(Buffer.from('APK Sig Block 42'))) {
        hasSignature = true
      }
    } finally {
      await file.close()
    }
  }

  let manifestDetails: string | null = null
  if (!isApk) {
    const hasManifest = listing.entries.some((e) => e.name === 'META-INF/MANIFEST.MF')
    if (hasManifest) {
      try {
        const manifestBytes = await readZipEntry(filePath, 'META-INF/MANIFEST.MF', 256 * 1024)
        const manifestText = Buffer.from(manifestBytes).toString('utf8')
        const mainClass = manifestText.match(/^Main-Class:\s*(.+)$/im)?.[1]?.trim()
        if (mainClass) manifestDetails = `Main-Class: ${mainClass}`
      } catch {
        // Manifest okunamazsa devam et
      }
    }
  }

  const classCount = listing.entries.filter((e) => e.name.endsWith('.class')).length
  const dexEntries = listing.entries.filter((e) => /^classes\d*\.dex$/i.test(e.name))
  const resources: ExecutableResource[] = listing.entries
    .filter((e) => !e.isDirectory)
    .slice(0, MAX_RESOURCES)
    .map((entry) => ({
      type: extname(entry.name).slice(1).toUpperCase() || 'DOSYA',
      name: entry.name,
      language: '-',
      size: entry.size
    }))

  const sections: ExecutableSection[] = isApk
    ? dexEntries.map((dex) => ({
        name: dex.name,
        virtualAddress: '-',
        virtualSize: dex.size,
        rawSize: dex.size,
        entropy: 0,
        flags: ['DEX']
      }))
    : [
        {
          name: 'JAR İçeriği',
          virtualAddress: '-',
          virtualSize: listing.entries.length,
          rawSize: listing.entries.reduce((acc, e) => acc + e.size, 0),
          entropy: 0,
          flags: [`Sınıflar:${classCount}`]
        }
      ]

  return {
    kind: 'executable',
    format: isApk ? 'APK' : 'JAR',
    architecture: isApk ? 'Android (APK / Dalvik-ART)' : 'JVM Arşivi (JAR)',
    subsystem: manifestDetails ?? (isApk ? 'Android Uygulama Paketi' : 'Java Archive'),
    compileTime: null,
    entryPoint: null,
    isDotNet: false,
    hasDigitalSignature: hasSignature,
    signatureDetails: hasSignature
      ? signatureEntries.length > 0
        ? `META-INF imzası bulundu (${signatureEntries.map((e) => e.name).join(', ')})`
        : 'APK Signature Block v2/v3 imzası mevcut (doğrulama yapılmaz)'
      : null,
    packerHints: [],
    sections,
    imports: [],
    importsTruncated: false,
    exports: [],
    exportsTruncated: false,
    resources,
    resourcesTruncated: listing.entries.filter((e) => !e.isDirectory).length > MAX_RESOURCES,
    warnings
  }
}

export async function parseExecutableFile(filePath: string): Promise<ExecutableDocument> {
  const deadline = Date.now() + PARSE_DEADLINE_MS
  const extension = extname(filePath).slice(1).toLowerCase()

  const file = await open(filePath, 'r')
  let buffer: Buffer
  try {
    const { size } = await file.stat()
    const readSize = Math.min(size, MAX_EXECUTABLE_BYTES)
    buffer = Buffer.allocUnsafe(readSize)
    const { bytesRead } = await file.read(buffer, 0, readSize, 0)
    buffer = buffer.subarray(0, bytesRead)
  } finally {
    await file.close()
  }

  if (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (extension === 'jar' || extension === 'war' || extension === 'apk')
  ) {
    return parseJarOrApkFile(filePath, extension === 'apk')
  }

  if (buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a) {
    return parsePeBuffer(buffer, deadline)
  }

  if (
    buffer.length >= 4 &&
    buffer[0] === 0x7f &&
    buffer[1] === 0x45 &&
    buffer[2] === 0x4c &&
    buffer[3] === 0x46
  ) {
    return parseElfBuffer(buffer, deadline)
  }

  if (buffer.length >= 4 && buffer.subarray(0, 4).toString('binary') === '\x00asm') {
    return parseWasmBuffer(buffer)
  }

  if (buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === 'dex\n') {
    return parseDexBuffer(buffer)
  }

  if (buffer.length >= 8 && buffer.readUInt32BE(0) === 0xcafebabe) {
    const majorOrNfat = buffer.readUInt32BE(4)
    if (majorOrNfat >= 1 && majorOrNfat <= 32) {
      return parseMachOBuffer(buffer)
    }
    return parseJavaClassBuffer(buffer)
  }

  if (buffer.length >= 4) {
    const magic = buffer.readUInt32LE(0)
    if (
      magic === 0xfeedface ||
      magic === 0xcefaedfe ||
      magic === 0xfeedfacf ||
      magic === 0xcffaedfe ||
      buffer.readUInt32BE(0) === 0xbebafeca
    ) {
      return parseMachOBuffer(buffer)
    }
  }

  if (extension === 'jar' || extension === 'war' || extension === 'apk') {
    return parseJarOrApkFile(filePath, extension === 'apk')
  }

  throw new Error('Desteklenen veya geçerli bir çalıştırılabilir dosya başlığı bulunamadı.')
}
