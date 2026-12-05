import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile
} from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const VERSION = '7.1.2-36'
const ARCHIVE_URL = `https://github.com/ImageMagick/ImageMagick/releases/download/${VERSION}/ImageMagick-${VERSION}-portable-Q16-HDRI-x64.7z`
const SHA256 = 'e7c705840e2d989eb9fdbd5c2ac87c5b7a9f95b97daee1a1e6e66aa152548ae5'
const MAX_ARCHIVE_BYTES = 100 * 1024 * 1024
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

export function verifyImageMagickArchive(data: Uint8Array, expectedSha256 = SHA256): void {
  if (!/^[a-f0-9]{64}$/i.test(expectedSha256)) {
    throw new TypeError('ImageMagick SHA-256 değeri geçersiz.')
  }
  const actual = createHash('sha256').update(data).digest('hex')
  if (actual.toLowerCase() !== expectedSha256.toLowerCase()) {
    throw new Error(`ImageMagick arşiv SHA-256 doğrulaması başarısız: ${actual}`)
  }
}

async function findMagickDirectory(directory: string, depth = 0): Promise<string | null> {
  if (depth > 6) return null
  const entries = await readdir(directory, { withFileTypes: true })
  if (entries.some((entry) => entry.isFile() && entry.name.toLowerCase() === 'magick.exe')) {
    return directory
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const nested = await findMagickDirectory(join(directory, entry.name), depth + 1)
    if (nested) return nested
  }
  return null
}

async function main(): Promise<void> {
  if (process.platform !== 'win32' || process.arch !== 'x64') {
    throw new Error('ImageMagick paket aracı yalnızca Windows x64 üzerinde hazırlanabilir.')
  }

  const binDirectory = join(projectRoot, 'resources', 'bin')
  const targetDirectory = join(binDirectory, 'imagemagick')
  await mkdir(binDirectory, { recursive: true })
  const stageDirectory = await mkdtemp(join(binDirectory, '.imagemagick-stage-'))

  try {
    const marker = join(targetDirectory, '.every-file-type-open-version')
    try {
      if ((await readFile(marker, 'utf8')).trim() === VERSION) {
        await stat(join(targetDirectory, 'magick.exe'))
        console.info(`ImageMagick ${VERSION} is already prepared.`)
        return
      }
    } catch (error) {
      if (!(
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'ENOENT'
      )) {
        throw error
      }
    }

    const response = await fetch(ARCHIVE_URL, { signal: AbortSignal.timeout(120_000) })
    if (!response.ok)
      throw new Error(`ImageMagick indirme isteği başarısız: HTTP ${response.status}`)
    const declaredLength = Number(response.headers.get('content-length') ?? 0)
    if (declaredLength > MAX_ARCHIVE_BYTES) throw new RangeError('ImageMagick arşivi çok büyük.')
    const archive = Buffer.from(await response.arrayBuffer())
    if (archive.length > MAX_ARCHIVE_BYTES) throw new RangeError('ImageMagick arşivi çok büyük.')
    verifyImageMagickArchive(archive)

    const archivePath = join(stageDirectory, 'imagemagick.7z')
    const extractDirectory = join(stageDirectory, 'extract')
    await writeFile(archivePath, archive)
    await mkdir(extractDirectory)
    const appRequire = createRequire(join(projectRoot, 'package.json'))
    const sevenZipPath = appRequire('7zip-bin').path7za as string
    await execFileAsync(sevenZipPath, ['x', '-y', `-o${extractDirectory}`, archivePath], {
      shell: false,
      windowsHide: true,
      timeout: 120_000,
      maxBuffer: 2 * 1024 * 1024
    })

    const sourceDirectory = await findMagickDirectory(extractDirectory)
    if (!sourceDirectory) throw new Error('ImageMagick arşivinde magick.exe bulunamadı.')
    const preparedDirectory = join(stageDirectory, 'imagemagick')
    await cp(sourceDirectory, preparedDirectory, { recursive: true })
    await writeFile(join(preparedDirectory, '.every-file-type-open-version'), `${VERSION}\n`)
    await writeFile(
      join(preparedDirectory, 'README.txt'),
      'ImageMagick portable files are fetched by npm run fetch-tools.\n'
    )
    await rm(targetDirectory, { recursive: true, force: true })
    await rename(preparedDirectory, targetDirectory)
    console.info(`ImageMagick ${VERSION} verified and prepared at ${targetDirectory}.`)
  } finally {
    await rm(stageDirectory, { recursive: true, force: true })
  }
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  void main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'ImageMagick hazırlanamadı.')
    process.exitCode = 1
  })
}
