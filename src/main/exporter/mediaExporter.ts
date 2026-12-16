import { stat } from 'node:fs/promises'
import type { ExportTargetOption, FileInfo } from '../../shared/types'
import { probeMediaFile } from '../convert/service'
import { resolveToolPath } from '../tools/registry'
import { runExecutable } from '../tools/run'
import type { ExportExecutionContext, ExporterPlugin, ExporterRuntime } from './types'
import { getComponentAvailability, normalizeSourceExtension } from './utils'
import { atomicConvertToFile } from './verify'

const VIDEO_EXTENSIONS = new Set([
  'mp4',
  'mkv',
  'avi',
  'mov',
  'webm',
  'flv',
  'wmv',
  'mpg',
  'mpeg',
  'm4v',
  '3gp',
  '3g2',
  'ts',
  'mts',
  'm2ts',
  'vob',
  'ogv',
  'asf'
])

const AUDIO_EXTENSIONS = new Set([
  'mp3',
  'wav',
  'flac',
  'ogg',
  'oga',
  'opus',
  'aac',
  'm4a',
  'aif',
  'aiff',
  'wma',
  'ac3',
  'amr',
  'mp2'
])

interface MediaTargetSpec {
  format: string
  label: string
  mimeType: string
  lossless: boolean
  forVideo: boolean
  forAudio: boolean
  description: string
  ffmpegArgs: (quality: number) => string[]
}

const MEDIA_TARGETS: MediaTargetSpec[] = [
  {
    format: 'mp4',
    label: 'MP4 Video (H.264/AAC)',
    mimeType: 'video/mp4',
    lossless: false,
    forVideo: true,
    forAudio: false,
    description: 'Tüm cihazlarda oynatılabilen H.264/AAC MP4 video.',
    ffmpegArgs: () => [
      '-map',
      '0:v:0?',
      '-map',
      '0:a:0?',
      '-c:v',
      'libopenh264',
      '-pix_fmt',
      'yuv420p',
      '-b:v',
      '2500k',
      '-c:a',
      'aac',
      '-b:a',
      '160k',
      '-movflags',
      '+faststart'
    ]
  },
  {
    format: 'webm',
    label: 'WebM Video (VP8/Vorbis)',
    mimeType: 'video/webm',
    lossless: false,
    forVideo: true,
    forAudio: false,
    description: 'Açık web video konteyneri (.webm).',
    ffmpegArgs: () => [
      '-map',
      '0:v:0?',
      '-map',
      '0:a:0?',
      '-c:v',
      'libvpx',
      '-b:v',
      '1500k',
      '-c:a',
      'libvorbis'
    ]
  },
  {
    format: 'mkv',
    label: 'Matroska Video (.mkv)',
    mimeType: 'video/x-matroska',
    lossless: false,
    forVideo: true,
    forAudio: false,
    description: 'Matroska çoklu akış video konteyneri.',
    ffmpegArgs: () => [
      '-map',
      '0:v:0?',
      '-map',
      '0:a:0?',
      '-c:v',
      'libopenh264',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac'
    ]
  },
  {
    format: 'mov',
    label: 'QuickTime Video (.mov)',
    mimeType: 'video/quicktime',
    lossless: false,
    forVideo: true,
    forAudio: false,
    description: 'QuickTime / macOS uyumlu MOV video.',
    ffmpegArgs: () => [
      '-map',
      '0:v:0?',
      '-map',
      '0:a:0?',
      '-c:v',
      'libopenh264',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac'
    ]
  },
  {
    format: 'avi',
    label: 'AVI Video (.avi)',
    mimeType: 'video/x-msvideo',
    lossless: false,
    forVideo: true,
    forAudio: false,
    description: 'Klasik Windows AVI video dosyası.',
    ffmpegArgs: () => [
      '-map',
      '0:v:0?',
      '-map',
      '0:a:0?',
      '-c:v',
      'mpeg4',
      '-q:v',
      '4',
      '-c:a',
      'libmp3lame'
    ]
  },
  {
    format: 'gif',
    label: 'Hareketli GIF (.gif)',
    mimeType: 'image/gif',
    lossless: false,
    forVideo: true,
    forAudio: false,
    description: 'Videoyu döngülü hareketli GIF görseline çevirir.',
    ffmpegArgs: () => [
      '-an',
      '-vf',
      'fps=12,scale=min(640\\,iw):-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse'
    ]
  },
  {
    format: 'mp3',
    label: 'MP3 Ses (.mp3)',
    mimeType: 'audio/mpeg',
    lossless: false,
    forVideo: true,
    forAudio: true,
    description: 'Videodan ses çıkarır veya sesi yüksek kaliteli MP3 yapar.',
    ffmpegArgs: (quality) => ['-vn', '-c:a', 'libmp3lame', '-q:a', quality >= 85 ? '1' : '3']
  },
  {
    format: 'wav',
    label: 'WAV Ses (Kayıpsız PCM)',
    mimeType: 'audio/wav',
    lossless: true,
    forVideo: true,
    forAudio: true,
    description: 'Sıkıştırmasız 16-bit PCM WAV ses dosyası.',
    ffmpegArgs: () => ['-vn', '-c:a', 'pcm_s16le']
  },
  {
    format: 'flac',
    label: 'FLAC Ses (Kayıpsız)',
    mimeType: 'audio/flac',
    lossless: true,
    forVideo: true,
    forAudio: true,
    description: 'Kayıpsız sıkıştırılmış arşiv ses formatı.',
    ffmpegArgs: () => ['-vn', '-c:a', 'flac']
  },
  {
    format: 'ogg',
    label: 'OGG Vorbis Ses (.ogg)',
    mimeType: 'audio/ogg',
    lossless: false,
    forVideo: true,
    forAudio: true,
    description: 'Açık kaynaklı Ogg Vorbis ses dosyası.',
    ffmpegArgs: () => ['-vn', '-c:a', 'libvorbis', '-q:a', '5']
  },
  {
    format: 'opus',
    label: 'Opus Ses (.opus)',
    mimeType: 'audio/opus',
    lossless: false,
    forVideo: true,
    forAudio: true,
    description: 'Düşük boyutlu yüksek kaliteli Opus ses.',
    ffmpegArgs: () => ['-vn', '-c:a', 'libopus', '-b:a', '128k']
  },
  {
    format: 'm4a',
    label: 'AAC / M4A Ses (.m4a)',
    mimeType: 'audio/mp4',
    lossless: false,
    forVideo: true,
    forAudio: true,
    description: 'Modern AAC ses kapsayıcısı.',
    ffmpegArgs: () => ['-vn', '-c:a', 'aac', '-b:a', '192k']
  },
  {
    format: 'aiff',
    label: 'AIFF Ses (.aiff)',
    mimeType: 'audio/aiff',
    lossless: true,
    forVideo: false,
    forAudio: true,
    description: 'Apple kayıpsız PCM AIFF ses dosyası.',
    ffmpegArgs: () => ['-vn', '-c:a', 'pcm_s16be']
  }
]

