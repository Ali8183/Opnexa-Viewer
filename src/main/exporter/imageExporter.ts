import { open, readFile, stat, writeFile } from 'node:fs/promises'
import { PNG } from 'pngjs'
import { PDFDocument } from 'pdf-lib'
import { parseNetpbm } from '../../renderer/src/viewers/netpbmParser'
import type { ExportTargetOption, FileInfo } from '../../shared/types'
import { getImageMagickEnvironment } from '../imageMagick'
import { resolveToolPath } from '../tools/registry'
import { runExecutable } from '../tools/run'
import type { ExportExecutionContext, ExporterPlugin, ExporterRuntime } from './types'
import { getComponentAvailability, normalizeSourceExtension } from './utils'
import { atomicConvertToFile } from './verify'

const SOURCE_IMAGE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'jpe',
  'jfif',
  'webp',
  'bmp',
  'dib',
  'gif',
  'ico',
  'cur',
  'avif',
  'tif',
  'tiff',
  'tga',
  'psd',
  'psb',
  'exr',
  'hdr',
  'heic',
  'heif',
  'dds',
  'jp2',
  'j2k',
  'jpf',
  'jpx',
  'jxl',
  'pcx',
  'xcf',
  'wbmp',
  'pbm',
  'pgm',
  'ppm',
  'svg',
  'sgi',
  'ras',
  'pfm',
  'xbm',
  'xpm',
  'mng',
  'jng',
  'dng',
  'cr2',
  'cr3',
  'nef',
  'nrw',
  'arw',
  'srf',
  'sr2',
  'orf',
  'rw2',
  'raf',
  'pef',
  'srw'
])

const BUILTIN_RASTER_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'jpe',
  'jfif',
  'webp',
  'bmp',
  'gif',
  'ico',
  'pbm',
  'pgm',
  'ppm'
])

interface ImageTargetSpec {
  format: string
  label: string
  extensions: string[]
  mimeType: string
  lossless: boolean
  builtinSupported: boolean
  description: string
}

const IMAGE_TARGETS: ImageTargetSpec[] = [
  {
    format: 'png',
    label: 'PNG Görsel (.png)',
    extensions: ['png'],
    mimeType: 'image/png',
    lossless: true,
    builtinSupported: true,
    description: 'Kayıpsız sıkıştırmalı, alfa kanallı evrensel görsel.'
  },
  {
    format: 'jpg',
    label: 'JPEG Görsel (.jpg)',
    extensions: ['jpg', 'jpeg'],
    mimeType: 'image/jpeg',
    lossless: false,
    builtinSupported: true,
    description: 'Yüksek uyumluluklu fotoğraflar için sıkıştırılmış JPEG.'
  },
  {
    format: 'webp',
    label: 'WebP Görsel (.webp)',
    extensions: ['webp'],
    mimeType: 'image/webp',
    lossless: false,
    builtinSupported: false,
    description: 'Web için verimli modern görsel biçimi.'
  },
  {
    format: 'bmp',
    label: 'Bitmap Görsel (.bmp)',
    extensions: ['bmp'],
    mimeType: 'image/bmp',
    lossless: true,
    builtinSupported: true,
    description: 'Sıkıştırmasız 24/32-bit Windows Bitmap.'
  },
  {
    format: 'tiff',
    label: 'TIFF Görsel (.tiff)',
    extensions: ['tiff', 'tif'],
    mimeType: 'image/tiff',
    lossless: true,
    builtinSupported: false,
    description: 'Yayıncılık ve arşiv için kayıpsız TIFF.'
  },
  {
    format: 'gif',
    label: 'GIF Görsel (.gif)',
    extensions: ['gif'],
    mimeType: 'image/gif',
    lossless: false,
    builtinSupported: false,
    description: 'Uyumlu GIF görsel çıktısı.'
  },
  {
    format: 'ico',
    label: 'Windows Simge (.ico)',
    extensions: ['ico'],
    mimeType: 'image/x-icon',
    lossless: true,
    builtinSupported: false,
    description: 'Masaüstü uygulama simgesi.'
  },
  {
    format: 'avif',
    label: 'AVIF Görsel (.avif)',
    extensions: ['avif'],
    mimeType: 'image/avif',
    lossless: false,
    builtinSupported: false,
    description: 'Yeni nesil yüksek sıkıştırmalı görsel.'
  },
  {
    format: 'tga',
    label: 'Truevision TGA (.tga)',
    extensions: ['tga'],
    mimeType: 'image/x-tga',
    lossless: true,
    builtinSupported: false,
    description: 'Oyun/grafik dokuları için TGA.'
  },
  {
    format: 'ppm',
    label: 'Netpbm PPM (.ppm)',
    extensions: ['ppm'],
    mimeType: 'image/x-portable-pixmap',
    lossless: true,
    builtinSupported: true,
    description: 'Taşınabilir ham RGB PPM dosyası.'
  },
  {
    format: 'pdf',
    label: 'PDF Belgesi (.pdf)',
    extensions: ['pdf'],
    mimeType: 'application/pdf',
    lossless: true,
    builtinSupported: true,
    description: 'Görseli birebir çözünürlükle PDF sayfasına gömer.'
  }
]

