import { open } from 'node:fs/promises'
import { extname } from 'node:path'

/** Varsayılan uygulamayla açılması kesinlikle engellenen çalıştırılabilir/betik uzantıları. */
export const BLOCKED_OPEN_EXTENSIONS = new Set([
  'apk',
  'app',
  'appimage',
  'bat',
  'bin',
  'class',
  'cmd',
  'com',
  'command',
  'cpl',
  'deb',
  'desktop',
  'dex',
  'dll',
  'dmg',
  'elf',
  'exe',
  'hta',
  'inf',
  'jar',
  'jse',
  'js',
  'lnk',
  'mjs',
  'cjs',
  'msc',
  'msi',
  'msp',
  'mst',
  'ocx',
  'out',
  'pif',
  'pkg',
  'ps1',
  'psd1',
  'psm1',
  'reg',
  'rpm',
  'run',
  'scf',
  'scr',
  'sh',
  'bash',
  'sys',
  'url',
  'vb',
  'vbe',
  'vbs',
  'wasm',
  'wsf',
  'wsh'
])

function hasExecutableMagicBytes(header: Uint8Array): boolean {
  if (header.length >= 2 && header[0] === 0x4d && header[1] === 0x5a) return true // MZ (PE/DOS)
  if (
    header.length >= 4 &&
    header[0] === 0x7f &&
    header[1] === 0x45 &&
    header[2] === 0x4c &&
    header[3] === 0x46
  ) {
    return true // ELF
  }
  if (
    header.length >= 4 &&
    header[0] === 0x00 &&
    header[1] === 0x61 &&
    header[2] === 0x73 &&
    header[3] === 0x6d
  ) {
    return true // WebAssembly
  }
  if (
    header.length >= 4 &&
    header[0] === 0x64 &&
    header[1] === 0x65 &&
    header[2] === 0x78 &&
    header[3] === 0x0a
  ) {
    return true // DEX
  }
  if (header.length >= 4) {
    const view = new DataView(header.buffer, header.byteOffset, header.byteLength)
    const magicBe = view.getUint32(0, false)
    if (
      magicBe === 0xfeedface ||
      magicBe === 0xcefaedfe ||
      magicBe === 0xfeedfacf ||
      magicBe === 0xcffaedfe ||
      magicBe === 0xcafebabe ||
      magicBe === 0xbebafeca
    ) {
      return true // Mach-O / Universal / Java Class
    }
  }
  // Windows Shell Link (.lnk) CLSID
  if (
    header.length >= 8 &&
    header[0] === 0x4c &&
    header[1] === 0x00 &&
    header[2] === 0x00 &&
    header[3] === 0x00 &&
    header[4] === 0x01 &&
    header[5] === 0x14 &&
    header[6] === 0x02 &&
    header[7] === 0x00
  ) {
    return true
  }
  return false
}

/** Verilen uzantı veya magic baytların varsayılan uygulamayla açma için engelli olup olmadığını döner. */
export function isExecutableBlockedForDefaultOpen(
  filePath: string,
  headerBytes?: Uint8Array
): boolean {
  const ext = extname(filePath).slice(1).toLowerCase()
  if (BLOCKED_OPEN_EXTENSIONS.has(ext)) return true
  if (headerBytes && hasExecutableMagicBytes(headerBytes)) return true
  return false
}

/** Dosyayı dış uygulamaya devretmeden önce uzantı ve başlık baytlarını denetler. */
export async function assertSafeForDefaultOpen(filePath: string): Promise<void> {
  if (isExecutableBlockedForDefaultOpen(filePath)) {
    throw new Error(
      'Güvenlik nedeniyle çalıştırılabilir dosyalar, betikler veya kısayollar dış uygulamayla açılamaz.'
    )
  }
  const handle = await open(filePath, 'r')
  try {
    const header = Buffer.alloc(16)
    const { bytesRead } = await handle.read(header, 0, 16, 0)
    if (isExecutableBlockedForDefaultOpen(filePath, header.subarray(0, bytesRead))) {
      throw new Error('Dosya başlığı çalıştırılabilir biçim içerdiğinden dış uygulamayla açılamaz.')
    }
  } finally {
    await handle.close()
  }
}
