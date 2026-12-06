import { readFile, rm, stat } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import type { PostScriptPreview } from '../shared/types'
import type { ComponentManager } from './components/manager'
import { componentRegistry } from './components/registry'
import { ConversionCache, createCacheKey } from './convert/cache'
import { runExecutable } from './tools/run'

export const postScriptExtensions = new Set(['eps', 'ps', 'ai'])
const MAX_POSTSCRIPT_INPUT_BYTES = 128 * 1024 * 1024
const MAX_POSTSCRIPT_PDF_BYTES = 100 * 1024 * 1024
const GS_TIMEOUT_MS = 60_000

/**
 * Ghostscript komut satırında `-dSAFER` bayrağının zorunlu olduğunu ve
 * `-dNOSAFER` bayrağının kesinlikle kullanılmadığını doğrular.
 */
export function assertSafeGhostscriptArgs(args: readonly string[]): void {
  let hasSafer = false
  for (const arg of args) {
    const normalized = arg.trim().toLowerCase()
    if (
      normalized === '-dnosafer' ||
      normalized === '-dnosafer=true' ||
      normalized.includes('nosafer')
    ) {
      throw new Error('Güvenlik ihlali: Ghostscript komutunda -dNOSAFER yasaktır.')
    }
    if (normalized === '-dsafer' || normalized === '-dsafer=true') {
      hasSafer = true
    }
  }
  if (!hasSafer) {
    throw new Error('Güvenlik ihlali: Ghostscript -dSAFER bayrağı olmadan çalıştırılamaz.')
  }
}

/** Güvenli PostScript/EPS/AI -> PDF dönüşümü için Ghostscript argüman dizisini kurar. */
export function buildGhostscriptPdfArgs(inputPath: string, outputPath: string): string[] {
  if (!inputPath || !outputPath) {
    throw new TypeError('Ghostscript girdi veya çıktı yolu geçersiz.')
  }
  const args = [
    '-dSAFER',
    '-dBATCH',
    '-dNOPAUSE',
    '-dQUIET',
    '-sDEVICE=pdfwrite',
    '-dCompatibilityLevel=1.4',
    `-sOutputFile=${outputPath}`,
    resolve(inputPath)
  ]
  assertSafeGhostscriptArgs(args)
  return args
}

/** EPS, PS ve AI dosyalarını Ghostscript bileşeni ile PDF'e dönüştürür veya indirme ister. */
export async function openPostScriptFile(
  filePath: string,
  options: {
    components: ComponentManager
    cache: ConversionCache
    signal?: AbortSignal
  }
): Promise<PostScriptPreview> {
  const extension = extname(filePath).slice(1).toLowerCase()
  if (!postScriptExtensions.has(extension)) {
    throw new TypeError('Bu dosya PostScript/EPS/AI biçiminde değil.')
  }

  const inputStat = await stat(filePath)
  if (!inputStat.isFile()) throw new TypeError('Seçilen yol bir dosya değil.')
  if (inputStat.size > MAX_POSTSCRIPT_INPUT_BYTES) {
    throw new RangeError('PostScript dosyası 128 MB dönüştürme sınırını aşıyor.')
  }

  const gsPath = await options.components.getGhostscriptPath()
  if (!gsPath) {
    const def = componentRegistry.ghostscript
    return {
      kind: 'requires-component',
      component: {
        id: def.id,
        name: def.name,
        sizeBytes: def.sizeBytes
      }
    }
  }

  const canonicalPath = resolve(filePath)
  const cacheKey = createCacheKey(
    { path: canonicalPath, mtimeMs: inputStat.mtimeMs, size: inputStat.size },
    'gs-pdf'
  )
  const cached = await options.cache.find(cacheKey, 'pdf')
  if (cached) {
    const cachedStat = await stat(cached)
    if (cachedStat.size > MAX_POSTSCRIPT_PDF_BYTES) {
      throw new RangeError('Dönüştürülen PDF 100 MB sınırını aşıyor.')
    }
    return { kind: 'pdf', content: new Uint8Array(await readFile(cached)) }
  }

  const tempOutput = await options.cache.createTempPath('pdf')
  try {
    const args = buildGhostscriptPdfArgs(canonicalPath, tempOutput)
    assertSafeGhostscriptArgs(args)
    await runExecutable(gsPath, args, {
      timeoutMs: GS_TIMEOUT_MS,
      maxOutputBytes: 2 * 1024 * 1024,
      signal: options.signal
    })
    const outputStat = await stat(tempOutput)
    if (outputStat.size > MAX_POSTSCRIPT_PDF_BYTES) {
      throw new RangeError('Dönüştürülen PDF 100 MB sınırını aşıyor.')
    }
    const pdfPath = await options.cache.commit(tempOutput, cacheKey, 'pdf')
    return { kind: 'pdf', content: new Uint8Array(await readFile(pdfPath)) }
  } catch (error) {
    await rm(tempOutput, { force: true })
    throw error
  }
}
