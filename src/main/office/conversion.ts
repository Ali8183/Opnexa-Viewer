import { cp, mkdtemp, mkdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { ConversionCache, CacheIdentity } from '../convert/cache'
import { createCacheKey } from '../convert/cache'
import { runExecutable } from '../tools/run'

const MAX_OFFICE_PDF_BYTES = 100 * 1024 * 1024
const CONVERSION_TIMEOUT_MS = 5 * 60 * 1000
export const LIBREOFFICE_MACRO_DISABLED_PROFILE = `<?xml version="1.0" encoding="UTF-8"?>
<oor:items xmlns:oor="http://openoffice.org/2001/registry" xmlns:xs="http://www.w3.org/2001/XMLSchema">
  <item oor:path="/org.openoffice.Office.Common/Security/Scripting">
    <prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop>
  </item>
</oor:items>`

export interface OfficeConversionOptions {
  cache: ConversionCache
  binaryPath: string
  signal?: AbortSignal
  onProgress?: (percent: number) => void
}

export function buildSofficeArgs(
  inputPath: string,
  outputDirectory: string,
  userProfileDirectory: string
): string[] {
  if (!inputPath || !outputDirectory || !userProfileDirectory) {
    throw new TypeError('LibreOffice dönüştürme yolları eksik.')
  }
  const profileUrl = pathToFileURL(userProfileDirectory).href.replace(/[&;]/g, (character) =>
    character === '&' ? '%26' : '%3B'
  )
  return [
    '--headless',
    '--nologo',
    '--nodefault',
    '--norestore',
    '--nolockcheck',
    `-env:UserInstallation=${profileUrl}`,
    '--convert-to',
    'pdf',
    '--outdir',
    outputDirectory,
    inputPath
  ]
}

export async function convertOfficeFile(
  inputPath: string,
  options: OfficeConversionOptions
): Promise<{ path: string; cacheKey: string }> {
  const inputInfo = await stat(inputPath)
  if (!inputInfo.isFile()) throw new TypeError('Office dönüştürme girdisi bir dosya değil.')
  const identity: CacheIdentity = {
    path: inputPath,
    mtimeMs: inputInfo.mtimeMs,
    size: inputInfo.size
  }
  const cacheKey = createCacheKey(identity, 'pdf')
  const cachedPath = await options.cache.find(cacheKey, 'pdf')
  if (cachedPath) return { path: cachedPath, cacheKey }

  await mkdir(options.cache.directory, { recursive: true })
  const workingDirectory = await mkdtemp(join(options.cache.directory, 'libreoffice-'))
  const outputDirectory = join(workingDirectory, 'output')
  const profileDirectory = join(workingDirectory, 'profile')
  const templateProfileDirectory = join(options.cache.directory, 'libreoffice-profile-template')
  let temporaryOutput: string | null = null
  try {
    await mkdir(outputDirectory, { recursive: true })
    let hasWarmProfile = false
    try {
      const templateInfo = await stat(templateProfileDirectory)
      hasWarmProfile = templateInfo.isDirectory()
    } catch {
      hasWarmProfile = false
    }
    if (hasWarmProfile) {
      await cp(templateProfileDirectory, profileDirectory, { recursive: true })
    } else {
      await mkdir(profileDirectory, { recursive: true })
    }
    await mkdir(join(profileDirectory, 'user'), { recursive: true })
    await writeFile(
      join(profileDirectory, 'registrymodifications.xcu'),
      LIBREOFFICE_MACRO_DISABLED_PROFILE
    )
    await writeFile(
      join(profileDirectory, 'user', 'registrymodifications.xcu'),
      LIBREOFFICE_MACRO_DISABLED_PROFILE
    )

    options.onProgress?.(5)
    await runExecutable(
      options.binaryPath,
      buildSofficeArgs(inputPath, outputDirectory, profileDirectory),
      {
        timeoutMs: CONVERSION_TIMEOUT_MS,
        maxOutputBytes: 8 * 1024 * 1024,
        signal: options.signal
      }
    )
    if (!hasWarmProfile) {
      await cp(profileDirectory, templateProfileDirectory, { recursive: true }).catch(() => {})
    }
    options.onProgress?.(95)

    const outputName = `${basename(inputPath, extname(inputPath))}.pdf`
    const outputPath = join(outputDirectory, outputName)
    const outputInfo = await stat(outputPath)
    if (!outputInfo.isFile() || outputInfo.size === 0) {
      throw new Error('LibreOffice PDF çıktısı oluşturmadı.')
    }
    if (outputInfo.size > MAX_OFFICE_PDF_BYTES) {
      throw new RangeError('Dönüştürülen Office PDF dosyası 100 MB sınırını aşıyor.')
    }

    temporaryOutput = await options.cache.createTempPath('pdf')
    await rename(outputPath, temporaryOutput)
    const path = await options.cache.commit(temporaryOutput, cacheKey, 'pdf')
    temporaryOutput = null
    options.onProgress?.(100)
    return { path, cacheKey }
  } finally {
    if (temporaryOutput) await rm(temporaryOutput, { force: true })
    await rm(workingDirectory, { recursive: true, force: true })
  }
}
