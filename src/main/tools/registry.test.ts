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

  it('resolves ImageMagick from component path in packaged mode and returns null when absent', async () => {
    tempDirectory = await mkdtemp(join(tmpdir(), 'tool-registry-'))
    const resourcesPath = join(tempDirectory, 'resources')
    const componentBinary = join(
      tempDirectory,
      'components',
      'imagemagick',
      '7.1.2-36',
      'magick.exe'
    )
    await mkdir(join(componentBinary, '..'), { recursive: true })
    await writeFile(componentBinary, 'test')

    expect(
      resolveToolPath('magick', {
        resourcesPath,
        isPackaged: true,
        platform: 'win32',
        arch: 'x64'
      })
    ).toBeNull()

    expect(
      resolveToolPath('magick', {
        resourcesPath,
        isPackaged: true,
        platform: 'win32',
        arch: 'x64',
        componentMagickPath: componentBinary
      })
    ).toBe(componentBinary)

    const devBinary = join(tempDirectory, 'dev', 'resources', 'bin', 'imagemagick', 'magick.exe')
    await mkdir(join(devBinary, '..'), { recursive: true })
    await writeFile(devBinary, 'dev test')
    expect(
      resolveToolPath('magick', {
        projectRoot: join(tempDirectory, 'dev'),
        isPackaged: false,
        platform: 'win32',
        arch: 'x64'
      })
    ).toBe(devBinary)
  })

  it('returns no path for missing binaries or paths outside node_modules', () => {
    expect(resolveToolPath('ffprobe', { packageBinaryPaths: { ffprobe: null } })).toBeNull()
    expect(resolvePackagedBinaryPath('C:\\tools\\ffmpeg.exe', 'C:\\app\\resources')).toBeNull()
  })
})
