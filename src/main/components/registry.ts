import type { OptionalComponentId } from '../../shared/types'

export type ComponentId = OptionalComponentId
export type ComponentArchiveType = 'msi' | '7z'

export interface ComponentDefinition {
  id: ComponentId
  name: string
  version: string
  url: string
  sha256: string
  sizeBytes: number
  installationFolderName: string
  archiveType: ComponentArchiveType
  executableName: string
  allowedHosts: readonly string[]
}

export const componentRegistry: Readonly<Record<ComponentId, ComponentDefinition>> = {
  libreoffice: {
    id: 'libreoffice',
    name: 'LibreOffice',
    version: '26.2.7.3',
    url: 'https://downloadarchive.documentfoundation.org/libreoffice/old/26.2.7.3/win/x86_64/LibreOffice_26.2.7.3_Win_x86-64.msi',
    sha256: '480fecf759fc6393bd614fbf43753eb95a8198fc1a065d41b727e3b664cd1e59',
    sizeBytes: 373_121_024,
    installationFolderName: 'libreoffice',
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
  },
  imagemagick: {
    id: 'imagemagick',
    name: 'ImageMagick',
    version: '7.1.2-36',
    // Resmi GitHub Release (.7z portable): 7zip-bin ile doğrudan kullanıcı alanına açılır (~11.6 MiB).
    url: 'https://github.com/ImageMagick/ImageMagick/releases/download/7.1.2-36/ImageMagick-7.1.2-36-portable-Q16-HDRI-x64.7z',
    sha256: 'e7c705840e2d989eb9fdbd5c2ac87c5b7a9f95b97daee1a1e6e66aa152548ae5',
    sizeBytes: 12_205_968,
    installationFolderName: 'imagemagick',
    archiveType: '7z',
    executableName: 'magick.exe',
    allowedHosts: [
      'github.com',
      'release-assets.githubusercontent.com',
      'objects.githubusercontent.com'
    ]
  },
  ghostscript: {
    id: 'ghostscript',
    name: 'Ghostscript',
    version: '10.08.0',
    // Resmi Artifex GitHub Release (gs10080w64.exe): 7zip-bin ile kullanıcı alanına açılır.
    url: 'https://github.com/ArtifexSoftware/ghostpdl-downloads/releases/download/gs10080/gs10080w64.exe',
    sha256: '52a91b8bf09298788d7a57b9206127026c23eacd75405f0a131e26dc381dce50',
    sizeBytes: 65_093_120,
    installationFolderName: 'ghostscript',
    archiveType: '7z',
    executableName: 'gswin64c.exe',
    allowedHosts: [
      'github.com',
      'release-assets.githubusercontent.com',
      'objects.githubusercontent.com'
    ]
  }
}