export const mediaExporter: ExporterPlugin = {
  id: 'media-exporter',

  getTargets(sourceFile: FileInfo, runtime: ExporterRuntime): ExportTargetOption[] {
    const ext = normalizeSourceExtension(sourceFile)
    const isVideo = VIDEO_EXTENSIONS.has(ext)
    const isAudio = AUDIO_EXTENSIONS.has(ext)
    if (!isVideo && !isAudio) return []

    const ffmpeg = getComponentAvailability(runtime, 'ffmpeg')
    const hasBinary = Boolean(resolveToolPath('ffmpeg', runtime.toolRuntime)) || ffmpeg.installed

    return MEDIA_TARGETS.filter((target) => {
      if (target.format === ext) return false
      if (isVideo && target.forVideo) return true
      if (isAudio && target.forAudio) return true
      return false
    }).map((target) => ({
      targetFormat: target.format,
      label: target.label,
      category: 'media',
      extensions: [target.format],
      mimeType: target.mimeType,
      engine: 'ffmpeg',
      requiresComponent: 'ffmpeg',
      componentInstalled: hasBinary,
      componentConfigured: ffmpeg.configured,
      lossless: target.lossless,
      description: target.description
    }))
  },

  canConvert(sourceFile: FileInfo, targetFormat: string): boolean {
    const ext = normalizeSourceExtension(sourceFile)
    const isVideo = VIDEO_EXTENSIONS.has(ext)
    const isAudio = AUDIO_EXTENSIONS.has(ext)
    if (!isVideo && !isAudio) return false
    const fmt = targetFormat.toLowerCase()
    return MEDIA_TARGETS.some(
      (item) => item.format === fmt && ((isVideo && item.forVideo) || (isAudio && item.forAudio))
    )
  },

  async convert(context: ExportExecutionContext): Promise<void> {
    const ffmpegPath = resolveToolPath('ffmpeg', context.runtime.toolRuntime)
    if (!ffmpegPath) {
      throw new Error(
        'Ses/video format dönüşümü için FFmpeg LGPL isteğe bağlı bileşeni gereklidir. Bileşenler panelinden kurabilirsiniz.'
      )
    }

    const fmt = context.targetFormat.toLowerCase()
    const spec = MEDIA_TARGETS.find((item) => item.format === fmt)
    if (!spec) throw new TypeError(`Desteklenmeyen medya hedef formatı: ${fmt}`)

    const fileInfo = await stat(context.sourcePath)
    if (!fileInfo.isFile() || fileInfo.size === 0) {
      throw new TypeError('Kaynak medya dosyası boş veya geçersiz.')
    }

    const ffprobePath = resolveToolPath('ffprobe', context.runtime.toolRuntime)
    const mediaInfo = ffprobePath
      ? await probeMediaFile(context.sourcePath, ffprobePath, context.signal).catch(() => null)
      : null
    const durationSeconds = mediaInfo?.durationSeconds ?? null

    await atomicConvertToFile(context.sourcePath, context.outputPath, fmt, async (tempPath) => {
      context.onProgress?.(5, 'FFmpeg dönüştürme başlatılıyor…')
      let remainder = ''
      let lastPercent = 5
      await runExecutable(
        ffmpegPath,
        [
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-i',
          context.sourcePath,
          ...spec.ffmpegArgs(context.options.quality ?? 90),
          '-progress',
          'pipe:1',
          '-nostats',
          tempPath
        ],
        {
          timeoutMs: 10 * 60 * 1000,
          maxOutputBytes: 10 * 1024 * 1024,
          signal: context.signal,
          onStdout: (chunk) => {
            remainder += chunk
            const lines = remainder.split(/\r?\n/)
            remainder = lines.pop() ?? ''
            for (const line of lines) {
              const [key, value] = line.split('=', 2)
              if (key !== 'out_time_ms' || !durationSeconds || !value) continue
              const percent = Math.max(
                5,
                Math.min(95, Math.floor((Number(value) / 1_000_000 / durationSeconds) * 100))
              )
              if (percent > lastPercent) {
                lastPercent = percent
                context.onProgress?.(percent)
              }
            }
          }
        }
      )
      context.onProgress?.(98)
    })
  }
}