async function getElectronNativeImage(): Promise<typeof import('electron').nativeImage | null> {
  try {
    const mod = await import('electron')
    return mod.nativeImage ?? null
  } catch {
    return null
  }
}

export function encodeRgbaToBmpBuffer(width: number, height: number, rgba: Uint8Array): Buffer {
  const rowSize = width * 4
  const pixelBytes = rowSize * height
  const headerSize = 14 + 40
  const buffer = Buffer.alloc(headerSize + pixelBytes)

  // BITMAPFILEHEADER
  buffer.write('BM', 0, 'ascii')
  buffer.writeUInt32LE(headerSize + pixelBytes, 2)
  buffer.writeUInt32LE(headerSize, 10)

  // BITMAPINFOHEADER (32-bit BGRA, top-down via negative height)
  buffer.writeUInt32LE(40, 14)
  buffer.writeInt32LE(width, 18)
  buffer.writeInt32LE(-height, 22)
  buffer.writeUInt16LE(1, 26)
  buffer.writeUInt16LE(32, 28)
  buffer.writeUInt32LE(0, 30)
  buffer.writeUInt32LE(pixelBytes, 34)

  let dst = headerSize
  for (let i = 0; i < width * height; i += 1) {
    const src = i * 4
    buffer[dst] = rgba[src + 2] // B
    buffer[dst + 1] = rgba[src + 1] // G
    buffer[dst + 2] = rgba[src] // R
    buffer[dst + 3] = rgba[src + 3] // A
    dst += 4
  }
  return buffer
}

export function decodeBmpBufferToRgba(
  buf: Buffer
): { width: number; height: number; rgba: Uint8Array } | null {
  if (buf.length < 54 || buf.subarray(0, 2).toString('ascii') !== 'BM') return null
  const pixelOffset = buf.readUInt32LE(10)
  const dibSize = buf.readUInt32LE(14)
  if (dibSize < 40) return null
  const width = buf.readInt32LE(18)
  const rawHeight = buf.readInt32LE(22)
  const height = Math.abs(rawHeight)
  const bpp = buf.readUInt16LE(28)
  const compression = buf.readUInt32LE(30)
  if (width <= 0 || height <= 0 || width > 16384 || height > 16384) return null
  if (compression !== 0 || (bpp !== 24 && bpp !== 32)) return null

  const bytesPerPixel = bpp / 8
  const rowStride = Math.floor((bpp * width + 31) / 32) * 4
  if (pixelOffset + rowStride * height > buf.length) return null

  const rgba = new Uint8Array(width * height * 4)
  const topDown = rawHeight < 0
  for (let y = 0; y < height; y += 1) {
    const srcY = topDown ? y : height - 1 - y
    const rowStart = pixelOffset + srcY * rowStride
    for (let x = 0; x < width; x += 1) {
      const s = rowStart + x * bytesPerPixel
      const d = (y * width + x) * 4
      rgba[d] = buf[s + 2]
      rgba[d + 1] = buf[s + 1]
      rgba[d + 2] = buf[s]
      rgba[d + 3] = bpp === 32 ? buf[s + 3] : 255
    }
  }
  return { width, height, rgba }
}

