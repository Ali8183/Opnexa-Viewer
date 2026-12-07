import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { resolvePackagedBinaryPath, resolveToolPath, toolRegistry } from './registry'
import { ensureExecutablePermission } from './run'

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

  it('resolves component FFmpeg and FFprobe binaries and platform-specific ExifTool', async () => {
    tempDirectory = await mkdtemp(join(tmpdir(), 'tool-registry-'))
    const ffmpegBin = join(tempDirectory, 'components', 'ffmpeg', '8.1.4', 'bin', 'ffmpeg.exe')
    const ffprobeBin = join(tempDirectory, 'components', 'ffmpeg', '8.1.4', 'bin', 'ffprobe.exe')
    await mkdir(join(ffmpegBin, '..'), { recursive: true })
    await writeFile(ffmpegBin, 'test')
    await writeFile(ffprobeBin, 'test')

    expect(
      resolveToolPath('ffmpeg', {
        componentFfmpegPath: ffmpegBin,
        projectRoot: tempDirectory,
        isPackaged: true
      })
    ).toBe(ffmpegBin)
    expect(
      resolveToolPath('ffprobe', {
        componentFfprobePath: ffprobeBin,
        projectRoot: tempDirectory,
        isPackaged: true
      })
    ).toBe(ffprobeBin)
    expect(resolveToolPath('ffmpeg', { projectRoot: tempDirectory, isPackaged: true })).toBeNull()

    const plExifTool = join(tempDirectory, 'exiftool-pl')
    await writeFile(plExifTool, 'pl')
    expect(
      resolveToolPath('exiftool', {
        packageBinaryPaths: { exiftool: plExifTool },
        platform: 'linux',
        arch: 'x64',
        isPackaged: false
      })
    ).toBe(plExifTool)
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

  it('ensures POSIX execute permission on EACCES without affecting win32', () => {
    let accessCalls = 0
    let chmodCalls = 0
    ensureExecutablePermission('/tmp/7za', {
      platform: 'win32',
      accessSync: () => {
        accessCalls += 1
      },
      chmodSync: () => {
        chmodCalls += 1
      }
    })
    expect(accessCalls).toBe(0)
    expect(chmodCalls).toBe(0)

    let posixChecks = 0
    let appliedMode = 0
    ensureExecutablePermission('/tmp/7za', {
      platform: 'darwin',
      accessSync: () => {
        posixChecks += 1
        if (posixChecks === 1) {
          throw Object.assign(new Error('permission denied'), { code: 'EACCES' })
        }
      },
      chmodSync: (_path, mode) => {
        appliedMode = Number(mode)
      }
    })
    expect(posixChecks).toBe(2)
    expect(appliedMode).toBe(0o755)

    expect(() =>
      ensureExecutablePermission('/tmp/7za', {
        platform: 'linux',
        accessSync: () => {
          throw Object.assign(new Error('permission denied'), { code: 'EACCES' })
        },
        chmodSync: () => {
          throw Object.assign(new Error('operation not permitted'), { code: 'EPERM' })
        }
      })
    ).toThrow(/Çalıştırma izni verilemedi \(\/tmp\/7za\)/)

    let enoentChmodCalls = 0
    expect(() =>
      ensureExecutablePermission('/tmp/missing-7za', {
        platform: 'linux',
        accessSync: () => {
          throw Object.assign(new Error('no such file'), { code: 'ENOENT' })
        },
        chmodSync: () => {
          enoentChmodCalls += 1
        }
      })
    ).not.toThrow()
    expect(enoentChmodCalls).toBe(0)
  })
})
