import { open, realpath, stat } from 'node:fs/promises'
import { basename, dirname, isAbsolute, resolve } from 'node:path'

export const MAX_MODEL_FILE_BYTES = 512 * 1024 * 1024
export const MAX_MODEL_ASSET_BYTES = 100 * 1024 * 1024
const MODEL_READ_CHUNK_BYTES = 1024 * 1024

export function validateModelAssetName(value: unknown): string {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length > 255 ||
    value.includes('\0') ||
    value.includes('/') ||
    value.includes('\\') ||
    value.includes(':') ||
    value.includes('?') ||
    value.includes('#') ||
    /["<>|*]/.test(value) ||
    value === '.' ||
    value === '..' ||
    isAbsolute(value) ||
    basename(value) !== value
  ) {
    throw new TypeError('Model kaynak dosyasının adı geçersiz.')
  }
  return value
}

export async function readModelFile(
  path: string,
  onProgress: (percent: number) => void = () => undefined
): Promise<Uint8Array> {
  const fileInfo = await stat(path)
  if (!fileInfo.isFile()) throw new TypeError('Model yolu bir dosya değil.')
  if (fileInfo.size > MAX_MODEL_FILE_BYTES) {
    throw new RangeError('Model dosyası 512 MB okuma sınırını aşıyor.')
  }

  const handle = await open(path, 'r')
  try {
    const bytes = Buffer.allocUnsafe(fileInfo.size)
    let offset = 0
    while (offset < bytes.length) {
      const { bytesRead } = await handle.read(
        bytes,
        offset,
        Math.min(MODEL_READ_CHUNK_BYTES, bytes.length - offset),
        offset
      )
      if (bytesRead === 0) break
      offset += bytesRead
      onProgress(bytes.length === 0 ? 100 : Math.floor((offset / bytes.length) * 100))
    }
    if (offset !== bytes.length) throw new Error('Model dosyası okunurken beklenmedik EOF oluştu.')
    if (bytes.length === 0) onProgress(100)
    return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  } finally {
    await handle.close()
  }
}

export async function readModelAsset(
  selectedModelPath: string,
  rawAssetName: unknown
): Promise<Uint8Array> {
  const assetName = validateModelAssetName(rawAssetName)
  const modelDirectory = await realpath(dirname(selectedModelPath))
  const candidatePath = resolve(modelDirectory, assetName)
  if (dirname(candidatePath) !== modelDirectory) {
    throw new Error('Model kaynak dosyası seçilen model ile aynı klasörde olmalıdır.')
  }

  const assetPath = await realpath(candidatePath)
  if (dirname(assetPath) !== modelDirectory) {
    throw new Error('Model kaynak dosyası aynı klasörün dışına çıkamaz.')
  }
  const assetInfo = await stat(assetPath)
  if (!assetInfo.isFile()) throw new TypeError('Model kaynak yolu bir dosya değil.')
  if (assetInfo.size > MAX_MODEL_ASSET_BYTES) {
    throw new RangeError('Model kaynak dosyası 100 MB sınırını aşıyor.')
  }

  const handle = await open(assetPath, 'r')
  try {
    const bytes = Buffer.alloc(assetInfo.size)
    const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0)
    return new Uint8Array(bytes.subarray(0, bytesRead))
  } finally {
    await handle.close()
  }
}
