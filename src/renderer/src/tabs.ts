import type { FileInfo, MetadataGroup, TabViewState, ViewerContent } from '../../shared/types'

export interface TabItem {
  id: string
  file: FileInfo
  content: ViewerContent | null
  forceHex: boolean
  forceText: boolean
  loading: boolean
  loadingProgress: number
  error: string | null
  metadataOpen: boolean
  metadataGroups: MetadataGroup[]
  metadataLoaded: boolean
  metadataLoading: boolean
  metadataError: string | null
  metadataSearch: string
  loadingError?: never
  dirty: boolean
  viewState: TabViewState
  lastActivatedAt: number
}

export interface TabsState {
  tabs: TabItem[]
  activeTabId: string | null
}

const MAX_RETAINED_BACKGROUND_TABS = 2
const LARGE_CONTENT_BYTE_THRESHOLD = 4 * 1024 * 1024

export function getFileCategoryIcon(file: FileInfo): string {
  const mime = (file.mimeType ?? '').toLowerCase()
  const ext = file.extension.toLowerCase()
  if (
    mime.startsWith('image/') ||
    [
      'png',
      'jpg',
      'jpeg',
      'gif',
      'webp',
      'tga',
      'tiff',
      'tif',
      'heic',
      'psd',
      'dng',
      'raw'
    ].includes(ext)
  ) {
    return '🖼️'
  }
  if (
    mime.startsWith('audio/') ||
    ['mp3', 'wav', 'flac', 'ogg', 'aac', 'm4a', 'opus'].includes(ext)
  ) {
    return '🎵'
  }
  if (mime.startsWith('video/') || ['mp4', 'avi', 'mkv', 'mov', 'webm', 'wmv'].includes(ext)) {
    return '🎬'
  }
  if (ext === 'pdf') return '📕'
  if (
    [
      'doc',
      'docx',
      'xls',
      'xlsx',
      'xlsm',
      'ppt',
      'pptx',
      'odt',
      'ods',
      'odp',
      'csv',
      'tsv'
    ].includes(ext)
  ) {
    return '📊'
  }
  if (
    ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'iso', 'img', 'vhd', 'vhdx', 'vmdk'].includes(
      ext
    )
  ) {
    return '📦'
  }
  if (
    ['exe', 'dll', 'sys', 'elf', 'so', 'bin', 'wasm', 'class', 'jar', 'apk', 'dex'].includes(ext)
  ) {
    return '⚙️'
  }
  if (['sqlite', 'db', 'db3', 's3db', 'sl3', 'parquet'].includes(ext)) {
    return '🗄️'
  }
  if (
    [
      'gltf',
      'glb',
      'obj',
      'stl',
      'ply',
      'fbx',
      'dae',
      '3mf',
      '3ds',
      'dxf',
      'dwg',
      'step',
      'stp',
      'iges'
    ].includes(ext)
  ) {
    return '🧊'
  }
  if (['h5', 'hdf5', 'nc', 'cdf', 'fits', 'fit', 'dcm', 'npy', 'npz', 'mat'].includes(ext)) {
    return '🔬'
  }
  if (
    mime.startsWith('text/') ||
    [
      'txt',
      'md',
      'json',
      'ts',
      'tsx',
      'js',
      'jsx',
      'py',
      'xml',
      'yaml',
      'yml',
      'html',
      'css',
      'log'
    ].includes(ext)
  ) {
    return '📄'
  }
  return '📁'
}

function estimateContentSize(content: ViewerContent | null): number {
  if (!content) return 0
  if (content instanceof Uint8Array) return content.byteLength
  if (typeof content === 'string') return content.length * 2
  return 0
}

/** Aynı dosya yolu zaten açıksa mevcut sekmeyi etkinleştirir, değilse yeni sekme ekler. */
export function openOrFocusTab(state: TabsState, file: FileInfo, now = Date.now()): TabsState {
  const existing = state.tabs.find((tab) => tab.file.path === file.path)
  if (existing) {
    return {
      tabs: state.tabs.map((tab) =>
        tab.id === existing.id ? { ...tab, file, lastActivatedAt: now } : tab
      ),
      activeTabId: existing.id
    }
  }
  const newTab: TabItem = {
    id: file.path,
    file,
    content: null,
    forceHex: false,
    forceText: false,
    loading: false,
    loadingProgress: 0,
    error: null,
    metadataOpen: false,
    metadataGroups: [],
    metadataLoaded: false,
    metadataLoading: false,
    metadataError: null,
    metadataSearch: '',
    dirty: false,
    viewState: {},
    lastActivatedAt: now
  }
  return {
    tabs: [...state.tabs, newTab],
    activeTabId: newTab.id
  }
}

