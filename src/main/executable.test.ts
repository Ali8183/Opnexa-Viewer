import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { parseExecutableFile } from './executable'

function createMinimalPe64(
  options: {
    sectionName?: string
    hasCertificate?: boolean
    withImportAndExport?: boolean
  } = {}
): Buffer {
  const buf = Buffer.alloc(0x800, 0)
  // DOS Header
  buf.write('MZ', 0, 'ascii')
  buf.writeUInt32LE(0x80, 0x3c) // e_lfanew

  // NT Signature
  buf.write('PE\0\0', 0x80, 'ascii')
  // File Header (0x84..0x97)
  buf.writeUInt16LE(0x8664, 0x84) // AMD64
  buf.writeUInt16LE(1, 0x86) // NumberOfSections
  buf.writeUInt32LE(1_700_000_000, 0x88) // TimeDateStamp
  buf.writeUInt16LE(0xf0, 0x94) // SizeOfOptionalHeader (PE32+)
  buf.writeUInt16LE(0x0022, 0x96) // Characteristics

  // Optional Header PE32+ (0x98..0x187)
  buf.writeUInt16LE(0x020b, 0x98) // Magic PE32+
  buf.writeUInt32LE(0x1000, 0x98 + 16) // AddressOfEntryPoint
  buf.writeBigUInt64LE(0x140000000n, 0x98 + 24) // ImageBase
  buf.writeUInt32LE(0x1000, 0x98 + 32) // SectionAlignment
  buf.writeUInt32LE(0x200, 0x98 + 36) // FileAlignment
  buf.writeUInt32LE(0x3000, 0x98 + 56) // SizeOfImage
  buf.writeUInt32LE(0x200, 0x98 + 60) // SizeOfHeaders
  buf.writeUInt16LE(3, 0x98 + 68) // Subsystem: Windows CUI
  buf.writeUInt32LE(16, 0x98 + 108) // NumberOfRvaAndSizes

  const dataDirStart = 0x98 + 112
  if (options.withImportAndExport) {
    // Export dir (index 0): RVA 0x1000, Size 40
    buf.writeUInt32LE(0x1000, dataDirStart)
    buf.writeUInt32LE(40, dataDirStart + 4)
    // Import dir (index 1): RVA 0x1100, Size 40
    buf.writeUInt32LE(0x1100, dataDirStart + 8)
    buf.writeUInt32LE(40, dataDirStart + 12)
  }
  if (options.hasCertificate) {
    // Certificate dir (index 4)
    buf.writeUInt32LE(0x600, dataDirStart + 4 * 8)
    buf.writeUInt32LE(128, dataDirStart + 4 * 8 + 4)
  }

  // Section Header 1 at 0x188 (40 bytes)
  const secOff = 0x188
  buf.write(options.sectionName ?? '.text', secOff, 'ascii')
  buf.writeUInt32LE(0x400, secOff + 8) // VirtualSize
  buf.writeUInt32LE(0x1000, secOff + 12) // VirtualAddress
  buf.writeUInt32LE(0x400, secOff + 16) // SizeOfRawData
  buf.writeUInt32LE(0x200, secOff + 20) // PointerToRawData
  buf.writeUInt32LE(0x60000020, secOff + 36) // CODE | EXECUTE | READ

  // Raw data for .text starts at 0x200 (mapped to RVA 0x1000)
  if (options.withImportAndExport) {
    // Export Directory at file offset 0x200 (RVA 0x1000)
    buf.writeUInt32LE(1, 0x200 + 16) // OrdinalBase = 1
    buf.writeUInt32LE(1, 0x200 + 20) // NumberOfFunctions = 1
    buf.writeUInt32LE(1, 0x200 + 24) // NumberOfNames = 1
    buf.writeUInt32LE(0x1040, 0x200 + 28) // AddressOfFunctions
    buf.writeUInt32LE(0x1044, 0x200 + 32) // AddressOfNames
    buf.writeUInt32LE(0x1048, 0x200 + 36) // AddressOfNameOrdinals
    buf.writeUInt32LE(0x1080, 0x240) // Func RVA
    buf.writeUInt32LE(0x1050, 0x244) // Name RVA
    buf.writeUInt16LE(0, 0x248) // Ordinal idx
    buf.write('ExportedFn\0', 0x250, 'ascii')

    // Import Directory at file offset 0x300 (RVA 0x1100)
    buf.writeUInt32LE(0x1140, 0x300) // OriginalFirstThunk
    buf.writeUInt32LE(0x1160, 0x300 + 12) // Name RVA
    buf.writeUInt32LE(0x1140, 0x300 + 16) // FirstThunk
    buf.writeBigUInt64LE(0x1180n, 0x340) // ILT entry -> Hint/Name at RVA 0x1180
    buf.write('KERNEL32.dll\0', 0x360, 'ascii')
    buf.writeUInt16LE(0, 0x380) // Hint
    buf.write('ExitProcess\0', 0x382, 'ascii')
  }

  return buf
}

