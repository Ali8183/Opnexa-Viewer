import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  AppSettings,
  FileInfo,
  FolderInfo,
  RecentEntry,
  TabViewState,
  Viewer,
  ViewerContent
} from '../../shared/types'
import { AboutModal } from './components/AboutModal'
import { ComponentManagerPanel } from './components/ComponentManagerPanel'
import { ConvertModal } from './components/ConvertModal'
import { FolderExplorer } from './components/FolderExplorer'
import { SettingsModal } from './components/SettingsModal'
import { ShortcutsModal } from './components/ShortcutsModal'
import { ViewerErrorBoundary } from './components/ViewerErrorBoundary'
import { WelcomeScreen } from './components/WelcomeScreen'
import { translations, type TranslationKey } from './i18n'
import {
  closeTab,
  cycleActiveTab,
  evictInactiveTabContents,
  getFileCategoryIcon,
  openOrFocusTab,
  reorderTab,
  setTabDirty,
  type TabItem,
  type TabsState
} from './tabs'
import { HexViewer } from './viewers/HexViewer'
import { getViewer } from './viewers/registry'
import { TextViewer } from './viewers/textViewerPlugin'

const defaultSettings: AppSettings = {
  theme: 'dark',
  language: 'tr',
  defaultStringsMinLength: 5,
  textFontSize: 14
}

function formatFileSize(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

async function fetchViewerContent(
  selectedFile: FileInfo,
  selectedViewer: Viewer | null,
  onProgress: (percent: number) => void
): Promise<ViewerContent> {
  if (selectedViewer?.loadContent) {
    return selectedViewer.loadContent(selectedFile, { onProgress })
  }
  if (selectedViewer?.id === 'media') return new Uint8Array()
  if (selectedViewer?.id === 'archive') return window.api.listArchive(selectedFile.path)
  if (selectedViewer?.id === 'ebook') return window.api.openEbook(selectedFile.path)
  if (selectedViewer?.id === 'text') {
    return window.api.readTextFile(selectedFile.path, selectedViewer.maxBytes(selectedFile))
  }
  return window.api.readFile(selectedFile.path, selectedViewer?.maxBytes(selectedFile) ?? 64 * 1024)
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable ||
    Boolean(target.closest('.monaco-editor'))
  )
}

