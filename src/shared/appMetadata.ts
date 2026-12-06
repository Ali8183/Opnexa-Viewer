/**
 * Uygulama kimlik, sürüm ve depo sabitleri.
 * Marka, paket adı veya güncelleme deposu değiştirilmek istendiğinde yalnızca
 * bu dosya ile package.json / electron-builder.yml / installer.nsh güncellenir.
 */
export const APP_METADATA = {
  name: 'Opnexa Viewer',
  packageName: 'opnexa-viewer',
  appId: 'io.github.ali8183.opnexaviewer',
  executableName: 'OpnexaViewer',
  version: '1.0.0',
  description: 'Offline universal file viewer and analyzer for every file format.',
  githubOwner: 'Ali8183',
  githubRepo: 'Opnexa-Viewer'
} as const
