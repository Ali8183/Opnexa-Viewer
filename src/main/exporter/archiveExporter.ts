import { createReadStream, createWriteStream } from 'node:fs'
import { lstat, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { createGunzip, createGzip, gunzipSync, zstdDecompressSync } from 'node:zlib'
import { path7za } from '7zip-bin'
import { zipSync } from 'fflate'
import tar from 'tar-stream'
import yauzl from 'yauzl'
import type { ExportTargetOption, FileInfo } from '../../shared/types'
import { listArchiveEntries, MAX_ARCHIVE_ENTRIES, resolveArchiveBinaryPath } from '../archive'
import { runBinaryExecutable, runExecutable } from '../tools/run'
import type { ExportExecutionContext, ExporterPlugin } from './types'
import { normalizeSourceExtension } from './utils'
import { atomicConvertToFile } from './verify'

const ARCHIVE_SOURCE_EXTENSIONS = new Set([
  'zip',
  'tar',
  'tgz',
  'tar.gz',
  'gz',
  'bz2',
  'tbz2',
  'xz',
  'txz',
  '7z',
  'rar',
  'zst',
  'lz4',
  'jar',
  'war',
  'apk',
  'cbz',
  'cbr',
  'msix',
  'appx'
])

const MAX_REPACK_EXPANDED_BYTES = 500 * 1024 * 1024

function assertSafeRelativeEntry(entryName: string): string {
  const normalized = entryName.replace(/\\/g, '/').replace(/^\/+/, '')
  if (
    !normalized ||
    entryName.startsWith('/') ||
    entryName.startsWith('\\') ||
    /^[A-Za-z]:/.test(entryName) ||
    entryName.includes('\0')
  ) {
    throw new Error(`Arşiv girdisinde geçersiz dosya yolu: ${entryName}`)
  }
  const segments = normalized.split('/').filter(Boolean)
  if (segments.length === 0 || segments.some((seg) => seg === '..' || seg === '.')) {
    throw new Error(`Arşiv girdisinde yol geçişi (path traversal) engellendi: ${entryName}`)
  }
  return segments.join('/')
}

async function extractZipSafely(sourcePath: string, stagingDir: string): Promise<void> {
  return new Promise((resolveDone, reject) => {
    yauzl.open(sourcePath, { lazyEntries: true, autoClose: true }, (error, zipFile) => {
      if (error || !zipFile) {
        reject(error ?? new Error('ZIP arşivi açılamadı.'))
        return
      }
      let totalBytes = 0
      let count = 0
      let finished = false
      const fail = (cause: unknown): void => {
        if (finished) return
        finished = true
        zipFile.close()
        reject(cause)
      }

      zipFile.on('error', fail)
      zipFile.on('end', () => {
        if (!finished) {
          finished = true
          resolveDone()
        }
      })
      zipFile.on('entry', (entry) => {
        count += 1
        if (count > MAX_ARCHIVE_ENTRIES) {
          fail(new RangeError('Arşiv 10.000 girdi sınırını aşıyor.'))
          return
        }
        const isDir = entry.fileName.endsWith('/') || entry.fileName.endsWith('\\')
        let rel: string
        try {
          rel = assertSafeRelativeEntry(entry.fileName)
        } catch (err) {
          fail(err)
          return
        }
        const dest = resolve(stagingDir, rel)
        if (!dest.startsWith(`${resolve(stagingDir)}`) || isDir) {
          if (isDir) {
            mkdir(dest, { recursive: true })
              .then(() => zipFile.readEntry())
              .catch(fail)
            return
          }
          fail(new Error('Arşiv hedef yolu kök dizin dışına çıkıyor.'))
          return
        }

        zipFile.openReadStream(entry, (streamErr, stream) => {
          if (streamErr || !stream) {
            fail(streamErr ?? new Error('ZIP girdisi okunamadı.'))
            return
          }
          mkdir(dirname(dest), { recursive: true })
            .then(() => {
              const out = createWriteStream(dest)
              stream.on('data', (chunk: Buffer) => {
                totalBytes += chunk.length
                if (totalBytes > MAX_REPACK_EXPANDED_BYTES) {
                  stream.destroy(new RangeError('Arşiv açılmış boyut sınırı (500 MB) aşıldı.'))
                }
              })
              stream.on('error', fail)
              out.on('error', fail)
              out.on('finish', () => zipFile.readEntry())
              stream.pipe(out)
            })
            .catch(fail)
        })
      })
      zipFile.readEntry()
    })
  })
}

async function extractTarStreamSafely(
  input: NodeJS.ReadableStream | Buffer,
  stagingDir: string,
  gzipped = false
): Promise<void> {
  return new Promise((resolveDone, reject) => {
    const extractor = tar.extract()
    let totalBytes = 0
    let count = 0
    let settled = false
    const fail = (err: unknown): void => {
      if (settled) return
      settled = true
      reject(err)
    }

    extractor.on('error', fail)
    extractor.on('finish', () => {
      if (!settled) {
        settled = true
        resolveDone()
      }
    })
    extractor.on('entry', (header, entryStream, next) => {
      count += 1
      if (count > MAX_ARCHIVE_ENTRIES) {
        fail(new RangeError('TAR arşivi 10.000 girdi sınırını aşıyor.'))
        entryStream.resume()
        return
      }
      if (header.type === 'symlink' || header.type === 'link') {
        fail(new Error('Güvenlik nedeniyle sembolik bağ içeren arşivler yeniden paketlenmez.'))
        entryStream.resume()
        return
      }
      let rel: string
      try {
        rel = assertSafeRelativeEntry(header.name)
      } catch (err) {
        fail(err)
        entryStream.resume()
        return
      }
      const dest = resolve(stagingDir, rel)
      if (header.type === 'directory') {
        entryStream.resume()
        mkdir(dest, { recursive: true })
          .then(() => next())
          .catch(fail)
        return
      }
      mkdir(dirname(dest), { recursive: true })
        .then(() => {
          const out = createWriteStream(dest)
          entryStream.on('data', (chunk: unknown) => {
            totalBytes += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(String(chunk))
            if (totalBytes > MAX_REPACK_EXPANDED_BYTES) {
              entryStream.destroy(new RangeError('Arşiv açılmış boyut sınırı (500 MB) aşıldı.'))
            }
          })
          entryStream.on('error', fail)
          out.on('error', fail)
          out.on('finish', () => next())
          entryStream.pipe(out)
        })
        .catch(fail)
    })

    if (Buffer.isBuffer(input)) {
      extractor.end(input)
    } else if (gzipped) {
      const gunzip = createGunzip()
      gunzip.on('error', fail)
      input.on('error', fail)
      input.pipe(gunzip).pipe(extractor)
    } else {
      input.on('error', fail)
      input.pipe(extractor)
    }
  })
}

async function extractSourceArchiveSafely(
  sourcePath: string,
  ext: string,
  stagingDir: string
): Promise<void> {
  const listing = await listArchiveEntries(sourcePath, ext, MAX_ARCHIVE_ENTRIES)
  if (listing.truncated) {
    throw new RangeError('Arşiv 10.000 girdi sınırını aştığı için dönüştürülemiyor.')
  }
  const declaredTotal = listing.entries.reduce((sum, item) => sum + item.size, 0)
  if (declaredTotal > MAX_REPACK_EXPANDED_BYTES) {
    throw new RangeError('Arşiv açılmış boyutu 500 MB güvenlik sınırını aşıyor.')
  }
  for (const entry of listing.entries) {
    assertSafeRelativeEntry(entry.name)
  }

  if (['zip', 'jar', 'war', 'apk', 'cbz', 'msix', 'appx'].includes(ext)) {
    await extractZipSafely(sourcePath, stagingDir)
    return
  }
  if (ext === 'tar') {
    await extractTarStreamSafely(createReadStream(sourcePath), stagingDir, false)
    return
  }
  if (ext === 'tgz' || ext === 'tar.gz') {
    await extractTarStreamSafely(createReadStream(sourcePath), stagingDir, true)
    return
  }
  if (ext === 'gz') {
    const gzBytes = gunzipSync(await readFile(sourcePath), {
      maxOutputLength: MAX_REPACK_EXPANDED_BYTES
    })
    const innerName = assertSafeRelativeEntry(
      basename(sourcePath).replace(/\.gz$/i, '') || 'data.bin'
    )
    await writeFile(join(stagingDir, innerName), gzBytes)
    return
  }
  if (ext === 'zst') {
    const zstBytes = zstdDecompressSync(await readFile(sourcePath), {
      maxOutputLength: MAX_REPACK_EXPANDED_BYTES
    })
    if (zstBytes.length >= 263 && zstBytes.subarray(257, 262).toString('ascii') === 'ustar') {
      await extractTarStreamSafely(zstBytes, stagingDir)
    } else {
      const innerName = assertSafeRelativeEntry(
        basename(sourcePath).replace(/\.zst$/i, '') || 'data.bin'
      )
      await writeFile(join(stagingDir, innerName), zstBytes)
    }
    return
  }

  const binary = resolveArchiveBinaryPath(path7za)
  if (ext === 'bz2' || ext === 'tbz2' || ext === 'xz' || ext === 'txz') {
    const { stdout } = await runBinaryExecutable(binary, ['x', '-so', '-y', '--', sourcePath], {
      timeoutMs: 90_000,
      maxOutputBytes: MAX_REPACK_EXPANDED_BYTES
    })
    if (stdout.length >= 263 && stdout.subarray(257, 262).toString('ascii') === 'ustar') {
      await extractTarStreamSafely(stdout, stagingDir)
    } else {
      const innerName = assertSafeRelativeEntry(
        basename(sourcePath).replace(/\.(?:bz2|tbz2|xz|txz)$/i, '') || 'data.bin'
      )
      await writeFile(join(stagingDir, innerName), stdout)
    }
    return
  }

  // 7z, rar, cbr
  await runExecutable(binary, ['x', '-y', `-o${stagingDir}`, '--', sourcePath], {
    timeoutMs: 120_000,
    maxOutputBytes: 4 * 1024 * 1024
  })
}

async function collectStagingFiles(
  rootDir: string,
  currentDir = rootDir,
  files: Array<{ rel: string; abs: string }> = []
): Promise<Array<{ rel: string; abs: string }>> {
  const entries = await readdir(currentDir)
  for (const name of entries) {
    const abs = join(currentDir, name)
    const info = await lstat(abs)
    if (info.isSymbolicLink()) continue
    if (info.isDirectory()) {
      await collectStagingFiles(rootDir, abs, files)
    } else if (info.isFile()) {
      const rel = abs.slice(rootDir.length + 1).replace(/\\/g, '/')
      files.push({ rel, abs })
    }
  }
  return files
}

async function packDirectoryToTar(
  stagingDir: string,
  outPath: string,
  gzip: boolean
): Promise<void> {
  const files = await collectStagingFiles(stagingDir)
  const pack = tar.pack()
  const destStream = createWriteStream(outPath)
  const pipelinePromise = gzip
    ? pipeline(pack, createGzip(), destStream)
    : pipeline(pack, destStream)

  for (const file of files) {
    const data = await readFile(file.abs)
    await new Promise<void>((resolveEntry, rejectEntry) => {
      pack.entry({ name: file.rel, size: data.length }, data, (err) => {
        if (err) rejectEntry(err)
        else resolveEntry()
      })
    })
  }
  pack.finalize()
  await pipelinePromise
}

export const archiveExporter: ExporterPlugin = {
  id: 'archive-exporter',

  getTargets(sourceFile: FileInfo): ExportTargetOption[] {
    const ext = normalizeSourceExtension(sourceFile)
    if (!ARCHIVE_SOURCE_EXTENSIONS.has(ext)) return []

    return [
      {
        targetFormat: 'zip',
        label: 'ZIP Arşivi (.zip)',
        extensions: ['zip'],
        mimeType: 'application/zip'
      },
      {
        targetFormat: 'tar',
        label: 'TAR Arşivi (.tar)',
        extensions: ['tar'],
        mimeType: 'application/x-tar'
      },
      {
        targetFormat: 'tar.gz',
        label: 'Gzip TAR Arşivi (.tar.gz)',
        extensions: ['tar.gz', 'tgz'],
        mimeType: 'application/gzip'
      },
      {
        targetFormat: '7z',
        label: '7-Zip Arşivi (.7z)',
        extensions: ['7z'],
        mimeType: 'application/x-7z-compressed'
      }
    ]
      .filter(
        (item) => item.targetFormat !== ext && !(ext === 'tgz' && item.targetFormat === 'tar.gz')
      )
      .map((item) => ({
        targetFormat: item.targetFormat,
        label: item.label,
        category: 'archive',
        extensions: item.extensions,
        mimeType: item.mimeType,
        engine: 'builtin',
        lossless: true,
        description: 'Zip-bomb ve yol geçişi korumalı kayıpsız arşiv yeniden paketleme.'
      }))
  },

  canConvert(sourceFile: FileInfo, targetFormat: string): boolean {
    const ext = normalizeSourceExtension(sourceFile)
    if (!ARCHIVE_SOURCE_EXTENSIONS.has(ext)) return false
    const fmt = targetFormat.toLowerCase()
    return ['zip', 'tar', 'tar.gz', 'tgz', '7z'].includes(fmt)
  },

  async convert(context: ExportExecutionContext): Promise<void> {
    const sourceExt = normalizeSourceExtension(context.sourceFile)
    const fmt =
      context.targetFormat.toLowerCase() === 'tgz' ? 'tar.gz' : context.targetFormat.toLowerCase()
    const info = await stat(context.sourcePath)
    if (!info.isFile() || info.size === 0) throw new TypeError('Arşiv dosyası geçersiz veya boş.')

    await atomicConvertToFile(context.sourcePath, context.outputPath, fmt, async (tempPath) => {
      await mkdir(context.runtime.tempRoot, { recursive: true })
      const stagingDir = await mkdtemp(join(context.runtime.tempRoot, 'archive-repack-'))
      try {
        context.onProgress?.(20, 'Arşiv güvenli geçici alana çıkarılıyor…')
        await extractSourceArchiveSafely(context.sourcePath, sourceExt, stagingDir)
        const files = await collectStagingFiles(stagingDir)
        if (files.length === 0) {
          throw new Error('Arşivde dönüştürülecek dosya girdisi bulunamadı.')
        }
        context.onProgress?.(65, 'Hedef arşiv paketleniyor…')

        if (fmt === 'zip') {
          const map: Record<string, Uint8Array> = {}
          for (const file of files) {
            map[file.rel] = new Uint8Array(await readFile(file.abs))
          }
          await writeFile(tempPath, zipSync(map, { level: 6 }))
        } else if (fmt === 'tar' || fmt === 'tar.gz') {
          await packDirectoryToTar(stagingDir, tempPath, fmt === 'tar.gz')
        } else if (fmt === '7z') {
          const binary = resolveArchiveBinaryPath(path7za)
          const topEntries = await readdir(stagingDir)
          await runExecutable(
            binary,
            [
              'a',
              '-t7z',
              '-y',
              '--',
              tempPath,
              ...topEntries.map((entry) => join(stagingDir, entry))
            ],
            { timeoutMs: 120_000, maxOutputBytes: 4 * 1024 * 1024, signal: context.signal }
          )
        } else {
          throw new TypeError(`Desteklenmeyen hedef arşiv formatı: ${fmt}`)
        }
        context.onProgress?.(95)
      } finally {
        await rm(stagingDir, { recursive: true, force: true }).catch(() => {})
      }
    })
  }
}
