import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { basename, extname, join } from 'node:path'
import type { AppSettings, RecentEntry } from '../shared/types'

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  language: 'tr',
  defaultStringsMinLength: 5,
  textFontSize: 14
}

const MAX_RECENT_ITEMS = 20

function clampInteger(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  const rounded = Math.round(value)
  return Math.min(max, Math.max(min, rounded))
}

/** Ham ayar nesnesini doğrulayıp geçerli aralıklara sınırlar. */
export function sanitizeSettings(raw: unknown): AppSettings {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ...DEFAULT_SETTINGS }
  }
  const obj = raw as Record<string, unknown>
  const theme =
    obj.theme === 'dark' || obj.theme === 'light' || obj.theme === 'system'
      ? obj.theme
      : DEFAULT_SETTINGS.theme
  const language =
    obj.language === 'tr' || obj.language === 'en' ? obj.language : DEFAULT_SETTINGS.language
  return {
    theme,
    language,
    defaultStringsMinLength: clampInteger(
      obj.defaultStringsMinLength,
      DEFAULT_SETTINGS.defaultStringsMinLength,
      2,
      64
    ),
    textFontSize: clampInteger(obj.textFontSize, DEFAULT_SETTINGS.textFontSize, 10, 32)
  }
}

function sanitizeRecentEntries(raw: unknown): RecentEntry[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const result: RecentEntry[] = []
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) continue
    const entry = item as Record<string, unknown>
    if (
      typeof entry.path !== 'string' ||
      entry.path.length === 0 ||
      (entry.kind !== 'file' && entry.kind !== 'folder')
    ) {
      continue
    }
    if (seen.has(entry.path)) continue
    seen.add(entry.path)
    result.push({
      path: entry.path,
      name:
        typeof entry.name === 'string' && entry.name.length > 0 ? entry.name : basename(entry.path),
      kind: entry.kind,
      extension:
        typeof entry.extension === 'string'
          ? entry.extension
          : entry.kind === 'folder'
            ? ''
            : extname(entry.path).slice(1).toLowerCase(),
      openedAt:
        typeof entry.openedAt === 'string' && entry.openedAt.length > 0
          ? entry.openedAt
          : new Date(0).toISOString()
    })
    if (result.length >= MAX_RECENT_ITEMS) break
  }
  return result
}

async function writeJsonAtomically(targetPath: string, data: unknown): Promise<void> {
  const dir = join(targetPath, '..')
  await mkdir(dir, { recursive: true })
  const tempPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`
  await writeFile(tempPath, JSON.stringify(data, null, 2), 'utf8')
  await rename(tempPath, targetPath)
}

/** Uygulama ayarlarını ve son açılan dosya/klasör geçmişini JSON olarak saklar. */
export class AppStore {
  private readonly settingsPath: string
  private readonly recentsPath: string

  constructor(readonly storageDirectory: string) {
    this.settingsPath = join(storageDirectory, 'settings.json')
    this.recentsPath = join(storageDirectory, 'recents.json')
  }

  async getSettings(): Promise<AppSettings> {
    try {
      const text = await readFile(this.settingsPath, 'utf8')
      return sanitizeSettings(JSON.parse(text))
    } catch {
      return { ...DEFAULT_SETTINGS }
    }
  }

  async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.getSettings()
    const next = sanitizeSettings({ ...current, ...patch })
    await writeJsonAtomically(this.settingsPath, next)
    return next
  }

  async getRecents(): Promise<RecentEntry[]> {
    try {
      const text = await readFile(this.recentsPath, 'utf8')
      return sanitizeRecentEntries(JSON.parse(text))
    } catch {
      return []
    }
  }

  async addRecent(path: string, kind: 'file' | 'folder'): Promise<RecentEntry[]> {
    if (!path) return this.getRecents()
    const current = await this.getRecents()
    const item: RecentEntry = {
      path,
      name: basename(path) || path,
      kind,
      extension: kind === 'folder' ? '' : extname(path).slice(1).toLowerCase(),
      openedAt: new Date().toISOString()
    }
    const next = [item, ...current.filter((entry) => entry.path !== path)].slice(
      0,
      MAX_RECENT_ITEMS
    )
    await writeJsonAtomically(this.recentsPath, next)
    return next
  }

  async removeRecent(path: string): Promise<RecentEntry[]> {
    const current = await this.getRecents()
    const next = current.filter((entry) => entry.path !== path)
    await writeJsonAtomically(this.recentsPath, next)
    return next
  }

  async clearRecents(): Promise<RecentEntry[]> {
    await writeJsonAtomically(this.recentsPath, [])
    return []
  }
}
