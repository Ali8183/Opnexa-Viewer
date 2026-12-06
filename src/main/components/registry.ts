import type { OptionalComponentId } from '../../shared/types'

export type ComponentId = OptionalComponentId
export type ComponentArchiveType = 'msi' | '7z' | 'zip' | 'tar.xz'
export type PlatformArchKey = 'win32-x64' | 'darwin-arm64' | 'darwin-x64' | 'linux-x64'

export interface ComponentArtifactDefinition {
  version: string
  url: string
  sha256: string
  sizeBytes: number
  archiveType: ComponentArchiveType
  executableName: string
  probeExecutableName?: string
  allowedHosts: readonly string[]
}

export interface ComponentDefinition {
  id: ComponentId
  name: string
  installationFolderName: string
  platforms: Partial<Record<PlatformArchKey, ComponentArtifactDefinition>>
}

const VALID_PLATFORM_KEYS = new Set<PlatformArchKey>([
  'win32-x64',
  'darwin-arm64',
  'darwin-x64',
  'linux-x64'
])

/** Verilen işletim sistemi ve işlemci mimarisini kayıt anahtarına eşler. */
export function getPlatformArchKey(
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch
): PlatformArchKey | null {
  const candidate = `${platform}-${arch}` as PlatformArchKey
  return VALID_PLATFORM_KEYS.has(candidate) ? candidate : null
}

/** Verilen bileşen tanımının hedef platform/mimari ikilisini döndürür; yoksa null. */
export function getComponentArtifact(
  definition: ComponentDefinition,
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch
): ComponentArtifactDefinition | null {
  const key = getPlatformArchKey(platform, arch)
  if (!key) return null
  return definition.platforms[key] ?? null
}

const GITHUB_RELEASE_HOSTS = [
  'github.com',
  'release-assets.githubusercontent.com',
  'objects.githubusercontent.com'
] as const

export const componentRegistry: Readonly<Record<ComponentId, ComponentDefinition>> = {
  libreoffice: {
    id: 'libreoffice',
    name: 'LibreOffice',
    installationFolderName: 'libreoffice',
    platforms: {
      'win32-x64': {
        version: '26.2.7.3',
        url: 'https://downloadarchive.documentfoundation.org/libreoffice/old/26.2.7.3/win/x86_64/LibreOffice_26.2.7.3_Win_x86-64.msi',
        sha256: '480fecf759fc6393bd614fbf43753eb95a8198fc1a065d41b727e3b664cd1e59',
        sizeBytes: 373_121_024,
        archiveType: 'msi',
        executableName: 'soffice.exe',
        allowedHosts: [
          'downloadarchive.documentfoundation.org',
          'download.documentfoundation.org',
          'ftp.linux.org.tr',
          'mirror.download.org',
          'mirror.stadtwerke-soest.de',
          'mirror.kumi.systems',
          'mirrors.dotsrc.org'
        ]
      }
    }
  },
  imagemagick: {
    id: 'imagemagick',
    name: 'ImageMagick',
    installationFolderName: 'imagemagick',
    platforms: {
      'win32-x64': {
        version: '7.1.2-36',
        // Resmî GitHub Release (.7z portable): 7zip-bin ile doğrudan kullanıcı alanına açılır (~11.6 MiB).
        url: 'https://github.com/ImageMagick/ImageMagick/releases/download/7.1.2-36/ImageMagick-7.1.2-36-portable-Q16-HDRI-x64.7z',
        sha256: 'e7c705840e2d989eb9fdbd5c2ac87c5b7a9f95b97daee1a1e6e66aa152548ae5',
        sizeBytes: 12_205_968,
        archiveType: '7z',
        executableName: 'magick.exe',
        allowedHosts: GITHUB_RELEASE_HOSTS
      }
    }
  },
  ghostscript: {
    id: 'ghostscript',
    name: 'Ghostscript',
    installationFolderName: 'ghostscript',
    platforms: {
      'win32-x64': {
        version: '10.08.0',
        // Resmî Artifex GitHub Release (gs10080w64.exe): 7zip-bin ile kullanıcı alanına açılır.
        url: 'https://github.com/ArtifexSoftware/ghostpdl-downloads/releases/download/gs10080/gs10080w64.exe',
        sha256: '52a91b8bf09298788d7a57b9206127026c23eacd75405f0a131e26dc381dce50',
        sizeBytes: 65_093_120,
        archiveType: '7z',
        executableName: 'gswin64c.exe',
        allowedHosts: GITHUB_RELEASE_HOSTS
      }
    }
  },
  ffmpeg: {
    id: 'ffmpeg',
    name: 'FFmpeg (LGPL)',
    installationFolderName: 'ffmpeg',
    platforms: {
      'win32-x64': {
        version: '8.1.4',
        // Resmî BtbN/FFmpeg-Builds LGPL shared paketi: ffmpeg.exe + ffprobe.exe + LGPL DLL'ler (~77.8 MiB).
        url: 'https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/autobuild-2026-12-06-12-40/ffmpeg-n8.1.4-4-g49be4137df-win64-lgpl-shared-8.1.zip',
        sha256: 'ad928fad6b559d505922dadb4e28f827b9972ae8db5c2cdb2cff10e78e4c2027',
        sizeBytes: 81_596_952,
        archiveType: 'zip',
        executableName: 'ffmpeg.exe',
        probeExecutableName: 'ffprobe.exe',
        allowedHosts: GITHUB_RELEASE_HOSTS
      },
      'linux-x64': {
        version: '8.1.4',
        url: 'https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/autobuild-2026-12-06-12-40/ffmpeg-n8.1.4-4-g49be4137df-linux64-lgpl-8.1.tar.xz',
        sha256: '9740b38685700d9d66cee90398c201d1905839d4d0fc3f0f3af35fa89fb92425',
        sizeBytes: 56_603_036,
        archiveType: 'tar.xz',
        executableName: 'ffmpeg',
        probeExecutableName: 'ffprobe',
        allowedHosts: GITHUB_RELEASE_HOSTS
      }
    }
  }
}
