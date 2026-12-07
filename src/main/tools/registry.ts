import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import { isAbsolute, join, normalize, sep } from 'node:path'
import { ensureExecutablePermission, runExecutable } from './run'

export type ToolId = 'ffmpeg' | 'ffprobe' | 'exiftool' | '7z' | 'magick'

export interface ToolDefinition {
  id: ToolId
  name: string
  packageName: string
  versionArgs: string[]
}

export interface ToolRuntime {
  isPackaged?: boolean
  resourcesPath?: string
  projectRoot?: string
  platform?: NodeJS.Platform
  arch?: string
  componentMagickPath?: string | null
  componentFfmpegPath?: string | null
  componentFfprobePath?: string | null
  packageBinaryPaths?: Partial<Record<ToolId, string | null>>
  fileExists?: (path: string) => boolean
}

export interface ToolStatus {
  id: ToolId
  name: string
  installed: boolean
  path: string | null
  version: string | null
  error?: string
}

export class ToolUnavailableError extends Error {
  constructor(name: string) {
    super(`Araç bulunamadı: ${name}. Lütfen uygulama kurulumunu onarın.`)
    this.name = 'ToolUnavailableError'
  }
}

export const toolRegistry: Readonly<Record<ToolId, ToolDefinition>> = {
  ffmpeg: {
    id: 'ffmpeg',
    name: 'FFmpeg',
    packageName: 'FFmpeg LGPL (BtbN isteğe bağlı bileşen)',
    versionArgs: ['-version']
  },
  ffprobe: {
    id: 'ffprobe',
    name: 'FFprobe',
    packageName: 'FFmpeg LGPL (BtbN isteğe bağlı bileşen)',
    versionArgs: ['-version']
  },
  exiftool: {
    id: 'exiftool',
    name: 'ExifTool',
    packageName: 'exiftool-vendored',
    versionArgs: ['-ver']
  },
  '7z': {
    id: '7z',
    name: '7-Zip',
    packageName: '7zip-bin',
    versionArgs: ['i']
  },
  magick: {
    id: 'magick',
    name: 'ImageMagick',
    packageName: 'ImageMagick portable (isteğe bağlı bileşen)',
    versionArgs: ['-version']
  }
}

function getPackageBinaryPath(id: ToolId, runtime: ToolRuntime): string | null {
  const override = runtime.packageBinaryPaths?.[id]
  if (override !== undefined) return override
  if (id === 'ffmpeg') return runtime.componentFfmpegPath ?? null
  if (id === 'ffprobe') return runtime.componentFfprobePath ?? null
  if (id === 'magick') {
    if (runtime.componentMagickPath !== undefined) return runtime.componentMagickPath
    // ImageMagick artık uygulamayla paketlenmez; yalnızca geliştirme ortamındaki Win64 yerel aracına düşülür.
    if (
      runtime.isPackaged ||
      (runtime.platform ?? process.platform) !== 'win32' ||
      (runtime.arch ?? process.arch) !== 'x64'
    ) {
      return null
    }
    const root = runtime.projectRoot
    if (!root) return null
    return join(root, 'resources', 'bin', 'imagemagick', 'magick.exe')
  }

  const packageRoot = runtime.isPackaged
    ? join(runtime.resourcesPath ?? '', 'app.asar')
    : (runtime.projectRoot ?? process.cwd())
  if (!packageRoot || packageRoot === 'app.asar') return null

  const appRequire = createRequire(join(packageRoot, 'package.json'))
  try {
    if (id === 'exiftool') {
      const platform = runtime.platform ?? process.platform
      const packageName = platform === 'win32' ? 'exiftool-vendored.exe' : 'exiftool-vendored.pl'
      return appRequire(packageName) as string
    }
    return (appRequire('7zip-bin') as { path7za?: string }).path7za ?? null
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'MODULE_NOT_FOUND'
    ) {
      return null
    }
    throw error
  }
}

export function resolvePackagedBinaryPath(
  binaryPath: string,
  resourcesPath: string
): string | null {
  const normalizedPath = normalize(binaryPath)
  const nodeModulesMarker = `${sep}node_modules${sep}`
  const nodeModulesIndex = normalizedPath.lastIndexOf(nodeModulesMarker)
  if (nodeModulesIndex < 0) return null

  const packagePath = normalizedPath.slice(nodeModulesIndex + nodeModulesMarker.length)
  const normalizedPackagePath = normalize(packagePath)
  if (
    !packagePath ||
    isAbsolute(normalizedPackagePath) ||
    normalizedPackagePath === '..' ||
    normalizedPackagePath.startsWith(`..${sep}`)
  ) {
    return null
  }
  return join(resourcesPath, 'app.asar.unpacked', 'node_modules', packagePath)
}

export function resolveToolPath(id: ToolId, runtime: ToolRuntime = {}): string | null {
  const binaryPath = getPackageBinaryPath(id, runtime)
  if (!binaryPath) return null

  const isComponentTool = id === 'magick' || id === 'ffmpeg' || id === 'ffprobe'
  const resolvedPath =
    runtime.isPackaged && !isComponentTool
      ? resolvePackagedBinaryPath(binaryPath, runtime.resourcesPath ?? '')
      : binaryPath
  if (!resolvedPath) return null
  const exists = (runtime.fileExists ?? existsSync)(resolvedPath)
  if (!exists) return null
  if (!runtime.fileExists) {
    ensureExecutablePermission(resolvedPath)
  }
  return resolvedPath
}

export function requireToolPath(id: ToolId, runtime: ToolRuntime = {}): string {
  const path = resolveToolPath(id, runtime)
  if (!path) throw new ToolUnavailableError(toolRegistry[id].name)
  return path
}

export async function getToolStatus(id: ToolId, runtime: ToolRuntime = {}): Promise<ToolStatus> {
  const definition = toolRegistry[id]
  const path = resolveToolPath(id, runtime)
  if (!path) {
    return {
      id,
      name: definition.name,
      installed: false,
      path: null,
      version: null,
      error: `Araç bulunamadı: ${definition.name}.`
    }
  }

  try {
    const result = await runExecutable(path, definition.versionArgs, {
      timeoutMs: 10_000,
      maxOutputBytes: 1024 * 1024
    })
    const version = `${result.stdout}\n${result.stderr}`.match(
      /(?:ffmpeg|ffprobe) version\s+([^\s]+)|7-Zip\s+([^\s]+)|ImageMagick\s+([^\s]+)|^\s*([0-9]+(?:\.[0-9]+)+)/im
    )
    return {
      id,
      name: definition.name,
      installed: true,
      path,
      version: version?.[1] ?? version?.[2] ?? version?.[3] ?? version?.[4] ?? 'bilinmiyor'
    }
  } catch (error) {
    return {
      id,
      name: definition.name,
      installed: false,
      path,
      version: null,
      error: `${definition.name} çalıştırılamadı: ${
        error instanceof Error ? error.message : 'Bilinmeyen hata.'
      }`
    }
  }
}
