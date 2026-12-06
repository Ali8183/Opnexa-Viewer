import { useCallback, useEffect, useState } from 'react'
import type { AppLanguage, FolderEntry, FolderInfo, FolderListing } from '../../../shared/types'
import { translations, type TranslationKey } from '../i18n'
import { getFileCategoryIcon } from '../tabs'

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function FolderExplorer({
  folder,
  language,
  onOpenFile,
  onCloseFolder
}: {
  folder: FolderInfo
  language: AppLanguage
  onOpenFile: (rootPath: string, filePath: string) => void
  onCloseFolder: () => void
}): React.JSX.Element {
  const [filter, setFilter] = useState('')
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set([folder.path]))
  const [listings, setListings] = useState<Record<string, FolderListing>>({})
  const [loadingDirs, setLoadingDirs] = useState<Set<string>>(() => new Set([folder.path]))
  const t = (key: TranslationKey): string => translations[language][key]

  const loadDir = useCallback(
    async (dirPath: string): Promise<void> => {
      try {
        const result = await window.api.readFolderDir(folder.path, dirPath)
        setListings((prev) => ({ ...prev, [dirPath]: result }))
      } catch (cause) {
        const message =
          cause instanceof Error ? cause.message : translations[language]['folder.typeLoop']
        setListings((prev) => ({
          ...prev,
          [dirPath]: { directory: dirPath, entries: [], truncated: false, error: message }
        }))
      } finally {
        setLoadingDirs((prev) => {
          const next = new Set(prev)
          next.delete(dirPath)
          return next
        })
      }
    },
    [folder.path, language]
  )

  useEffect(() => {
    let active = true
    void window.api
      .readFolderDir(folder.path, folder.path)
      .then((result) => {
        if (active) setListings((prev) => ({ ...prev, [folder.path]: result }))
      })
      .catch((cause) => {
        if (!active) return
        const message =
          cause instanceof Error ? cause.message : translations[language]['folder.typeLoop']
        setListings((prev) => ({
          ...prev,
          [folder.path]: { directory: folder.path, entries: [], truncated: false, error: message }
        }))
      })
      .finally(() => {
        if (active) {
          setLoadingDirs((prev) => {
            const next = new Set(prev)
            next.delete(folder.path)
            return next
          })
        }
      })
    return () => {
      active = false
    }
  }, [folder.path, language])

  const toggleDirectory = (entry: FolderEntry): void => {
    if (entry.isSymlinkLoop) return
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(entry.path)) {
        next.delete(entry.path)
      } else {
        next.add(entry.path)
        if (!listings[entry.path]) {
          setLoadingDirs((dirs) => new Set(dirs).add(entry.path))
          void loadDir(entry.path)
        }
      }
      return next
    })
  }

  const normalizedFilter = filter.trim().toLocaleLowerCase()

  const renderDirectory = (dirPath: string, depth: number): React.JSX.Element | null => {
    const listing = listings[dirPath]
    const isLoading = loadingDirs.has(dirPath)
    if (!listing && !isLoading) return null

    const visibleEntries =
      listing?.entries.filter((entry) =>
        normalizedFilter ? entry.name.toLocaleLowerCase().includes(normalizedFilter) : true
      ) ?? []

    return (
      <div className="folder-level">
        {listing?.error && (
          <p className="folder-error" role="alert" style={{ paddingLeft: `${depth * 14 + 8}px` }}>
            {listing.error}
          </p>
        )}
        {listing?.truncated && (
          <p className="folder-truncated" role="status">
            {t('folder.truncated')}
          </p>
        )}
        {visibleEntries.length === 0 && !isLoading && depth === 0 && (
          <p className="folder-empty">{t('folder.empty')}</p>
        )}
        {visibleEntries.map((entry) => {
          const isOpen = expanded.has(entry.path)
          const icon = entry.isDirectory
            ? entry.isSymlinkLoop
              ? '🔁'
              : isOpen
                ? '📂'
                : '📁'
            : getFileCategoryIcon({
                path: entry.path,
                name: entry.name,
                extension: entry.extension,
                size: entry.size
              })
          return (
            <div key={entry.path}>
              <button
                type="button"
                className={`folder-row${entry.isSymlinkLoop ? ' is-loop' : ''}`}
                style={{ paddingLeft: `${depth * 14 + 8}px` }}
                aria-expanded={entry.isDirectory ? isOpen : undefined}
                disabled={entry.isSymlinkLoop}
                onClick={() =>
                  entry.isDirectory ? toggleDirectory(entry) : onOpenFile(folder.path, entry.path)
                }
              >
                <span className="folder-col-name">
                  <span aria-hidden="true">{icon}</span>{' '}
                  <span className="folder-entry-label">{entry.name}</span>
                </span>
                <span className="folder-col-type">
                  {entry.isSymlinkLoop
                    ? t('folder.typeLoop')
                    : entry.isDirectory
                      ? t('folder.typeDir')
                      : entry.extension || '-'}
                </span>
                <span className="folder-col-size">
                  {entry.isDirectory ? '—' : formatSize(entry.size)}
                </span>
              </button>
              {entry.isDirectory && isOpen && renderDirectory(entry.path, depth + 1)}
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <aside className="folder-explorer" aria-label={t('folder.title')}>
      <header className="folder-header">
        <strong title={folder.path}>{folder.name}</strong>
        <button type="button" onClick={onCloseFolder} aria-label={t('folder.close')}>
          ×
        </button>
      </header>
      <div className="folder-filter">
        <input
          type="search"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder={t('folder.filterPlaceholder')}
          aria-label={t('folder.filterPlaceholder')}
        />
      </div>
      <div className="folder-columns" aria-hidden="true">
        <span>{t('folder.colName')}</span>
        <span>{t('folder.colType')}</span>
        <span>{t('folder.colSize')}</span>
      </div>
      <div className="folder-tree" role="tree" aria-label={folder.name}>
        {renderDirectory(folder.path, 0)}
      </div>
    </aside>
  )
}