function createMinimalElf64(): Buffer {
  // Header(64) + .text(16) + .shstrtab(32) + .dynstr(32) + .dynsym(48) + 5 section headers(320)
  const buf = Buffer.alloc(64 + 16 + 32 + 32 + 48 + 5 * 64, 0)
  // e_ident
  buf.set([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0], 0)
  buf.writeUInt16LE(2, 16) // ET_EXEC
  buf.writeUInt16LE(62, 18) // EM_X86_64
  buf.writeUInt32LE(1, 20)
  buf.writeBigUInt64LE(0x401000n, 24) // e_entry
  const shoff = 64 + 16 + 32 + 32 + 48
  buf.writeBigUInt64LE(BigInt(shoff), 40)
  buf.writeUInt16LE(64, 52)
  buf.writeUInt16LE(64, 58)
  buf.writeUInt16LE(5, 60) // shnum
  buf.writeUInt16LE(2, 62) // shstrndx = 2

  // .text at 64..80
  buf.set([0x90, 0xc3], 64)
  // .shstrtab at 80..112
  const shstr = '\0.text\0.shstrtab\0.dynstr\0.dynsym\0'
  buf.write(shstr, 80, 'ascii')
  // .dynstr at 112..144
  const dynstr = '\0printf\0main_export\0'
  buf.write(dynstr, 112, 'ascii')
  // .dynsym at 144..192 (2 entries * 24B): [0]=UND printf, [1]=GLOBAL DEFINED main_export
  // Entry 0 (offset 144): st_name=1, st_info=0x12 (GLOBAL|FUNC), st_shndx=0 (UND)
  buf.writeUInt32LE(1, 144)
  buf.writeUInt8(0x12, 144 + 4)
  buf.writeUInt16LE(0, 144 + 6)
  // Entry 1 (offset 168): st_name=8, st_info=0x12, st_shndx=1, st_value=0x401000
  buf.writeUInt32LE(8, 168)
  buf.writeUInt8(0x12, 168 + 4)
  buf.writeUInt16LE(1, 168 + 6)
  buf.writeBigUInt64LE(0x401000n, 168 + 8)

  // Section 0: NULL
  // Section 1: .text
  const s1 = shoff + 64
  buf.writeUInt32LE(1, s1) // .text
  buf.writeUInt32LE(1, s1 + 4) // SHT_PROGBITS
  buf.writeBigUInt64LE(6n, s1 + 8) // ALLOC | EXECINSTR
  buf.writeBigUInt64LE(0x401000n, s1 + 16)
  buf.writeBigUInt64LE(64n, s1 + 24)
  buf.writeBigUInt64LE(16n, s1 + 32)

  // Section 2: .shstrtab
  const s2 = shoff + 128
  buf.writeUInt32LE(7, s2)
  buf.writeUInt32LE(3, s2 + 4) // SHT_STRTAB
  buf.writeBigUInt64LE(80n, s2 + 24)
  buf.writeBigUInt64LE(32n, s2 + 32)

  // Section 3: .dynstr
  const s3 = shoff + 192
  buf.writeUInt32LE(17, s3)
  buf.writeUInt32LE(3, s3 + 4) // SHT_STRTAB
  buf.writeBigUInt64LE(112n, s3 + 24)
  buf.writeBigUInt64LE(32n, s3 + 32)

  // Section 4: .dynsym
  const s4 = shoff + 256
  buf.writeUInt32LE(25, s4)
  buf.writeUInt32LE(11, s4 + 4) // SHT_DYNSYM
  buf.writeBigUInt64LE(144n, s4 + 24)
  buf.writeBigUInt64LE(48n, s4 + 32)
  buf.writeUInt32LE(3, s4 + 40) // sh_link -> .dynstr (3)
  buf.writeBigUInt64LE(24n, s4 + 56) // sh_entsize

  return buf
}