/** Belirtilen sekmeyi kapatır ve etkinse komşu sekmeye geçer. */
export function closeTab(state: TabsState, tabId: string): TabsState {
  const index = state.tabs.findIndex((tab) => tab.id === tabId)
  if (index < 0) return state
  const remaining = state.tabs.filter((tab) => tab.id !== tabId)
  if (remaining.length === 0) {
    return { tabs: [], activeTabId: null }
  }
  if (state.activeTabId !== tabId) {
    return { tabs: remaining, activeTabId: state.activeTabId }
  }
  const nextIndex = Math.min(index, remaining.length - 1)
  return { tabs: remaining, activeTabId: remaining[nextIndex].id }
}

/** Sekme sırasını sürükle-bırak için günceller. */
export function reorderTab(state: TabsState, fromId: string, toId: string): TabsState {
  if (fromId === toId) return state
  const fromIndex = state.tabs.findIndex((tab) => tab.id === fromId)
  const toIndex = state.tabs.findIndex((tab) => tab.id === toId)
  if (fromIndex < 0 || toIndex < 0) return state
  const next = [...state.tabs]
  const [moved] = next.splice(fromIndex, 1)
  next.splice(toIndex, 0, moved)
  return { ...state, tabs: next }
}

/** Ctrl+Tab / Ctrl+Shift+Tab için etkin sekmeyi döngüsel olarak değiştirir. */
export function cycleActiveTab(
  state: TabsState,
  direction: 1 | -1 = 1,
  now = Date.now()
): TabsState {
  if (state.tabs.length <= 1 || !state.activeTabId) return state
  const currentIndex = state.tabs.findIndex((tab) => tab.id === state.activeTabId)
  if (currentIndex < 0) return state
  const nextIndex = (currentIndex + direction + state.tabs.length) % state.tabs.length
  const nextId = state.tabs[nextIndex].id
  return {
    tabs: state.tabs.map((tab) => (tab.id === nextId ? { ...tab, lastActivatedAt: now } : tab)),
    activeTabId: nextId
  }
}

/** Sekmenin kaydedilmemiş değişiklik bayrağını günceller. */
export function setTabDirty(state: TabsState, tabId: string, dirty: boolean): TabsState {
  let changed = false
  const tabs = state.tabs.map((tab) => {
    if (tab.id !== tabId || tab.dirty === dirty) return tab
    changed = true
    return { ...tab, dirty }
  })
  return changed ? { ...state, tabs } : state
}

/**
 * Arka plandaki sekmelerin bellek tüketmesini sınırlamak için eski veya büyük
 * sekme içeriklerini serbest bırakır; yeniden etkinleştiğinde ana süreçten tekrar yüklenir.
 * Kaydedilmemiş değişikliği (dirty) olan sekmeler asla bellekten atılmaz.
 */
export function evictInactiveTabContents(state: TabsState): TabsState {
  const inactive = state.tabs
    .filter((tab) => tab.id !== state.activeTabId && tab.content !== null && !tab.dirty)
    .sort((a, b) => b.lastActivatedAt - a.lastActivatedAt)

  const keepIds = new Set<string>()
  for (const tab of inactive) {
    if (
      keepIds.size < MAX_RETAINED_BACKGROUND_TABS &&
      estimateContentSize(tab.content) < LARGE_CONTENT_BYTE_THRESHOLD
    ) {
      keepIds.add(tab.id)
    }
  }

  let changed = false
  const nextTabs = state.tabs.map((tab) => {
    if (tab.id === state.activeTabId || tab.content === null || tab.dirty || keepIds.has(tab.id)) {
      return tab
    }
    changed = true
    return { ...tab, content: null }
  })
  return changed ? { ...state, tabs: nextTabs } : state
}
