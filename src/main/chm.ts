import { existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { ChmFile, ChmTocEntry, ChmUnitInfo } from 'chmlib-ts'
import type { ChmDocument, ChmPageContent, ChmTocNode } from '../shared/types'

type ChmlibModule = typeof import('chmlib-ts')

let chmlibPromise: Promise<ChmlibModule> | null = null

/** LGPL-2.1 `chmlib-ts` modülünü harici/unpacked dosya yolundan lazy yükler (kullanıcı değiştirebilir). */
async function loadChmlib(): Promise<ChmlibModule> {
  if (!chmlibPromise) {
    chmlibPromise = (async () => {
      const resourcesPath = typeof process.resourcesPath === 'string' ? process.resourcesPath : null
      const candidates = [
        resourcesPath
          ? join(
              resourcesPath,
              'app.asar.unpacked',
              'node_modules',
              'chmlib-ts',
              'dist',
              'index.js'
            )
          : null,
        resolve(
          dirname(fileURLToPath(import.meta.url)),
          '../../node_modules/chmlib-ts/dist/index.js'
        ),
        resolve('node_modules/chmlib-ts/dist/index.js')
      ]
      const entryPath = candidates
        .filter((candidate): candidate is string => candidate !== null)
        .find((candidate) => existsSync(candidate))
      if (!entryPath) {
        throw new Error('chmlib-ts modülü bulunamadı.')
      }
      return (await import(/* @vite-ignore */ pathToFileURL(entryPath).href)) as ChmlibModule
    })().catch((error) => {
      chmlibPromise = null
      throw error
    })
  }
  return chmlibPromise
}

const MAX_CHM_FILE_BYTES = 256 * 1024 * 1024
const MAX_CHM_ENTRIES = 10_000
const MAX_CHM_TOTAL_UNCOMPRESSED = 100 * 1024 * 1024
const MAX_CHM_PAGE_BYTES = 10 * 1024 * 1024
const HTML_EXTENSION_RE = /\.(?:html?|xhtml)$/i

/** CHM dahili yolunu normalize eder ve path traversal / boş karakterleri reddeder. */
export function normalizeChmPath(rawPath: string): string {
  if (!rawPath || rawPath.length > 1024 || rawPath.includes('\0')) {
    throw new TypeError('CHM girdi yolu geçersiz.')
  }
  const cleanQuery = rawPath.split('#')[0].split('?')[0].trim().replaceAll('\\', '/')
  const parts = cleanQuery.split('/').filter((segment) => segment.length > 0 && segment !== '.')
  if (parts.some((segment) => segment === '..')) {
    throw new Error('CHM yolu güvenli olmayan üst dizin başvurusu (..) içeriyor.')
  }
  return `/${parts.join('/')}`
}

function isMetadataChmPath(path: string): boolean {
  const normalized = path.toLowerCase()
  return (
    normalized.startsWith('/#') ||
    normalized.startsWith('/$') ||
    normalized.startsWith('/::') ||
    normalized === '/'
  )
}

function decodeChmText(bytes: Uint8Array): string {
  const utf8Text = new TextDecoder('utf-8', { fatal: false }).decode(bytes)
  const charsetMatch = utf8Text.match(/charset\s*=\s*["']?\s*([a-z0-9_-]+)/i)
  const declared = charsetMatch?.[1]?.toLowerCase()
  if (declared && declared !== 'utf-8' && declared !== 'utf8') {
    try {
      return new TextDecoder(declared, { fatal: false }).decode(bytes)
    } catch {
      return utf8Text
    }
  }
  return utf8Text
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

function convertTocEntries(entries: ChmTocEntry[], depth = 0): ChmTocNode[] {
  if (depth > 20) return []
  const result: ChmTocNode[] = []
  for (const entry of entries) {
    let safePath: string | null = null
    if (entry.local) {
      try {
        safePath = normalizeChmPath(entry.local)
      } catch {
        safePath = null
      }
    }
    result.push({
      title: entry.name || safePath || '(Başlıksız)',
      path: safePath,
      children: convertTocEntries(entry.children, depth + 1)
    })
  }
  return result
}

function findFirstTocPath(nodes: ChmTocNode[]): string | null {
  for (const node of nodes) {
    if (node.path && HTML_EXTENSION_RE.test(node.path)) return node.path
    const child = findFirstTocPath(node.children)
    if (child) return child
  }
  return null
}

async function resolveChmEntry(chm: ChmFile, rawTargetPath: string): Promise<ChmUnitInfo | null> {
  const normalized = normalizeChmPath(rawTargetPath)
  const direct = await chm.resolve(normalized)
  if (direct) return direct

  const targetLower = normalized.toLowerCase()
  for await (const unit of chm.enumerate()) {
    try {
      if (normalizeChmPath(unit.path).toLowerCase() === targetLower) {
        return unit
      }
    } catch {
      // Geçersiz girdi yolu atlanır
    }
  }
  return null
}

export async function openChmFile(filePath: string): Promise<ChmDocument> {
  const info = await stat(filePath)
  if (info.size > MAX_CHM_FILE_BYTES) {
    throw new RangeError('CHM dosyası 256 MB sınırını aşıyor.')
  }

  let chm: ChmFile | null = null
  try {
    const {
      ChmFile: ChmFileClass,
      chmReaderFromFile,
      parseSystemInfo,
      parseToc
    } = await loadChmlib()
    chm = await ChmFileClass.open(chmReaderFromFile(filePath))
    const systemRaw = await chm.getSystemRaw()
    const systemInfo = systemRaw ? parseSystemInfo(systemRaw) : {}

    const pages: string[] = []
    let hhcPath: string | null = systemInfo.tocFile ? normalizeChmPath(systemInfo.tocFile) : null
    let entryCount = 0
    let cumulativeBytes = 0
    let truncated = false
    const warnings: string[] = []

    for await (const unit of chm.enumerate()) {
      entryCount += 1
      if (entryCount > MAX_CHM_ENTRIES) {
        truncated = true
        warnings.push(`Girdi sayısı sınırı (${MAX_CHM_ENTRIES}) aşıldığı için liste kırpıldı.`)
        break
      }
      if (unit.path.endsWith('/')) continue
      let normalizedPath: string
      try {
        normalizedPath = normalizeChmPath(unit.path)
      } catch {
        warnings.push(`Güvenli olmayan CHM girdi yolu atlandı: ${unit.path}`)
        continue
      }
      if (isMetadataChmPath(normalizedPath)) continue

      const size = Number(unit.length)
      if (!Number.isFinite(size) || size < 0 || size > MAX_CHM_TOTAL_UNCOMPRESSED) {
        throw new RangeError('CHM girdisi izin verilen açılmış boyut sınırını aşıyor.')
      }
      cumulativeBytes += size
      if (cumulativeBytes > MAX_CHM_TOTAL_UNCOMPRESSED) {
        throw new RangeError(
          'CHM arşivi toplam 100 MB açılmış boyut sınırını aşıyor (zip bomb koruması).'
        )
      }

      if (!hhcPath && normalizedPath.toLowerCase().endsWith('.hhc')) {
        hhcPath = normalizedPath
      }
      if (HTML_EXTENSION_RE.test(normalizedPath)) {
        pages.push(normalizedPath)
      }
    }

    pages.sort((a, b) => a.localeCompare(b))

    let toc: ChmTocNode[] = []
    if (hhcPath) {
      try {
        const tocUnit = await resolveChmEntry(chm, hhcPath)
        if (tocUnit && Number(tocUnit.length) <= MAX_CHM_PAGE_BYTES) {
          const tocBytes = await chm.retrieve(tocUnit)
          const parsedToc = parseToc(decodeChmText(tocBytes))
          toc = convertTocEntries(parsedToc.entries)
        }
      } catch {
        warnings.push('CHM içindekiler (.hhc) ağacı okunamadı; sayfa listesi kullanılıyor.')
      }
    }

    if (toc.length === 0 && pages.length > 0) {
      toc = pages.map((pagePath) => ({
        title: pagePath.slice(1),
        path: pagePath,
        children: []
      }))
    }

    let defaultPage: string | null = null
    if (systemInfo.defaultTopic) {
      try {
        const candidate = normalizeChmPath(systemInfo.defaultTopic)
        if (pages.includes(candidate) || (await resolveChmEntry(chm, candidate))) {
          defaultPage = candidate
        }
      } catch {
        defaultPage = null
      }
    }
    if (!defaultPage) {
      defaultPage = findFirstTocPath(toc) ?? pages[0] ?? null
    }

    if (pages.length === 0 && toc.length === 0) {
      throw new Error('CHM arşivinde görüntülenecek HTML sayfası bulunamadı.')
    }

    return {
      kind: 'chm',
      title: systemInfo.title || 'CHM Yardım Belgesi',
      defaultPage,
      toc,
      pages,
      truncated,
      warnings
    }
  } catch (error) {
    if (error instanceof RangeError) throw error
    throw new Error(
      `CHM dosyası açılamadı: ${error instanceof Error ? error.message : 'bilinmeyen hata'}`,
      { cause: error }
    )
  } finally {
    chm?.close()
  }
}

export async function readChmPage(
  filePath: string,
  rawEntryPath: unknown
): Promise<ChmPageContent> {
  if (typeof rawEntryPath !== 'string' || rawEntryPath.trim().length === 0) {
    throw new TypeError('CHM sayfa yolu geçersiz.')
  }
  const normalizedPath = normalizeChmPath(rawEntryPath)

  let chm: ChmFile | null = null
  try {
    const { ChmFile: ChmFileClass, chmReaderFromFile } = await loadChmlib()
    chm = await ChmFileClass.open(chmReaderFromFile(filePath))
    const unit = await resolveChmEntry(chm, normalizedPath)
    if (!unit) {
      throw new Error(`CHM sayfası bulunamadı: ${normalizedPath}`)
    }
    if (Number(unit.length) > MAX_CHM_PAGE_BYTES) {
      throw new RangeError('CHM sayfası 10 MB okuma sınırını aşıyor.')
    }
    const rawBytes = await chm.retrieve(unit)
    const html = decodeChmText(rawBytes)
    return {
      path: normalizedPath,
      html,
      plainText: stripHtmlToText(html)
    }
  } catch (error) {
    if (error instanceof RangeError || error instanceof TypeError) throw error
    throw new Error(
      `CHM sayfası okunamadı: ${error instanceof Error ? error.message : 'bilinmeyen hata'}`,
      { cause: error }
    )
  } finally {
    chm?.close()
  }
}