function createMinimalMachO64(): Buffer {
  // Header(32) + LC_SEGMENT_64 (72 + 80 = 152) + LC_LOAD_DYLIB (32) + LC_CODE_SIGNATURE (16)
  const buf = Buffer.alloc(32 + 152 + 32 + 16, 0)
  buf.writeUInt32LE(0xfeedfacf, 0) // MH_MAGIC_64
  buf.writeInt32LE(0x01000007, 4) // x86_64
  buf.writeInt32LE(3, 8) // subtype ALL
  buf.writeUInt32LE(6, 12) // MH_DYLIB
  buf.writeUInt32LE(3, 16) // ncmds
  buf.writeUInt32LE(152 + 32 + 16, 20) // sizeofcmds

  // Command 1: LC_SEGMENT_64 (0x19)
  let off = 32
  buf.writeUInt32LE(0x19, off)
  buf.writeUInt32LE(152, off + 4)
  buf.write('__TEXT', off + 8, 'ascii')
  buf.writeUInt32LE(1, off + 64) // nsects
  // Section 1 (80 bytes at off + 72)
  buf.write('__text', off + 72, 'ascii')
  buf.write('__TEXT', off + 88, 'ascii')
  buf.writeBigUInt64LE(16n, off + 112) // size
  buf.writeUInt32LE(0, off + 120) // offset

  // Command 2: LC_LOAD_DYLIB (0x0c)
  off += 152
  buf.writeUInt32LE(0x0c, off)
  buf.writeUInt32LE(32, off + 4)
  buf.writeUInt32LE(24, off + 8) // name offset
  buf.write('/usr/lib/libSystem.B.dylib\0'.slice(0, 8), off + 24, 'ascii')

  // Command 3: LC_CODE_SIGNATURE (0x1d)
  off += 32
  buf.writeUInt32LE(0x1d, off)
  buf.writeUInt32LE(16, off + 4)

  return buf
}

function createMinimalWasm(): Buffer {
  // Magic + version + Type(empty) + Export(1: "add" func 0)
  return Buffer.from([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x01, 0x00, 0x07, 0x07, 0x01, 0x03, 0x61,
    0x64, 0x64, 0x00, 0x00
  ])
}

