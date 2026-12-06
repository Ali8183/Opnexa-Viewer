import { rm, stat } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import type { MediaProbeInfo } from '../../shared/types'
import { ConversionCache, createCacheKey } from './cache'
import { parseFfprobeOutput } from './ffprobe'
import { runExecutable } from '../tools/run'

const videoExtensions = new Set([
  '3g2',
  '3gp',
  'asf',
  'avi',
  'flv',
  'm4v',
  'mkv',
  'mp4',
  'mov',
  'mpg',
  'mpeg',
  'mts',
  'm2ts',
  'ogv',
  'ts',
  'vob',
  'webm',
  'wmv'
])
const audioExtensions = new Set([
  'ac3',
  'aif',
  'aiff',
  'amr',
  'aac',
  'flac',
  'm4a',
  'mp2',
  'mp3',
  'oga',
  'ogg',
  'opus',
  'wav',
  'wma'
])
// ImageMagick kurulu değilken FFmpeg ile dönüştürülebilen görsel biçimleri
export const convertibleImageExtensions = new Set(['tif', 'tiff', 'psd', 'exr'])

export interface ConvertOptions {
  cache: ConversionCache
  binaryPath: string
  ffprobePath?: string
  signal?: AbortSignal
  onProgress?: (percent: number) => void
}

export interface ConvertedFile {
  path: string
  outputFormat: 'mp3' | 'mp4' | 'png'
}

export async function probeMediaFile(
  filePath: string,
  ffprobePath: string,
  signal?: AbortSignal
): Promise<MediaProbeInfo> {
  const { stdout } = await runExecutable(
    ffprobePath,
    ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', filePath],
    { timeoutMs: 60_000, maxOutputBytes: 8 * 1024 * 1024, signal }
  )
  return parseFfprobeOutput(stdout)
}

export async function convertMediaFile(
  filePath: string,
  options: ConvertOptions
): Promise<ConvertedFile> {
  const extension = extname(filePath).slice(1).toLowerCase()
  const outputFormat = videoExtensions.has(extension)
    ? 'mp4'
    : audioExtensions.has(extension)
      ? 'mp3'
      : null
  if (!outputFormat) throw new TypeError('Bu medya uzantısı dönüştürme için desteklenmiyor.')

  const outputPath = await convertWithCache(filePath, outputFormat, options, async (tempPath) => {
    const mediaInfo = options.ffprobePath
      ? await probeMediaFile(filePath, options.ffprobePath, options.signal)
      : null
    const args = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-i',
      filePath,
      ...(outputFormat === 'mp4'
        ? [
            '-map',
            '0:v:0?',
            '-map',
            '0:a:0?',
            '-c:v',
            'libopenh264',
            '-pix_fmt',
            'yuv420p',
            '-b:v',
            '2M',
            '-c:a',
            'aac',
            '-b:a',
            '128k',
            '-movflags',
            '+faststart'
          ]
        : ['-vn', '-c:a', 'libmp3lame', '-q:a', '2']),
      '-progress',
      'pipe:1',
      '-nostats',
      tempPath
    ]
    await runExecutable(options.binaryPath, args, {
      timeoutMs: 10 * 60 * 1000,
      maxOutputBytes: 10 * 1024 * 1024,
      signal: options.signal,
      onStdout: createProgressHandler(mediaInfo?.durationSeconds ?? null, options.onProgress)
    })
  })

  return { path: outputPath, outputFormat }
}

export async function convertImageFile(
  filePath: string,
  options: ConvertOptions
): Promise<ConvertedFile> {
  const extension = extname(filePath).slice(1).toLowerCase()
  if (!convertibleImageExtensions.has(extension)) {
    throw new TypeError('Bu görsel uzantısı FFmpeg dönüştürme için desteklenmiyor.')
  }
  const outputPath = await convertWithCache(filePath, 'png', options, async (tempPath) => {
    await runExecutable(
      options.binaryPath,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        filePath,
        '-frames:v',
        '1',
        '-vcodec',
        'png',
        '-f',
        'image2',
        tempPath
      ],
      { timeoutMs: 60_000, maxOutputBytes: 2 * 1024 * 1024, signal: options.signal }
    )
  })
  return { path: outputPath, outputFormat: 'png' }
}

async function convertWithCache(
  filePath: string,
  outputFormat: ConvertedFile['outputFormat'],
  options: ConvertOptions,
  convert: (tempPath: string) => Promise<void>
): Promise<string> {
  const info = await stat(filePath)
  if (!info.isFile()) throw new TypeError('Dönüştürülecek yol bir dosya değil.')
  const canonicalPath = resolve(filePath)
  const cacheKey = createCacheKey(
    { path: canonicalPath, mtimeMs: info.mtimeMs, size: info.size },
    outputFormat
  )
  const extension = outputFormat
  const cachedPath = await options.cache.find(cacheKey, extension)
  if (cachedPath) {
    options.onProgress?.(100)
    return cachedPath
  }

  const tempPath = await options.cache.createTempPath(extension)
  options.onProgress?.(0)
  try {
    await convert(tempPath)
    const outputPath = await options.cache.commit(tempPath, cacheKey, extension)
    options.onProgress?.(100)
    return outputPath
  } catch (error) {
    await rm(tempPath, { force: true })
    throw error
  }
}

function createProgressHandler(
  durationSeconds: number | null,
  onProgress?: (percent: number) => void
): (chunk: string) => void {
  let remainder = ''
  let lastPercent = 0
  return (chunk) => {
    remainder += chunk
    const lines = remainder.split(/\r?\n/)
    remainder = lines.pop() ?? ''
    for (const line of lines) {
      const [key, value] = line.split('=', 2)
      if (key !== 'out_time_ms' || !durationSeconds || !value) continue
      const percent = Math.max(
        0,
        Math.min(99, Math.floor((Number(value) / 1_000_000 / durationSeconds) * 100))
      )
      if (percent > lastPercent) {
        lastPercent = percent
        onProgress?.(percent)
      }
    }
  }
}
