import { rm, stat } from 'node:fs/promises'
import { delimiter, dirname, extname, join, resolve } from 'node:path'
import type { ToolRuntime } from './tools/registry'
import { requireToolPath } from './tools/registry'
import { runExecutable } from './tools/run'
import { ConversionCache, createCacheKey } from './convert/cache'

export const imageMagickExtensions = new Set([
  'ai',
  'avif',
  'bmp',
  'dib',
  'dds',
  'dng',
  'eps',
  'exr',
  'gif',
  'hdr',
  'heic',
  'heif',
  'ico',
  'j2k',
  'jng',
  'jp2',
  'jpf',
  'jpx',
  'jxl',
  'mng',
  'nrw',
  'orf',
  'pcx',
  'pef',
  'pfm',
  'png',
  'psb',
  'psd',
  'raf',
  'ras',
  'rw2',
  'sgi',
  'sr2',
  'srf',
  'srw',
  'tga',
  'tif',
  'tiff',
  'wbmp',
  'webp',
  'xcf',
  'xbm',
  'xpm'
])

export interface ImageMagickEnvironment {
  binaryPath: string
  env: NodeJS.ProcessEnv
}

export interface ConvertedImage {
  path: string
  pageCount: number
  pageIndex: number
}

export function getImageMagickEnvironment(runtime: ToolRuntime): ImageMagickEnvironment {
  const binaryPath = requireToolPath('magick', runtime)
  const resourceRoot = runtime.isPackaged
    ? runtime.resourcesPath
    : join(runtime.projectRoot ?? process.cwd(), 'resources')
  if (!resourceRoot) throw new Error('ImageMagick kaynak dizini bulunamadı.')
  const policyDirectory = join(resourceRoot, 'imagemagick-policy')
  return {
    binaryPath,
    env: {
      MAGICK_CONFIGURE_PATH: [policyDirectory, dirname(binaryPath)].join(delimiter)
    }
  }
}

export function buildImageMagickConvertArgs(
  inputPath: string,
  outputPath: string,
  pageIndex: number
): string[] {
  if (!Number.isSafeInteger(pageIndex) || pageIndex < 0 || pageIndex >= 100) {
    throw new RangeError('Görsel sayfa numarası 0-99 arasında olmalıdır.')
  }
  if (!inputPath || !outputPath) throw new TypeError('Görsel girdi/çıktı yolu geçersiz.')
  return [
    '-limit',
    'memory',
    '512MiB',
    '-limit',
    'map',
    '1GiB',
    '-limit',
    'disk',
    '512MiB',
    '-limit',
    'time',
    '60',
    '-limit',
    'thread',
    '2',
    `${inputPath}[${pageIndex}]`,
    '-auto-orient',
    '-strip',
    outputPath
  ]
}

export async function getImagePageCount(filePath: string, runtime: ToolRuntime): Promise<number> {
  const extension = extname(filePath).slice(1).toLowerCase()
  if (!imageMagickExtensions.has(extension)) {
    throw new TypeError('Bu görsel biçimi ImageMagick tarafından desteklenmiyor.')
  }
  if (extension === 'eps' || extension === 'ai') {
    throw new Error(
      'EPS/AI önizlemesi için Ghostscript gerekir; Ghostscript bu uygulamaya dahil edilmemiştir.'
    )
  }
  const { binaryPath, env } = getImageMagickEnvironment(runtime)
  const { stdout } = await runExecutable(
    binaryPath,
    ['identify', '-format', '%n\\n', resolve(filePath)],
    { timeoutMs: 60_000, maxOutputBytes: 16 * 1024, env }
  )
  const counts = stdout
    .trim()
    .split(/\r?\n/)
    .map((line) => Number.parseInt(line, 10))
    .filter((count) => Number.isSafeInteger(count) && count > 0 && count <= 100)
  if (counts.length === 0) throw new Error('Görsel sayfa sayısı okunamadı.')
  return Math.max(...counts)
}

export async function convertImageMagickFile(
  filePath: string,
  pageIndex: number,
  options: { cache: ConversionCache; runtime: ToolRuntime; signal?: AbortSignal }
): Promise<ConvertedImage> {
  const extension = extname(filePath).slice(1).toLowerCase()
  if (!imageMagickExtensions.has(extension)) {
    throw new TypeError('Bu görsel uzantısı ImageMagick dönüştürmesi için desteklenmiyor.')
  }
  if (extension === 'eps' || extension === 'ai') {
    throw new Error(
      'EPS/AI önizlemesi için Ghostscript gerekir; Ghostscript bu uygulamaya dahil edilmemiştir.'
    )
  }
  if (!Number.isSafeInteger(pageIndex) || pageIndex < 0 || pageIndex >= 100) {
    throw new RangeError('Görsel sayfa numarası 0-99 arasında olmalıdır.')
  }
  const pageCount = await getImagePageCount(filePath, options.runtime)
  if (pageIndex >= pageCount) throw new RangeError('İstenen görsel sayfası bulunamadı.')

  const inputStat = await stat(filePath)
  if (!inputStat.isFile()) throw new TypeError('Dönüştürülecek yol bir dosya değil.')
  const cacheKey = createCacheKey(
    { path: resolve(filePath), mtimeMs: inputStat.mtimeMs, size: inputStat.size },
    `png-page-${pageIndex}`
  )
  const cachedPath = await options.cache.find(cacheKey, 'png')
  if (cachedPath) return { path: cachedPath, pageCount, pageIndex }

  const tempPath = await options.cache.createTempPath('png')
  const { binaryPath, env } = getImageMagickEnvironment(options.runtime)
  try {
    await runExecutable(binaryPath, buildImageMagickConvertArgs(filePath, tempPath, pageIndex), {
      timeoutMs: 60_000,
      maxOutputBytes: 2 * 1024 * 1024,
      signal: options.signal,
      env
    })
    const outputPath = await options.cache.commit(tempPath, cacheKey, 'png')
    return { path: outputPath, pageCount, pageIndex }
  } catch (error) {
    await rm(tempPath, { force: true })
    throw error
  }
}