describe('executable parser', () => {
  let directory: string

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'exec-test-'))
  })

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true })
  })

  it('parses minimal PE64 headers, sections, imports, exports, signature, and packer hints', async () => {
    const filePath = join(directory, 'çalışma & test (1).exe')
    await writeFile(
      filePath,
      createMinimalPe64({
        sectionName: 'UPX0',
        hasCertificate: true,
        withImportAndExport: true
      })
    )

    const doc = await parseExecutableFile(filePath)
    expect(doc.format).toBe('PE')
    expect(doc.architecture).toContain('x86-64')
    expect(doc.subsystem).toContain('Windows Konsol')
    expect(doc.compileTime).not.toBeNull()
    expect(doc.hasDigitalSignature).toBe(true)
    expect(doc.sections[0]?.name).toBe('UPX0')
    expect(doc.packerHints.some((hint) => hint.includes('UPX'))).toBe(true)
    expect(doc.imports).toContainEqual({ library: 'KERNEL32.dll', symbol: 'ExitProcess' })
    expect(doc.exports.some((item) => item.name === 'ExportedFn')).toBe(true)
  })

  it('parses minimal ELF64 headers, sections, and dynamic symbols', async () => {
    const filePath = join(directory, 'sample.elf')
    await writeFile(filePath, createMinimalElf64())

    const doc = await parseExecutableFile(filePath)
    expect(doc.format).toBe('ELF')
    expect(doc.architecture).toContain('64-bit')
    expect(doc.sections.some((sec) => sec.name === '.text')).toBe(true)
    expect(doc.imports.some((imp) => imp.symbol === 'printf')).toBe(true)
    expect(doc.exports.some((exp) => exp.name === 'main_export')).toBe(true)
  })

  it('parses Mach-O 64-bit and Universal/Fat Mach-O binaries', async () => {
    const slice = createMinimalMachO64()
    const singlePath = join(directory, 'libtest.dylib')
    await writeFile(singlePath, slice)

    const singleDoc = await parseExecutableFile(singlePath)
    expect(singleDoc.format).toBe('Mach-O')
    expect(singleDoc.hasDigitalSignature).toBe(true)
    expect(singleDoc.sections.some((sec) => sec.name === '__TEXT.__text')).toBe(true)

    const fatHeader = Buffer.alloc(28)
    fatHeader.writeUInt32BE(0xcafebabe, 0)
    fatHeader.writeUInt32BE(1, 4)
    fatHeader.writeUInt32BE(28, 8 + 8) // offset
    fatHeader.writeUInt32BE(slice.length, 8 + 12) // size
    const fatPath = join(directory, 'universal.dylib')
    await writeFile(fatPath, Buffer.concat([fatHeader, slice]))

    const fatDoc = await parseExecutableFile(fatPath)
    expect(fatDoc.format).toBe('Mach-O')
    expect(fatDoc.architecture).toContain('Universal')
  })

  it('parses WASM, Java class, JAR, DEX, and APK headers', async () => {
    const wasmPath = join(directory, 'mod.wasm')
    await writeFile(wasmPath, createMinimalWasm())
    const wasmDoc = await parseExecutableFile(wasmPath)
    expect(wasmDoc.format).toBe('WASM')
    expect(wasmDoc.exports).toContainEqual({ name: 'add', ordinal: 0 })

    const classBuf = Buffer.from([0xca, 0xfe, 0xba, 0xbe, 0x00, 0x00, 0x00, 0x41, 0x00, 0x05])
    const classPath = join(directory, 'Main.class')
    await writeFile(classPath, classBuf)
    const classDoc = await parseExecutableFile(classPath)
    expect(classDoc.format).toBe('Java Class')
    expect(classDoc.subsystem).toContain('Java 21')

    const dexBuf = Buffer.alloc(112, 0)
    dexBuf.write('dex\n035\0', 0, 'ascii')
    dexBuf.writeUInt32LE(112, 32)
    dexBuf.writeUInt32LE(4, 56)
    const dexPath = join(directory, 'classes.dex')
    await writeFile(dexPath, dexBuf)
    const dexDoc = await parseExecutableFile(dexPath)
    expect(dexDoc.format).toBe('DEX')

    const jarPath = join(directory, 'app.jar')
    await writeFile(
      jarPath,
      zipSync({
        'META-INF/MANIFEST.MF': strToU8('Manifest-Version: 1.0\nMain-Class: com.example.Main\n'),
        'META-INF/CERT.RSA': strToU8('sig'),
        'com/example/Main.class': classBuf
      })
    )
    const jarDoc = await parseExecutableFile(jarPath)
    expect(jarDoc.format).toBe('JAR')
    expect(jarDoc.hasDigitalSignature).toBe(true)
    expect(jarDoc.subsystem).toContain('com.example.Main')
  })

  it('handles malformed and malicious headers safely without crashing or hanging', async () => {
    const badPe = createMinimalPe64()
    badPe.writeUInt16LE(5000, 0x86) // devasa bölüm sayısı
    const badPePath = join(directory, 'bad-sections.exe')
    await writeFile(badPePath, badPe)
    const badPeDoc = await parseExecutableFile(badPePath)
    expect(badPeDoc.format).toBe('PE')
    expect(badPeDoc.warnings.length).toBeGreaterThan(0)

    // Mach-O with circular/zero cmdsize & huge ncmds
    const badMacho = Buffer.alloc(64, 0)
    badMacho.writeUInt32LE(0xfeedfacf, 0)
    badMacho.writeUInt32LE(0xffffffff, 16)
    const badMachoPath = join(directory, 'bad.dylib')
    await writeFile(badMachoPath, badMacho)
    await expect(parseExecutableFile(badMachoPath)).rejects.toThrow(/sınırı|komut|command/i)

    // Truncated ELF
    const badElfPath = join(directory, 'truncated.elf')
    await writeFile(badElfPath, Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0]))
    await expect(parseExecutableFile(badElfPath)).rejects.toThrow()
  })
})
