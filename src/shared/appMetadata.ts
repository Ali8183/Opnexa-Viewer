/**
 * Uygulama kimlik ve sürüm sabitleri.
 * Marka veya paket adı değiştirilmek istendiğinde yalnızca bu dosya ile
 * package.json / electron-builder.yml / installer.nsh güncellenir.
 */
export const APP_METADATA = {
  name: 'OpenAnyFile',
  packageName: 'openanyfile',
  appId: 'io.openanyfile.app',
  executableName: 'OpenAnyFile',
  version: '1.0.0',
  description: 'Offline universal file viewer and analyzer for every file format.'
} as const
