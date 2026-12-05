import type { MetadataGroup, MetadataItem } from '../shared/types'
import { runExecutable } from './tools/run'

type JsonRecord = Record<string, unknown>

export function parseExifToolOutput(output: string): MetadataGroup[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(output)
  } catch (error) {
    throw new TypeError('ExifTool geçerli JSON çıktısı döndürmedi.', { cause: error })
  }
  if (!Array.isArray(parsed) || !parsed[0] || typeof parsed[0] !== 'object') {
    throw new TypeError('ExifTool metadata çıktısı geçersiz.')
  }

  const groupedItems = new Map<string, MetadataItem[]>()
  for (const [tag, value] of Object.entries(parsed[0] as JsonRecord)) {
    if (tag === 'SourceFile' || tag === 'Error' || tag === 'Warning') continue
    const separator = tag.indexOf(':')
    const sourceGroup = separator < 0 ? 'File' : tag.slice(0, separator)
    const key = separator < 0 ? tag : tag.slice(separator + 1)
    const group = metadataGroupName(sourceGroup, key)
    const items = groupedItems.get(group) ?? []
    items.push({ key, value: formatMetadataValue(value) })
    groupedItems.set(group, items)
  }

  return [...groupedItems.entries()].map(([name, items]) => ({ name, items }))
}

export async function readFileMetadata(
  filePath: string,
  exifToolPath: string,
  signal?: AbortSignal
): Promise<MetadataGroup[]> {
  const { stdout } = await runExecutable(exifToolPath, ['-json', '-G1', '-a', '-s', filePath], {
    timeoutMs: 60_000,
    maxOutputBytes: 16 * 1024 * 1024,
    signal
  })
  return parseExifToolOutput(stdout)
}

function metadataGroupName(sourceGroup: string, key: string): string {
  const group = sourceGroup.toLowerCase()
  if (group === 'file') return 'Dosya'
  if (group === 'gps') return 'GPS'
  if (group.includes('audio')) return 'Ses'
  if (group.includes('video') || group.includes('quicktime')) return 'Video'
  if (group.includes('exif') || group.startsWith('ifd')) return 'EXIF'
  if (/^(make|model|orientation|artist|copyright|datetime)/i.test(key)) return 'EXIF'
  return sourceGroup
}

function formatMetadataValue(value: unknown): string {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (Array.isArray(value)) return value.map(formatMetadataValue).join(', ')
  if (value === null || value === undefined) return ''
  return JSON.stringify(value)
}
