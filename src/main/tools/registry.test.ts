import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { resolvePackagedBinaryPath, resolveToolPath, toolRegistry } from './registry'

let tempDirectory: string

afterEach(async () => {
  if (tempDirectory) await rm(tempDirectory, { recursive: true, force: true })
})

describe('sidecar tool registry', () => {
  it('registers all required tools with version commands', () => {
    expect(Object.keys(toolRegistry).sort()).toEqual([
      '7z',
      'exiftool',
      'ffmpeg',
      'ffprobe',
      'magick'
    ])
    expect(toolRegistry.ffmpeg.versionArgs).toEqual(['-version'])
    expect(toolRegistry.exiftool.versionArgs).toEqual(['-ver'])
  })

  it('resolves development binaries from node_modules', async () => {
    tempDirectory = await mkdtemp(join(tmpdir(), 'tool-registry-'))
    const binary = join(tempDirectory, 'node_modules', 'ffmpeg-static', 'ffmpeg.exe')
    await mkdir(join(tempDirectory, 'node_modules', 'ffmpeg-static'), { recursive: true })
    await writeFile(binary, 'test')

    expect(
      resolveToolPath('ffmpeg', {
        packageBinaryPaths: { ffmpeg: binary },
        projectRoot: tempDirectory,
        isPackaged: false
      })
    ).toBe(binary)
  })

  it('maps packaged binaries under resources/app.asar.unpacked', async () => {
    tempDirectory = await mkdtemp(join(tmpdir(), 'tool-registry-'))
    const resourcesPath = join(tempDirectory, 'resources')
    const packedPath = join(
      tempDirectory,
      'app.asar',
      'node_modules',
      '7zip-bin',
      'win',
      'x64',
      '7za.exe'
    )
    const unpackedPath = join(
      resourcesPath,
      'app.asar.unpacked',
      'node_modules',
      '7zip-bin',
      'win',
      'x64',
      '7za.exe'
    )
    await mkdir(join(unpackedPath, '..'), { recursive: true })
    await writeFile(unpackedPath, 'test')

    expect(resolvePackagedBinaryPath(packedPath, resourcesPath)).toBe(unpackedPath)
    expect(
      resolveToolPath('7z', {
        packageBinaryPaths: { '7z': packedPath },
        resourcesPath,
        isPackaged: true
      })
    ).toBe(unpackedPath)
  })

  it('resolves packaged ImageMagick from the resources directory', async () => {
    tempDirectory = await mkdtemp(join(tmpdir(), 'tool-registry-'))
    const resourcesPath = join(tempDirectory, 'resources')
    const binary = join(resourcesPath, 'bin', 'imagemagick', 'magick.exe')
    await mkdir(join(resourcesPath, 'bin', 'imagemagick'), { recursive: true })
    await writeFile(binary, 'test')

    expect(
      resolveToolPath('magick', {
        resourcesPath,
        isPackaged: true,
        platform: 'win32',
        arch: 'x64'
      })
    ).toBe(binary)
  })

  it('returns no path for missing binaries or paths outside node_modules', () => {
    expect(resolveToolPath('ffprobe', { packageBinaryPaths: { ffprobe: null } })).toBeNull()
    expect(resolvePackagedBinaryPath('C:\\tools\\ffmpeg.exe', 'C:\\app\\resources')).toBeNull()
  })
})
