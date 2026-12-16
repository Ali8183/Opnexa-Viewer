import { Buffer } from 'node:buffer'
import { randomUUID } from 'node:crypto'
import { copyFile, open, rename, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import * as XLSX from 'xlsx'
import type { HexBytePatch, SaveFileResult, SpreadsheetSheet } from '../../shared/types'

export const MAX_EDIT_BYTES = 64 * 1024 * 1024
const MAX_PATCH_COUNT = 100_000

function assertValidTargetPath(filePath: string): string {
  if (typeof filePath !== 'string' || filePath.length === 0 || filePath.includes('\0')) {
    throw new TypeError('Geçersiz hedef dosya yolu.')
  }
  const resolved = resolve(filePath)
  if (!isAbsolute(resolved)) {
    throw new TypeError('Yalnızca mutlak dosya yollarına yazılabilir.')
  }
  return resolved
}

function makeTempSiblingPath(targetPath: string): string {
  return join(dirname(targetPath), `.opnexa-edit-${randomUUID()}.tmp`)
}

async function atomicWriteBytes(filePath: string, bytes: Uint8Array): Promise<SaveFileResult> {
  const resolved = assertValidTargetPath(filePath)
  if (bytes.byteLength > MAX_EDIT_BYTES) {
    throw new RangeError('Düzenlenen dosya boyutu 64 MiB yazma sınırını aşıyor.')
  }

  const tempPath = makeTempSiblingPath(resolved)
  let renamed = false
  try {
    await writeFile(tempPath, bytes)
    await rename(tempPath, resolved)
    renamed = true
    const outStat = await stat(resolved)
    return {
      filePath: resolved,
      bytesWritten: outStat.size,
      modifiedAt: Math.round(outStat.mtimeMs)
    }
  } finally {
    if (!renamed) {
      await rm(tempPath, { force: true }).catch(() => undefined)
    }
  }
}

/** Metin dosyasını UTF-8 olarak atomik biçimde kaydeder. */
export async function atomicWriteTextFile(filePath: string, text: string): Promise<SaveFileResult> {
  if (typeof text !== 'string') {
    throw new TypeError('Kaydedilecek metin içeriği geçersiz.')
  }
  const bytes = Buffer.from(text, 'utf8')
  return atomicWriteBytes(filePath, bytes)
}

/** İkili (görsel/ham) içeriği atomik biçimde kaydeder. */
export async function atomicWriteBinaryFile(
  filePath: string,
  bytes: Uint8Array
): Promise<SaveFileResult> {
  if (!(bytes instanceof Uint8Array)) {
    throw new TypeError('Kaydedilecek ikili içerik geçersiz.')
  }
  return atomicWriteBytes(filePath, bytes)
}

/** Hesap tablosu (XLSX, ODS, CSV, TSV) verisini atomik biçimde diske yazar. */
export async function saveWorkbookFile(
  filePath: string,
  sheets: SpreadsheetSheet[],
  format: 'xlsx' | 'ods' | 'csv' | 'tsv'
): Promise<SaveFileResult> {
  if (!Array.isArray(sheets) || sheets.length === 0) {
    throw new TypeError('Kaydedilecek en az bir tablo sayfası olmalıdır.')
  }

  if (format === 'csv' || format === 'tsv') {
    const first = sheets[0]
    const ws = XLSX.utils.aoa_to_sheet(first.rows)
    const text = XLSX.utils.sheet_to_csv(ws, { FS: format === 'tsv' ? '\t' : ',' })
    return atomicWriteBytes(filePath, Buffer.from(text, 'utf8'))
  }

  const wb = XLSX.utils.book_new()
  for (const [index, sheet] of sheets.entries()) {
    const safeName = (sheet.name || `Sayfa${index + 1}`).slice(0, 31)
    const ws = XLSX.utils.aoa_to_sheet(sheet.rows)
    XLSX.utils.book_append_sheet(wb, ws, safeName)
  }
  const buffer = Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: format }))
  return atomicWriteBytes(filePath, buffer)
}

/**
 * Büyük veya keyfi ikili dosyalarda yalnızca seçilen byte konumlarını atomik olarak yamalar.
 * Kaynak dosya geçici kopyaya aktarılır, ofsetler doğrulanıp yazılır ve atomik adlandırma yapılır.
 */
export async function patchBinaryBytes(
  sourcePath: string,
  outputPath: string,
  patches: HexBytePatch[]
): Promise<SaveFileResult> {
  const resolvedSource = assertValidTargetPath(sourcePath)
  const resolvedOutput = assertValidTargetPath(outputPath)
  if (!Array.isArray(patches) || patches.length === 0) {
    throw new TypeError('En az bir byte yaması gereklidir.')
  }
  if (patches.length > MAX_PATCH_COUNT) {
    throw new RangeError(`Tek seferde en fazla ${MAX_PATCH_COUNT} byte yaması uygulanabilir.`)
  }

  const sourceStat = await stat(resolvedSource)
  if (!sourceStat.isFile()) {
    throw new TypeError('Kaynak yol geçerli bir dosya değil.')
  }

  for (const patch of patches) {
    if (
      typeof patch !== 'object' ||
      patch === null ||
      !Number.isSafeInteger(patch.offset) ||
      patch.offset < 0 ||
      patch.offset >= sourceStat.size
    ) {
      throw new RangeError(`Geçersiz dosya ofseti: ${String(patch?.offset)}`)
    }
    if (!Number.isSafeInteger(patch.value) || patch.value < 0 || patch.value > 255) {
      throw new RangeError(`Geçersiz byte değeri (0-255): ${String(patch?.value)}`)
    }
  }

  const tempPath = makeTempSiblingPath(resolvedOutput)
  let renamed = false
  try {
    await copyFile(resolvedSource, tempPath)
    const handle = await open(tempPath, 'r+')
    try {
      const byteBuf = Buffer.allocUnsafe(1)
      for (const patch of patches) {
        byteBuf[0] = patch.value
        await handle.write(byteBuf, 0, 1, patch.offset)
      }
    } finally {
      await handle.close()
    }
    await rename(tempPath, resolvedOutput)
    renamed = true
    const outStat = await stat(resolvedOutput)
    return {
      filePath: resolvedOutput,
      bytesWritten: outStat.size,
      modifiedAt: Math.round(outStat.mtimeMs)
    }
  } finally {
    if (!renamed) {
      await rm(tempPath, { force: true }).catch(() => undefined)
    }
  }
}