function App(): React.JSX.Element {
  const [tabsState, setTabsState] = useState<TabsState>({ tabs: [], activeTabId: null })
  const [settings, setSettings] = useState<AppSettings>(defaultSettings)
  const [systemPrefersLight, setSystemPrefersLight] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: light)').matches
      : false
  )
  const [recents, setRecents] = useState<RecentEntry[]>([])
  const [activeFolder, setActiveFolder] = useState<FolderInfo | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [draggedTabId, setDraggedTabId] = useState<string | null>(null)
  const [componentsOpen, setComponentsOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [convertOpen, setConvertOpen] = useState(false)
  const [pendingCloseTabId, setPendingCloseTabId] = useState<string | null>(null)
  const [shellActionError, setShellActionError] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [globalError, setGlobalError] = useState<string | null>(null)

  const dragDepth = useRef(0)
  const viewerContentRef = useRef<HTMLDivElement>(null)
  const metadataSearchRef = useRef<HTMLInputElement>(null)
  const metadataRequestCounter = useRef<Record<string, number>>({})
  const loadingTabPaths = useRef<Set<string>>(new Set())
  const tabsStateRef = useRef(tabsState)
  tabsStateRef.current = tabsState

  const resolvedTheme: 'dark' | 'light' =
    settings.theme === 'system' ? (systemPrefersLight ? 'light' : 'dark') : settings.theme

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string>): string => {
      let message: string = translations[settings.language][key]
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          message = message.replace(`{${k}}`, v)
        }
      }
      return message
    },
    [settings.language]
  )

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme
  }, [resolvedTheme])

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const media = window.matchMedia('(prefers-color-scheme: light)')
    const listener = (event: MediaQueryListEvent): void => setSystemPrefersLight(event.matches)
    media.addEventListener('change', listener)
    return () => media.removeEventListener('change', listener)
  }, [])

  const refreshRecents = useCallback(async (): Promise<void> => {
    try {
      setRecents(await window.api.getRecents())
    } catch {
      // Yoksayılır
    }
  }, [])

  const updateTab = useCallback((tabId: string, updater: (tab: TabItem) => TabItem): void => {
    setTabsState((prev) => ({
      ...prev,
      tabs: prev.tabs.map((tab) => (tab.id === tabId ? updater(tab) : tab))
    }))
  }, [])

  const loadContentForTab = useCallback(
    async (selectedFile: FileInfo): Promise<void> => {
      const tabId = selectedFile.path
      if (loadingTabPaths.current.has(tabId)) return
      loadingTabPaths.current.add(tabId)
      const selectedViewer = getViewer(selectedFile)
      updateTab(tabId, (tab) => ({ ...tab, loading: true, loadingProgress: 0, error: null }))
      try {
        const fileContent = await fetchViewerContent(selectedFile, selectedViewer, (percent) => {
          updateTab(tabId, (tab) => ({ ...tab, loadingProgress: percent }))
        })
        updateTab(tabId, (tab) => ({
          ...tab,
          file: selectedFile,
          content: fileContent,
          forceHex: false,
          forceText: false,
          loading: false,
          loadingProgress: 100
        }))
        setTabsState((prev) => evictInactiveTabContents(prev))
      } catch (viewerError) {
        const message =
          viewerError instanceof Error ? viewerError.message : 'Dosya açılırken bir hata oluştu.'
        if (selectedViewer && selectedViewer.id !== 'hex') {
          try {
            const fallbackBytes = await window.api.readFile(selectedFile.path, 64 * 1024)
            updateTab(tabId, (tab) => ({
              ...tab,
              file: selectedFile,
              content: fallbackBytes,
              forceHex: true,
              forceText: false,
              loading: false,
              error: t('error.viewerFallback', { message })
            }))
          } catch (fallbackError) {
            updateTab(tabId, (tab) => ({
              ...tab,
              loading: false,
              error: fallbackError instanceof Error ? fallbackError.message : message
            }))
          }
        } else {
          updateTab(tabId, (tab) => ({ ...tab, loading: false, error: message }))
        }
      } finally {
        loadingTabPaths.current.delete(tabId)
      }
    },
    [t, updateTab]
  )

  const openFileInfos = useCallback(
    async (files: FileInfo[]): Promise<void> => {
      if (files.length === 0) return
      setGlobalError(null)
      setComponentsOpen(false)
      setSettingsOpen(false)
      setShortcutsOpen(false)
      setAboutOpen(false)
      setConvertOpen(false)
      setShellActionError(null)
      let currentNow = Date.now()
      setTabsState((prev) => {
        let next = prev
        for (const file of files) {
          next = openOrFocusTab(next, file, currentNow++)
        }
        return next
      })
      void refreshRecents()
    },
    [refreshRecents]
  )

  // İlk ayarları, son açılanları ve komut satırı / harici dosyaları yükle
  useEffect(() => {
    let mounted = true
    void Promise.all([
      window.api.getSettings().catch(() => defaultSettings),
      window.api.getRecents().catch(() => []),
      window.api.consumeInitialFiles().catch(() => [])
    ]).then(([loadedSettings, loadedRecents, initialFiles]) => {
      if (!mounted) return
      setSettings(loadedSettings)
      setRecents(loadedRecents)
      if (initialFiles.length > 0) void openFileInfos(initialFiles)
    })

    const unsubscribe = window.api.onOpenExternalFile((file) => {
      void openFileInfos([file])
    })
    return () => {
      mounted = false
      unsubscribe()
    }
  }, [openFileInfos])

  const activeTab = useMemo(
    () => tabsState.tabs.find((tab) => tab.id === tabsState.activeTabId) ?? null,
    [tabsState.activeTabId, tabsState.tabs]
  )

  // Bellek için boşaltılmış arka plan sekmesi yeniden etkinleştirildiğinde içeriği yeniden yükle
  useEffect(() => {
    if (!activeTab) return
    if (activeTab.content === null && !activeTab.loading && !activeTab.error) {
      void loadContentForTab(activeTab.file)
    }
  }, [activeTab, loadContentForTab])

  // Sekme değişince kaydırma konumunu geri yükle
  useEffect(() => {
    const element = viewerContentRef.current
    if (!element || !activeTab) return
    element.scrollTop = activeTab.viewState.scrollTop ?? 0
    element.scrollLeft = activeTab.viewState.scrollLeft ?? 0
  }, [activeTab?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const openFilesDialog = useCallback(async (): Promise<void> => {
    setGlobalError(null)
    try {
      const selected = await window.api.openFiles()
      if (selected.length > 0) {
        await openFileInfos(selected)
      }
    } catch (cause) {
      setGlobalError(cause instanceof Error ? cause.message : 'Dosya seçilemedi.')
    }
  }, [openFileInfos])

  const openFolderDialog = useCallback(async (): Promise<void> => {
    setGlobalError(null)
    try {
      const folder = await window.api.openFolder()
      if (folder) {
        setActiveFolder(folder)
        void refreshRecents()
      }
    } catch (cause) {
      setGlobalError(cause instanceof Error ? cause.message : 'Klasör açılamadı.')
    }
  }, [refreshRecents])

  const openRecentEntry = useCallback(
    async (entry: RecentEntry): Promise<void> => {
      setGlobalError(null)
      try {
        const result = await window.api.openRecent(entry.path, entry.kind)
        if (entry.kind === 'folder') {
          setActiveFolder(result as FolderInfo)
          void refreshRecents()
        } else {
          await openFileInfos([result as FileInfo])
        }
      } catch (cause) {
        setGlobalError(cause instanceof Error ? cause.message : 'Öğe açılamadı.')
      }
    },
    [openFileInfos, refreshRecents]
  )

  const handleActiveTabDirtyChange = useCallback((dirty: boolean): void => {
    const activeId = tabsStateRef.current.activeTabId
    if (!activeId) return
    setTabsState((prev) => setTabDirty(prev, activeId, dirty))
  }, [])

  const handleActiveTabFileSaved = useCallback(
    (
      savedResult: { filePath: string; bytesWritten: number; modifiedAt: number },
      updatedContent?: ViewerContent
    ): void => {
      const currentTab = tabsStateRef.current.tabs.find(
        (tab) => tab.id === tabsStateRef.current.activeTabId
      )
      if (!currentTab) return
      if (savedResult.filePath === currentTab.file.path) {
        updateTab(currentTab.id, (tab) => ({
          ...tab,
          dirty: false,
          content: updatedContent !== undefined ? updatedContent : tab.content,
          file: {
            ...tab.file,
            size: savedResult.bytesWritten,
            modifiedAt: savedResult.modifiedAt
          }
        }))
      } else {
        void window.api
          .getFileInfo(savedResult.filePath)
          .then((info) => openFileInfos([info]))
          .catch(() => undefined)
      }
    },
    [openFileInfos, updateTab]
  )

  const handleCloseTab = useCallback((tabId: string, force = false): void => {
    setShellActionError(null)
    const target = tabsStateRef.current.tabs.find((tab) => tab.id === tabId)
    if (!force && target?.dirty) {
      setPendingCloseTabId(tabId)
      return
    }
    setPendingCloseTabId(null)
    setTabsState((prev) => evictInactiveTabContents(closeTab(prev, tabId)))
  }, [])

  const handleSelectTab = useCallback((tabId: string): void => {
    setShellActionError(null)
    const now = Date.now()
    setTabsState((prev) =>
      evictInactiveTabContents({
        tabs: prev.tabs.map((tab) => (tab.id === tabId ? { ...tab, lastActivatedAt: now } : tab)),
        activeTabId: tabId
      })
    )
  }, [])

  const openAsHex = useCallback(
    async (targetTab?: TabItem | null): Promise<void> => {
      const tab = targetTab ?? activeTab
      if (!tab) return
      try {
        const bytes = await window.api.readFile(tab.file.path, 64 * 1024)
        updateTab(tab.id, (current) => ({
          ...current,
          content: bytes,
          forceHex: true,
          forceText: false,
          error: null
        }))
      } catch (cause) {
        updateTab(tab.id, (current) => ({
          ...current,
          error: cause instanceof Error ? cause.message : 'Dosya hex görünümünde açılamadı.'
        }))
      }
    },
    [activeTab, updateTab]
  )

  const openAsText = useCallback(
    async (targetTab?: TabItem | null): Promise<void> => {
      const tab = targetTab ?? activeTab
      if (!tab) return
      try {
        const text = await window.api.readTextFile(tab.file.path, TextViewer.maxBytes(tab.file))
        updateTab(tab.id, (current) => ({
          ...current,
          content: text,
          forceHex: false,
          forceText: true,
          error: null
        }))
      } catch (cause) {
        updateTab(tab.id, (current) => ({
          ...current,
          error: cause instanceof Error ? cause.message : 'Dosya metin olarak açılamadı.'
        }))
      }
    },
    [activeTab, updateTab]
  )

  const handleViewerCrash = useCallback(
    (tabId: string, filePath: string): void => {
      updateTab(tabId, (tab) => ({
        ...tab,
        content: tab.content instanceof Uint8Array ? tab.content : new Uint8Array(),
        forceHex: true,
        forceText: false,
        error: t('error.crashFallback')
      }))
      void window.api
        .readFile(filePath, 64 * 1024)
        .then((bytes) => {
          updateTab(tabId, (tab) => ({
            ...tab,
            content: bytes,
            forceHex: true,
            forceText: false,
            error: t('error.crashFallback')
          }))
        })
        .catch(() => {
          // Zaten boş Uint8Array fallback ayarlandı
        })
    },
    [t, updateTab]
  )

  const toggleMetadata = useCallback((): void => {
    if (!activeTab) return
    const tabId = activeTab.id
    const opening = !activeTab.metadataOpen
    updateTab(tabId, (tab) => ({ ...tab, metadataOpen: opening }))
    if (!opening || activeTab.metadataLoaded || activeTab.metadataLoading) return

    const reqId = (metadataRequestCounter.current[tabId] ?? 0) + 1
    metadataRequestCounter.current[tabId] = reqId
    updateTab(tabId, (tab) => ({ ...tab, metadataLoading: true, metadataError: null }))
    void window.api
      .readMetadata(activeTab.file.path)
      .then((groups) => {
        if (metadataRequestCounter.current[tabId] !== reqId) return
        updateTab(tabId, (tab) => ({
          ...tab,
          metadataGroups: groups,
          metadataLoaded: true,
          metadataLoading: false
        }))
      })
      .catch((cause: unknown) => {
        if (metadataRequestCounter.current[tabId] !== reqId) return
        updateTab(tabId, (tab) => ({
          ...tab,
          metadataLoading: false,
          metadataError:
            cause instanceof Error ? cause.message : 'Dosya metadata bilgisi okunamadı.'
        }))
      })
  }, [activeTab, updateTab])

  const handleDrop = (event: React.DragEvent<HTMLElement>): void => {
    event.preventDefault()
    dragDepth.current = 0
    setIsDragging(false)
    const dropped = Array.from(event.dataTransfer.files)
    if (dropped.length === 0) return

    void (async () => {
      try {
        const infos: FileInfo[] = []
        for (const item of dropped) {
          const path = await window.api.getPathForFile(item)
          infos.push(await window.api.getFileInfo(path))
        }
        await openFileInfos(infos)
      } catch (cause) {
        setGlobalError(cause instanceof Error ? cause.message : 'Bırakılan dosya açılamadı.')
      }
    })()
  }

  const updateSettings = useCallback(async (patch: Partial<AppSettings>): Promise<void> => {
    try {
      const saved = await window.api.updateSettings(patch)
      setSettings(saved)
    } catch (cause) {
      setGlobalError(cause instanceof Error ? cause.message : 'Ayarlar kaydedilemedi.')
    }
  }, [])

  const copyValue = (key: string, value: string): void => {
    void navigator.clipboard?.writeText(value).then(() => {
      setCopiedKey(key)
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1500)
    })
  }

  // Küresel klavye kısayolları
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'o') {
        event.preventDefault()
        void openFilesDialog()
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'w') {
        if (tabsState.activeTabId) {
          event.preventDefault()
          handleCloseTab(tabsState.activeTabId)
        }
        return
      }
      if (event.ctrlKey && event.key === 'Tab') {
        if (tabsState.tabs.length > 1) {
          event.preventDefault()
          setTabsState((prev) =>
            evictInactiveTabContents(cycleActiveTab(prev, event.shiftKey ? -1 : 1))
          )
        }
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key === ',') {
        event.preventDefault()
        setSettingsOpen((open) => !open)
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        if (activeTab?.metadataOpen) {
          event.preventDefault()
          metadataSearchRef.current?.focus()
        }
        return
      }
      if (
        event.key === '?' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !isEditableElement(event.target)
      ) {
        event.preventDefault()
        setShortcutsOpen((open) => !open)
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 's') {
        if (activeTab && activeTab.content !== null) {
          event.preventDefault()
          setConvertOpen(true)
        }
        return
      }
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 's') {
        if (activeTab && activeTab.content !== null && activeTab.dirty) {
          event.preventDefault()
          window.dispatchEvent(
            new CustomEvent('opnexa:save-active', { detail: { path: activeTab.file.path } })
          )
        }
        return
      }
      if (event.key === 'Escape') {
        setSettingsOpen(false)
        setShortcutsOpen(false)
        setAboutOpen(false)
        setConvertOpen(false)
        setPendingCloseTabId(null)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [
    activeTab,
    activeTab?.metadataOpen,
    handleCloseTab,
    openFilesDialog,
    tabsState.activeTabId,
    tabsState.tabs.length
  ])

  const activeViewer: Viewer | null =
    activeTab && activeTab.content !== null
      ? activeTab.forceHex
        ? HexViewer
        : activeTab.forceText
          ? TextViewer
          : getViewer(activeTab.file)
      : null

  const filteredMetadata = useMemo(() => {
    if (!activeTab) return []
    const query = activeTab.metadataSearch.trim().toLocaleLowerCase()
    return activeTab.metadataGroups
      .map((group) => {
        if (!query || group.name.toLocaleLowerCase().includes(query)) return group
        return {
          ...group,
          items: group.items.filter(
            (item) =>
              item.key.toLocaleLowerCase().includes(query) ||
              item.value.toLocaleLowerCase().includes(query)
          )
        }
      })
      .filter((group) => group.items.length > 0)
  }, [activeTab])

  return (
    <main
      className="app"
      onDragEnter={(event) => {
        event.preventDefault()
        dragDepth.current += 1
        setIsDragging(true)
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        event.preventDefault()
        dragDepth.current -= 1
        if (dragDepth.current <= 0) {
          dragDepth.current = 0
          setIsDragging(false)
        }
      }}
      onDrop={handleDrop}
    >
      <nav className="toolbar" aria-label={t('app.title')}>
        <strong>{t('app.title')}</strong>
        <div className="toolbar-actions">
          <button type="button" onClick={() => void openFilesDialog()}>
            {t('toolbar.openFile')}
          </button>
          <button type="button" onClick={() => void openFolderDialog()}>
            {t('toolbar.openFolder')}
          </button>
          <button
            type="button"
            aria-expanded={componentsOpen}
            onClick={() => setComponentsOpen((open) => !open)}
          >
            {t('toolbar.components')}
          </button>
          <button
            type="button"
            aria-expanded={settingsOpen}
            onClick={() => setSettingsOpen((open) => !open)}
          >
            {t('toolbar.settings')}
          </button>
          <button
            type="button"
            aria-label={t('toolbar.shortcuts')}
            aria-expanded={shortcutsOpen}
            onClick={() => setShortcutsOpen((open) => !open)}
          >
            ?
          </button>
          <button
            type="button"
            aria-expanded={aboutOpen}
            onClick={() => setAboutOpen((open) => !open)}
          >
            {t('toolbar.about')}
          </button>
        </div>
      </nav>

      {tabsState.tabs.length > 0 && (
        <div className="tab-bar" role="tablist" aria-label={t('tabs.listLabel')}>
          {tabsState.tabs.map((tab) => {
            const isActive = tab.id === activeTab?.id
            return (
              <div
                key={tab.id}
                className={`tab-item${isActive ? ' active' : ''}`}
                draggable
                onDragStart={() => setDraggedTabId(tab.id)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.stopPropagation()
                  if (draggedTabId) {
                    setTabsState((prev) => reorderTab(prev, draggedTabId, tab.id))
                    setDraggedTabId(null)
                  }
                }}
                onMouseDown={(event) => {
                  if (event.button === 1) {
                    event.preventDefault()
                    handleCloseTab(tab.id)
                  }
                }}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className="tab-select-btn"
                  title={tab.file.path}
                  onClick={() => handleSelectTab(tab.id)}
                >
                  <span aria-hidden="true">{getFileCategoryIcon(tab.file)}</span>
                  <span className="tab-label">{tab.file.name}</span>
                  {tab.dirty && (
                    <span
                      className="tab-dirty-dot"
                      data-testid="tab-dirty-dot"
                      title={t('tabs.unsaved')}
                    >
                      ●
                    </span>
                  )}
                  {tab.loading && (
                    <span className="tab-status-dot" title={t('tabs.loading')}>
                      ⏳
                    </span>
                  )}
                  {tab.error && (
                    <span className="tab-status-dot is-error" title={t('tabs.error')}>
                      ⚠
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  className="tab-close-btn"
                  aria-label={`${t('tabs.close')}: ${tab.file.name}`}
                  onClick={() => handleCloseTab(tab.id)}
                >
                  ×
                </button>
              </div>
            )
          })}
        </div>
      )}

      {componentsOpen && <ComponentManagerPanel onClose={() => setComponentsOpen(false)} />}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onUpdateSettings={(patch) => void updateSettings(patch)}
          onClearRecents={() => void window.api.clearRecents().then(setRecents)}
          onOpenComponents={() => setComponentsOpen(true)}
          onClose={() => setSettingsOpen(false)}
        />
      )}
      {shortcutsOpen && (
        <ShortcutsModal language={settings.language} onClose={() => setShortcutsOpen(false)} />
      )}
      {aboutOpen && <AboutModal language={settings.language} onClose={() => setAboutOpen(false)} />}
      {convertOpen && activeTab && (
        <ConvertModal
          file={activeTab.file}
          language={settings.language}
          onOpenComponents={() => setComponentsOpen(true)}
          onOpenConvertedFile={(info) => void openFileInfos([info])}
          onClose={() => setConvertOpen(false)}
        />
      )}
      {pendingCloseTabId && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => setPendingCloseTabId(null)}
        >
          <section
            className="modal-dialog unsaved-dialog"
            data-testid="unsaved-close-modal"
            role="dialog"
            aria-modal="true"
            aria-label={t('edit.unsavedTitle')}
            onClick={(event) => event.stopPropagation()}
          >
            <header className="modal-header">
              <h2>{t('edit.unsavedTitle')}</h2>
              <button type="button" onClick={() => setPendingCloseTabId(null)}>
                {t('edit.cancelClose')}
              </button>
            </header>
            <p>
              {t('edit.unsavedMessage', {
                name: tabsState.tabs.find((tab) => tab.id === pendingCloseTabId)?.file.name ?? ''
              })}
            </p>
            <footer className="convert-footer">
              <button
                type="button"
                data-testid="unsaved-cancel-btn"
                onClick={() => setPendingCloseTabId(null)}
              >
                {t('edit.cancelClose')}
              </button>
              <button
                type="button"
                className="primary-btn"
                data-testid="unsaved-discard-btn"
                onClick={() => handleCloseTab(pendingCloseTabId, true)}
              >
                {t('edit.discardAndClose')}
              </button>
            </footer>
          </section>
        </div>
      )}

      <div className={`workspace-shell${activeFolder ? ' with-folder' : ''}`}>
        {activeFolder && (
          <FolderExplorer
            key={activeFolder.path}
            folder={activeFolder}
            language={settings.language}
            onCloseFolder={() => setActiveFolder(null)}
            onOpenFile={(rootPath, filePath) => {
              void window.api
                .openFolderFile(rootPath, filePath)
                .then((info) => openFileInfos([info]))
                .catch((cause) => {
                  setGlobalError(cause instanceof Error ? cause.message : 'Dosya açılamadı.')
                })
            }}
          />
        )}

        <div className="workspace-main">
          {globalError && (
            <p className="error-message" role="alert">
              {globalError}
            </p>
          )}
          {activeTab?.error && (
            <p className="error-message" role="alert">
              {activeTab.error}
            </p>
          )}
          {activeTab?.loading && (
            <p className="file-loading" role="status">
              {t('loading.reading')}{' '}
              {activeTab.loadingProgress > 0 ? `${activeTab.loadingProgress}%` : ''}
              {activeTab.file.size > 100 * 1024 * 1024 && ` ${t('loading.largeModel')}`}
              <progress
                max={100}
                value={activeTab.loadingProgress > 0 ? activeTab.loadingProgress : undefined}
              />
            </p>
          )}

          {activeViewer && activeTab && activeTab.content !== null ? (
            <>
              <header className="file-info-bar">
                <strong>{activeTab.file.name}</strong>
                <span>{formatFileSize(activeTab.file.size)}</span>
                <span>
                  {t('infoBar.format', { value: activeTab.file.detectedFormat ?? 'unknown' })}
                </span>
                <span>{t('infoBar.mime', { value: activeTab.file.mimeType ?? 'unknown' })}</span>
                {activeTab.file.previewSource === 'embedded' && (
                  <span>{t('infoBar.previewEmbedded')}</span>
                )}
                {activeTab.file.previewSource === 'imagemagick' && (
                  <span>{t('infoBar.previewImagemagick')}</span>
                )}
                <span>{t('infoBar.viewer', { name: activeViewer.displayName })}</span>
                {activeTab.dirty && (
                  <span className="unsaved-badge" data-testid="unsaved-changes-badge">
                    {t('infoBar.unsavedChanges')}
                  </span>
                )}
                <button
                  type="button"
                  data-testid="convert-file-btn"
                  onClick={() => setConvertOpen(true)}
                >
                  {t('infoBar.convert')}
                </button>
                {activeViewer.id !== 'hex' && (
                  <button type="button" onClick={() => void openAsHex(activeTab)}>
                    {t('infoBar.analyzeHex')}
                  </button>
                )}
                <button
                  type="button"
                  aria-expanded={activeTab.metadataOpen}
                  onClick={toggleMetadata}
                >
                  {t('infoBar.fileInfo')}
                </button>
              </header>

              <div className={`viewer-layout${activeTab.metadataOpen ? ' metadata-open' : ''}`}>
                <div
                  className="viewer-content"
                  ref={viewerContentRef}
                  onScroll={(event) => {
                    const target = event.currentTarget
                    const patch: TabViewState = {
                      scrollTop: target.scrollTop,
                      scrollLeft: target.scrollLeft
                    }
                    updateTab(activeTab.id, (tab) => ({
                      ...tab,
                      viewState: { ...tab.viewState, ...patch }
                    }))
                  }}
                >
                  <ViewerErrorBoundary
                    resetKey={`${activeTab.id}:${activeViewer.id}:${activeTab.forceHex}`}
                    onCrash={() => handleViewerCrash(activeTab.id, activeTab.file.path)}
                  >
                    {activeViewer.render(activeTab.file, activeTab.content, {
                      settings,
                      resolvedTheme,
                      viewState: activeTab.viewState,
                      onViewStateChange: (patch) =>
                        updateTab(activeTab.id, (tab) => ({
                          ...tab,
                          viewState: { ...tab.viewState, ...patch }
                        })),
                      updateFileInfo: (changes) =>
                        updateTab(activeTab.id, (tab) => ({
                          ...tab,
                          file: { ...tab.file, ...changes }
                        })),
                      onDirtyChange: handleActiveTabDirtyChange,
                      onFileSaved: handleActiveTabFileSaved,
                      openAsHex: () => {
                        void openAsHex(activeTab)
                      },
                      openAsText: () => {
                        void openAsText(activeTab)
                      }
                    })}
                  </ViewerErrorBoundary>
                </div>

                {activeTab.metadataOpen && (
                  <aside className="metadata-panel" aria-label={t('metadata.title')}>
                    <div className="metadata-heading">
                      <h2>{t('metadata.title')}</h2>
                      <button
                        type="button"
                        onClick={() =>
                          updateTab(activeTab.id, (tab) => ({ ...tab, metadataOpen: false }))
                        }
                      >
                        {t('metadata.close')}
                      </button>
                    </div>

                    <div className="metadata-path-row">
                      <code title={activeTab.file.path}>{activeTab.file.path}</code>
                      <button
                        type="button"
                        className="copy-btn"
                        onClick={() => copyValue('path', activeTab.file.path)}
                      >
                        {copiedKey === 'path' ? t('metadata.copied') : t('metadata.copy')}
                      </button>
                    </div>

                    <div className="metadata-actions">
                      <button
                        type="button"
                        onClick={() => {
                          setShellActionError(null)
                          void window.api
                            .showInFolder(activeTab.file.path)
                            .catch((cause) =>
                              setShellActionError(
                                cause instanceof Error
                                  ? cause.message
                                  : t('metadata.shellOpenError')
                              )
                            )
                        }}
                      >
                        {t('metadata.showInFolder')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShellActionError(null)
                          void window.api
                            .openWithDefault(activeTab.file.path)
                            .catch((cause) =>
                              setShellActionError(
                                cause instanceof Error
                                  ? cause.message
                                  : t('metadata.shellOpenError')
                              )
                            )
                        }}
                      >
                        {t('metadata.openWithDefault')}
                      </button>
                    </div>

                    {shellActionError && (
                      <p className="metadata-error" role="alert">
                        {shellActionError}
                      </p>
                    )}

                    <label>
                      {t('metadata.searchLabel')}
                      <input
                        ref={metadataSearchRef}
                        type="search"
                        value={activeTab.metadataSearch}
                        onChange={(event) =>
                          updateTab(activeTab.id, (tab) => ({
                            ...tab,
                            metadataSearch: event.target.value
                          }))
                        }
                        placeholder={t('metadata.searchPlaceholder')}
                      />
                    </label>
                    {activeTab.metadataLoading && <p>{t('metadata.loading')}</p>}
                    {activeTab.metadataError && (
                      <p className="metadata-error" role="alert">
                        {activeTab.metadataError}
                      </p>
                    )}
                    {activeTab.metadataLoaded && filteredMetadata.length === 0 && (
                      <p>{t('metadata.emptySearch')}</p>
                    )}
                    {filteredMetadata.map((group) => (
                      <section className="metadata-group" key={group.name}>
                        <h3>{group.name}</h3>
                        <dl>
                          {group.items.map((item) => {
                            const itemKey = `${group.name}:${item.key}`
                            return (
                              <div key={itemKey}>
                                <dt>{item.key}</dt>
                                <dd className="metadata-item-value">
                                  <span>{item.value}</span>
                                  <button
                                    type="button"
                                    className="copy-btn"
                                    onClick={() => copyValue(itemKey, item.value)}
                                  >
                                    {copiedKey === itemKey
                                      ? t('metadata.copied')
                                      : t('metadata.copy')}
                                  </button>
                                </dd>
                              </div>
                            )
                          })}
                        </dl>
                      </section>
                    ))}
                  </aside>
                )}
              </div>
            </>
          ) : (
            !activeTab?.loading && (
              <WelcomeScreen
                language={settings.language}
                recents={recents}
                onOpenFiles={() => void openFilesDialog()}
                onOpenFolder={() => void openFolderDialog()}
                onOpenRecent={(entry) => void openRecentEntry(entry)}
                onRemoveRecent={(path) => void window.api.removeRecent(path).then(setRecents)}
                onClearRecents={() => void window.api.clearRecents().then(setRecents)}
              />
            )
          )}
        </div>
      </div>

      {isDragging && (
        <div className="drop-overlay" aria-live="polite">
          {t('drop.overlay')}
        </div>
      )}
    </main>
  )
}

export default App