export function encodeRgbaToPpmBuffer(width: number, height: number, rgba: Uint8Array): Buffer {
  const header = Buffer.from(`P6\n${width} ${height}\n255\n`, 'ascii')
  const body = Buffer.allocUnsafe(width * height * 3)
  for (let i = 0; i < width * height; i += 1) {
    body[i * 3] = rgba[i * 4]
    body[i * 3 + 1] = rgba[i * 4 + 1]
    body[i * 3 + 2] = rgba[i * 4 + 2]
  }
  return Buffer.concat([header, body])
}

async function decodeBuiltinImageToRgba(
  filePath: string,
  ext: string
): Promise<{ width: number; height: number; rgba: Uint8Array; pngBuffer: Buffer } | null> {
  const bytes = await readFile(filePath)
  if (ext === 'png') {
    const decoded = PNG.sync.read(bytes)
    return {
      width: decoded.width,
      height: decoded.height,
      rgba: decoded.data,
      pngBuffer: bytes
    }
  }
  if (ext === 'pbm' || ext === 'pgm' || ext === 'ppm') {
    const parsed = parseNetpbm(bytes)
    const png = new PNG({ width: parsed.width, height: parsed.height })
    png.data.set(parsed.rgba)
    return {
      width: parsed.width,
      height: parsed.height,
      rgba: new Uint8Array(parsed.rgba.buffer, parsed.rgba.byteOffset, parsed.rgba.byteLength),
      pngBuffer: PNG.sync.write(png)
    }
  }
  if (ext === 'bmp') {
    const bmp = decodeBmpBufferToRgba(bytes)
    if (bmp) {
      const png = new PNG({ width: bmp.width, height: bmp.height })
      png.data.set(bmp.rgba)
      return { ...bmp, pngBuffer: PNG.sync.write(png) }
    }
  }

  const nativeImage = await getElectronNativeImage()
  if (nativeImage) {
    const img = nativeImage.createFromBuffer(bytes)
    if (!img.isEmpty()) {
      const size = img.getSize()
      const pngBuffer = img.toPNG()
      const decoded = PNG.sync.read(pngBuffer)
      return { width: size.width, height: size.height, rgba: decoded.data, pngBuffer }
    }
  }
  return null
}

async function tryBuiltinImageExport(
  sourcePath: string,
  sourceExt: string,
  targetPath: string,
  targetFormat: string,
  quality: number
): Promise<boolean> {
  if (!BUILTIN_RASTER_EXTENSIONS.has(sourceExt) && sourceExt !== 'svg') return false

  // Netpbm, PNG, BMP veya Electron nativeImage üzerinden piksel çözümü
  if (sourceExt === 'svg' && targetFormat === 'pdf') {
    const nativeImage = await getElectronNativeImage()
    if (!nativeImage) return false
    const img = nativeImage.createFromPath(sourcePath)
    if (img.isEmpty()) return false
    const pngBuf = img.toPNG()
    const pdf = await PDFDocument.create()
    const embedded = await pdf.embedPng(pngBuf)
    const page = pdf.addPage([embedded.width, embedded.height])
    page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height })
    await writeFile(targetPath, await pdf.save())
    return true
  }

  const decoded = await decodeBuiltinImageToRgba(sourcePath, sourceExt)
  if (!decoded) return false

  if (targetFormat === 'png') {
    await writeFile(targetPath, decoded.pngBuffer)
    return true
  }
  if (targetFormat === 'bmp') {
    await writeFile(targetPath, encodeRgbaToBmpBuffer(decoded.width, decoded.height, decoded.rgba))
    return true
  }
  if (targetFormat === 'ppm') {
    await writeFile(targetPath, encodeRgbaToPpmBuffer(decoded.width, decoded.height, decoded.rgba))
    return true
  }
  if (targetFormat === 'pdf') {
    const pdf = await PDFDocument.create()
    const embedded = await pdf.embedPng(decoded.pngBuffer)
    const page = pdf.addPage([embedded.width, embedded.height])
    page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height })
    await writeFile(targetPath, await pdf.save())
    return true
  }
  if (targetFormat === 'jpg' || targetFormat === 'jpeg') {
    const nativeImage = await getElectronNativeImage()
    if (!nativeImage) return false
    const img = nativeImage.createFromBuffer(decoded.pngBuffer)
    if (img.isEmpty()) return false
    await writeFile(targetPath, img.toJPEG(Math.max(10, Math.min(100, quality))))
    return true
  }
  return false
}

