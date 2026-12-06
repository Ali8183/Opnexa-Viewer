import { readFile, stat } from 'node:fs/promises'
import { extname } from 'node:path'
import type { ComponentManager } from '../components/manager'
import type { ConversionCache } from '../convert/cache'
import type { OfficePreview } from '../../shared/types'
import { convertOfficeFile } from './conversion'
import { parseOfficeDocument } from './parser'

const OFFICE_EXTENSIONS = new Set([
  'doc',
  'dot',
  'docx',
  'docm',
  'dotx',
  'rtf',
  'odt',
  'ods',
  'odp',
  'odg',
  'ppt',
  'pps',
  'pptx',
  'pptm',
  'xls',
  'xlt',
  'xlsx',
  'xlsm',
  'xlsb',
  'vsd',
  'pub',
  'wpd',
  'wps',
  'pages',
  'key',
  'numbers',
  'csv',
  'tsv'
])
const MAX_PDF_BYTES = 100 * 1024 * 1024

export interface OfficeOpenOptions {
  components: ComponentManager
  cache: ConversionCache
  signal?: AbortSignal
  onProgress?: (percent: number) => void
}

export async function openOfficeFile(
  filePath: string,
  options: OfficeOpenOptions
): Promise<OfficePreview> {
  const extension = extname(filePath).slice(1).toLowerCase()
  if (!OFFICE_EXTENSIONS.has(extension)) {
    throw new TypeError('Bu Office dosya uzantısı desteklenmiyor.')
  }

  const sofficePath = await options.components.getSofficePath()
  if (sofficePath) {
    const converted = await convertOfficeFile(filePath, {
      cache: options.cache,
      binaryPath: sofficePath,
      signal: options.signal,
      onProgress: options.onProgress
    })
    const outputInfo = await stat(converted.path)
    if (outputInfo.size > MAX_PDF_BYTES) {
      throw new RangeError('Dönüştürülen Office PDF dosyası 100 MB sınırını aşıyor.')
    }
    return { kind: 'pdf', content: new Uint8Array(await readFile(converted.path)) }
  }

  const lightweightPreview = await parseOfficeDocument(filePath)
  if (lightweightPreview) return lightweightPreview

  const component = await options.components.getStatus('libreoffice')
  return {
    kind: 'requires-component',
    component: {
      id: component.id,
      name: component.name,
      sizeBytes: component.sizeBytes,
      configured: component.configured
    }
  }
}
