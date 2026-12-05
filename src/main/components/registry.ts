export type ComponentId = 'libreoffice'

export interface ComponentDefinition {
  id: ComponentId
  name: string
  version: string
  url: string
  sha256: string
  sizeBytes: number
  installationFolderName: string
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