function resolveFfmpegImageFormat(targetFormat: string): string[] {
  if (targetFormat === 'jpg' || targetFormat === 'jpeg') return ['-vcodec', 'mjpeg', '-f', 'image2']
  if (targetFormat === 'png') return ['-vcodec', 'png', '-f', 'image2']
  if (targetFormat === 'bmp') return ['-vcodec', 'bmp', '-f', 'image2']
  if (targetFormat === 'tiff' || targetFormat === 'tif') return ['-vcodec', 'tiff', '-f', 'image2']
  if (targetFormat === 'webp') return ['-vcodec', 'libwebp', '-f', 'webp']
  if (targetFormat === 'gif') return ['-vcodec', 'gif', '-f', 'gif']
  if (targetFormat === 'ppm') return ['-vcodec', 'ppm', '-f', 'image2']
  return []
}

async function isValidFileNonEmpty(filePath: string): Promise<void> {
  const info = await stat(filePath)
  if (!info.isFile() || info.size === 0) throw new TypeError('Kaynak görsel dosyası geçersiz.')
  const handle = await open(filePath, 'r')
  await handle.close()
}

export const imageExporter: ExporterPlugin = {
  id: 'image-exporter',

  getTargets(sourceFile: FileInfo, runtime: ExporterRuntime): ExportTargetOption[] {
    const ext = normalizeSourceExtension(sourceFile)
    if (!SOURCE_IMAGE_EXTENSIONS.has(ext)) return []

    const magick = getComponentAvailability(runtime, 'imagemagick')
    const ffmpeg = getComponentAvailability(runtime, 'ffmpeg')
    const hasMagick = Boolean(resolveToolPath('magick', runtime.toolRuntime)) || magick.installed
    const hasFfmpeg = Boolean(resolveToolPath('ffmpeg', runtime.toolRuntime)) || ffmpeg.installed
    const canUseBuiltinForSource = BUILTIN_RASTER_EXTENSIONS.has(ext)

    return IMAGE_TARGETS.filter(
      (target) => target.format !== ext && !(target.format === 'jpg' && ext === 'jpeg')
    ).map((target) => {
      const canBuiltin =
        canUseBuiltinForSource &&
        target.builtinSupported &&
        // Node test ortamı dışında nativeImage mevcuttur; jpg dahili destekli kabul edilir
        true
      if (canBuiltin) {
        return {
          targetFormat: target.format,
          label: target.label,
          category: target.format === 'pdf' ? 'document' : 'image',
          extensions: target.extensions,
          mimeType: target.mimeType,
          engine: 'builtin',
          lossless: target.lossless,
          description: target.description
        }
      }

      if (hasMagick) {
        return {
          targetFormat: target.format,
          label: target.label,
          category: target.format === 'pdf' ? 'document' : 'image',
          extensions: target.extensions,
          mimeType: target.mimeType,
          engine: 'imagemagick',
          requiresComponent: 'imagemagick',
          componentInstalled: true,
          componentConfigured: magick.configured,
          lossless: target.lossless,
          description: target.description
        }
      }

      const ffmpegSupported = resolveFfmpegImageFormat(target.format).length > 0
      if (hasFfmpeg && ffmpegSupported) {
        return {
          targetFormat: target.format,
          label: target.label,
          category: 'image',
          extensions: target.extensions,
          mimeType: target.mimeType,
          engine: 'ffmpeg',
          requiresComponent: 'ffmpeg',
          componentInstalled: true,
          componentConfigured: ffmpeg.configured,
          lossless: target.lossless,
          description: target.description
        }
      }

      return {
        targetFormat: target.format,
        label: target.label,
        category: target.format === 'pdf' ? 'document' : 'image',
        extensions: target.extensions,
        mimeType: target.mimeType,
        engine: 'imagemagick',
        requiresComponent: 'imagemagick',
        componentInstalled: magick.installed,
        componentConfigured: magick.configured,
        lossless: target.lossless,
        description: target.description
      }
    })
  },

  canConvert(sourceFile: FileInfo, targetFormat: string): boolean {
    const ext = normalizeSourceExtension(sourceFile)
    if (!SOURCE_IMAGE_EXTENSIONS.has(ext)) return false
    const fmt = targetFormat.toLowerCase()
    return IMAGE_TARGETS.some((t) => t.format === fmt || t.extensions.includes(fmt))
  },

  async convert(context: ExportExecutionContext): Promise<void> {
    const sourceExt = normalizeSourceExtension(context.sourceFile)
    const fmt =
      context.targetFormat.toLowerCase() === 'jpeg' ? 'jpg' : context.targetFormat.toLowerCase()
    const quality = context.options.quality ?? 90
    await isValidFileNonEmpty(context.sourcePath)

    await atomicConvertToFile(context.sourcePath, context.outputPath, fmt, async (tempPath) => {
      context.onProgress?.(20, 'Görsel çözümleniyor…')
      const didBuiltin = await tryBuiltinImageExport(
        context.sourcePath,
        sourceExt,
        tempPath,
        fmt,
        quality
      )
      if (didBuiltin) {
        context.onProgress?.(95)
        return
      }

      const magickPath = resolveToolPath('magick', context.runtime.toolRuntime)
      if (magickPath) {
        context.onProgress?.(40, 'ImageMagick ile dönüştürülüyor…')
        const { binaryPath, env } = getImageMagickEnvironment(context.runtime.toolRuntime)
        const args = [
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
          `${context.sourcePath}[0]`,
          '-auto-orient',
          '-strip',
          ...(fmt === 'jpg' || fmt === 'webp' || fmt === 'avif'
            ? ['-quality', String(Math.max(10, Math.min(100, quality)))]
            : []),
          tempPath
        ]
        await runExecutable(binaryPath, args, {
          timeoutMs: 90_000,
          maxOutputBytes: 2 * 1024 * 1024,
          signal: context.signal,
          env
        })
        context.onProgress?.(95)
        return
      }

      const ffmpegPath = resolveToolPath('ffmpeg', context.runtime.toolRuntime)
      const codecArgs = resolveFfmpegImageFormat(fmt)
      if (ffmpegPath && codecArgs.length > 0) {
        context.onProgress?.(40, 'FFmpeg ile dönüştürülüyor…')
        await runExecutable(
          ffmpegPath,
          [
            '-hide_banner',
            '-loglevel',
            'error',
            '-y',
            '-i',
            context.sourcePath,
            '-frames:v',
            '1',
            ...codecArgs,
            tempPath
          ],
          { timeoutMs: 90_000, maxOutputBytes: 2 * 1024 * 1024, signal: context.signal }
        )
        context.onProgress?.(95)
        return
      }

      throw new Error(
        `${sourceExt.toUpperCase()} -> ${fmt.toUpperCase()} görsel dönüşümü için ImageMagick (veya FFmpeg) bileşeni gereklidir.`
      )
    })
  }
}
