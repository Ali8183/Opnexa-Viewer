import { lstat, readdir, realpath } from 'node:fs/promises'
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import type { FolderEntry, FolderListing } from '../shared/types'

export const DEFAULT_MAX_FOLDER_ENTRIES = 5000

function isWithinRoot(canonicalRoot: string, canonicalTarget: string): boolean {
  const rel = relative(canonicalRoot, canonicalTarget)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

/** Verilen dosya veya klasör yolunun yetkili kök klasör içinde olduğunu doğrular. */
export async function resolvePathInsideRoot(rootPath: string, targetPath: string): Promise<string> {
  if (!rootPath || !targetPath || !isAbsolute(rootPath) || !isAbsolute(targetPath)) {
    throw new TypeError('Klasör veya dosya yolu geçersiz.')
  }
  const canonicalRoot = await realpath(rootPath)
  const canonicalTarget = await realpath(targetPath)
  if (!isWithinRoot(canonicalRoot, canonicalTarget)) {
    throw new Error('Erişim reddedildi: yol seçilen kök klasörün dışında.')
  }
  return canonicalTarget
}

/** Atalardan gelen kanonik yolları kontrol ederek sembolik bağ döngülerini saptar. */
async function collectAncestorRealpaths(
  canonicalRoot: string,
  targetDir: string
): Promise<Set<string>> {
  const ancestors = new Set<string>([canonicalRoot])
  const rel = relative(canonicalRoot, resolve(targetDir))
  if (!rel || rel === '.') return ancestors

  let cursor = canonicalRoot
  for (const segment of rel.split(sep)) {
    if (!segment || segment === '.') continue
    cursor = join(cursor, segment)
    try {
      ancestors.add(await realpath(cursor))
    } catch {
      // Yoksa yoksayılır
    }
  }
  return ancestors
}

/**
 * Klasörün yalnızca tek seviyesini tembel (lazy) şekilde listeler.
 * Sembolik bağ döngülerini ve izin hatalarını çökmeden raporlar.
 */
export async function readFolderChildren(
  rootPath: string,
  dirPath: string,
  maxEntries = DEFAULT_MAX_FOLDER_ENTRIES
): Promise<FolderListing> {
  if (!isAbsolute(rootPath) || !isAbsolute(dirPath)) {
    throw new TypeError('Klasör yolu geçersiz.')
  }
  const canonicalRoot = await realpath(rootPath)
  const canonicalDir = await realpath(dirPath)
  if (!isWithinRoot(canonicalRoot, canonicalDir)) {
    throw new Error('Seçilen alt klasör kök dizinin dışında.')
  }

  let dirEntries
  try {
    dirEntries = await readdir(canonicalDir, { withFileTypes: true })
  } catch (error) {
    const message =
      error instanceof Error &&
      'code' in error &&
      (error.code === 'EACCES' || error.code === 'EPERM')
        ? 'Bu klasöre erişim izni yok.'
        : error instanceof Error
          ? error.message
          : 'Klasör okunamadı.'
    return { directory: canonicalDir, entries: [], truncated: false, error: message }
  }

  const ancestorRealpaths = await collectAncestorRealpaths(canonicalRoot, dirPath)
  const sorted = [...dirEntries].sort((a, b) => {
    const aDir = a.isDirectory() ? 0 : 1
    const bDir = b.isDirectory() ? 0 : 1
    if (aDir !== bDir) return aDir - bDir
    return a.name.localeCompare(b.name, 'tr', { sensitivity: 'base' })
  })

  const limit = Math.max(1, maxEntries)
  const truncated = sorted.length > limit
  const slice = sorted.slice(0, limit)
  const entries: FolderEntry[] = []

  for (const item of slice) {
    const fullPath = join(canonicalDir, item.name)
    let isDirectory = item.isDirectory()
    let isSymlink = item.isSymbolicLink()
    let isSymlinkLoop = false
    let size: number

    try {
      const linkStat = await lstat(fullPath)
      isSymlink = linkStat.isSymbolicLink()
      if (isSymlink) {
        const resolved = await realpath(fullPath)
        const targetStat = await lstat(resolved)
        isDirectory = targetStat.isDirectory()
        size = targetStat.isFile() ? targetStat.size : 0
        if (isDirectory && (ancestorRealpaths.has(resolved) || resolved === canonicalDir)) {
          isSymlinkLoop = true
        }
      } else {
        size = linkStat.isFile() ? linkStat.size : 0
      }
    } catch {
      // Kırık sembolik bağ veya okunamayan girdi
      size = 0
    }

    entries.push({
      name: item.name,
      path: fullPath,
      isDirectory,
      isSymlink,
      isSymlinkLoop,
      size,
      extension: isDirectory ? '' : extname(item.name).slice(1).toLowerCase()
    })
  }

  return { directory: canonicalDir, entries, truncated }
}
