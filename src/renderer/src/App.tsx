import { useCallback, useRef, useState } from 'react'
import type {
  ArchiveListing,
  ComicBook,
  EbookDocument,
  FileInfo,
  MetadataGroup,
  Viewer
} from '../../shared/types'
import { getViewer } from './viewers/registry'
import { HexViewer } from './viewers/HexViewer'
import { ComponentManagerPanel } from './components/ComponentManagerPanel'

type ViewerContent = Uint8Array | string | ArchiveListing | EbookDocument | ComicBook

function formatFileSize(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function App(): React.JSX.Element {
  const [fileInfo, setFileInfo] = useState<FileInfo | null>(null)
  const [content, setContent] = useState<ViewerContent | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [forceHex, setForceHex] = useState(false)
  const [metadataOpen, setMetadataOpen] = useState(false)
  const [metadataGroups, setMetadataGroups] = useState<MetadataGroup[]>([])
  const [metadataLoaded, setMetadataLoaded] = useState(false)
  const [metadataLoading, setMetadataLoading] = useState(false)
  const [metadataError, setMetadataError] = useState<string | null>(null)
  const [metadataSearch, setMetadataSearch] = useState('')
  const [componentsOpen, setComponentsOpen] = useState(false)
  const dragDepth = useRef(0)
  const metadataRequestId = useRef(0)
  const updateFileInfo = useCallback((changes: Partial<FileInfo>) => {
    setFileInfo((current) => (current ? { ...current, ...changes } : current))
  }, [])

  const displayFile = async (loadFileInfo: () => Promise<FileInfo | null>): Promise<void> => {
    setError(null)

    try {
      const selectedFile = await loadFileInfo()
      if (!selectedFile) return

      const selectedViewer = getViewer(selectedFile)
      const fileContent =
        selectedViewer?.id === 'media'
          ? new Uint8Array()
          : selectedViewer?.id === 'archive'
            ? await window.api.listArchive(selectedFile.path)
            : selectedViewer?.id === 'ebook'
              ? await window.api.openEbook(selectedFile.path)
              : selectedViewer?.id === 'text'
                ? await window.api.readTextFile(
                    selectedFile.path,
                    selectedViewer.maxBytes(selectedFile)
                  )
                : await window.api.readFile(
                    selectedFile.path,
                    selectedViewer?.maxBytes(selectedFile) ?? 64 * 1024
                  )
      setFileInfo(selectedFile)
      setContent(fileContent)
      setForceHex(false)
      setMetadataOpen(false)
      setMetadataGroups([])
      setMetadataLoaded(false)
      setMetadataLoading(false)
      setMetadataError(null)
      setMetadataSearch('')
      setComponentsOpen(false)
      metadataRequestId.current += 1
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Dosya açılırken bilinmeyen bir hata oluştu.'
      )
    }
  }

  const openFile = (): void => {
    void displayFile(() => window.api.openFile())
  }

  const handleDrop = (event: React.DragEvent<HTMLElement>): void => {
    event.preventDefault()
    dragDepth.current = 0
    setIsDragging(false)
    const droppedFile = event.dataTransfer.files[0]
    if (!droppedFile) return

    void displayFile(async () => {
      const path = await window.api.getPathForFile(droppedFile)
      return window.api.getFileInfo(path)
    })
  }

  const openAsHex = async (): Promise<void> => {
    if (!fileInfo) return
    try {
      const bytes = await window.api.readFile(fileInfo.path, 64 * 1024)
      setContent(bytes)
      setForceHex(true)
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Dosya hex görünümünde açılamadı.')
    }
  }

  const toggleMetadata = (): void => {
    const opening = !metadataOpen
    setMetadataOpen(opening)
    if (!opening || !fileInfo || metadataLoaded || metadataLoading) return

    const requestId = ++metadataRequestId.current
    setMetadataLoading(true)
    setMetadataError(null)
    void window.api
      .readMetadata(fileInfo.path)
      .then((groups) => {
        if (requestId !== metadataRequestId.current) return
        setMetadataGroups(groups)
        setMetadataLoaded(true)
      })
      .catch((cause: unknown) => {
        if (requestId !== metadataRequestId.current) return
        setMetadataError(
          cause instanceof Error ? cause.message : 'Dosya metadata bilgisi okunamadı.'
        )
      })
      .finally(() => {
        if (requestId === metadataRequestId.current) setMetadataLoading(false)
      })
  }

  const filteredMetadata = metadataGroups
    .map((group) => {
      const query = metadataSearch.trim().toLocaleLowerCase()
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

  const viewer: Viewer | null =
    fileInfo && content ? (forceHex ? HexViewer : getViewer(fileInfo)) : null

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
      <nav className="toolbar">
        <strong>Every File Type Open</strong>
        <button type="button" onClick={() => void openFile()}>
          Dosya Aç
        </button>
        <button
          type="button"
          aria-expanded={componentsOpen}
          onClick={() => setComponentsOpen((open) => !open)}
        >
          Bileşenler
        </button>
      </nav>
      {componentsOpen && <ComponentManagerPanel onClose={() => setComponentsOpen(false)} />}
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      {viewer && fileInfo && (
        <header className="file-info-bar">
          <strong>{fileInfo.name}</strong>
          <span>{formatFileSize(fileInfo.size)}</span>
          <span>Format: {fileInfo.detectedFormat ?? 'unknown'}</span>
          <span>MIME: {fileInfo.mimeType ?? 'unknown'}</span>
          {fileInfo.previewSource === 'embedded' && <span>Önizleme: ExifTool gömülü JPEG</span>}
          {fileInfo.previewSource === 'imagemagick' && <span>Önizleme: ImageMagick</span>}
          <span>Görüntüleyici: {viewer.displayName}</span>
          {viewer.id !== 'hex' && (
            <button type="button" onClick={() => void openAsHex()}>
              Hex olarak aç
            </button>
          )}
          <button type="button" aria-expanded={metadataOpen} onClick={toggleMetadata}>
            Dosya Hakkında
          </button>
        </header>
      )}
      {viewer && fileInfo && content ? (
        <div className={`viewer-layout${metadataOpen ? ' metadata-open' : ''}`}>
          <div className="viewer-content">
            {viewer.render(fileInfo, content, {
              updateFileInfo,
              openAsHex: () => {
                void openAsHex()
              }
            })}
          </div>
          {metadataOpen && (
            <aside className="metadata-panel" aria-label="Dosya Hakkında">
              <div className="metadata-heading">
                <h2>Dosya Hakkında</h2>
                <button type="button" onClick={() => setMetadataOpen(false)}>
                  Kapat
                </button>
              </div>
              <label>
                Ara
                <input
                  type="search"
                  value={metadataSearch}
                  onChange={(event) => setMetadataSearch(event.target.value)}
                  placeholder="Metadata içinde ara"
                />
              </label>
              {metadataLoading && <p>Metadata okunuyor…</p>}
              {metadataError && (
                <p className="metadata-error" role="alert">
                  {metadataError}
                </p>
              )}
              {metadataLoaded && filteredMetadata.length === 0 && (
                <p>Aramayla eşleşen metadata bulunamadı.</p>
              )}
              {filteredMetadata.map((group) => (
                <section className="metadata-group" key={group.name}>
                  <h3>{group.name}</h3>
                  <dl>
                    {group.items.map((item) => (
                      <div key={`${group.name}:${item.key}`}>
                        <dt>{item.key}</dt>
                        <dd>{item.value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </aside>
          )}
        </div>
      ) : (
        <p className="empty-state">Görüntülemek için bir dosya açın.</p>
      )}
      {isDragging && (
        <div className="drop-overlay" aria-live="polite">
          Dosyayı bırakın
        </div>
      )}
    </main>
  )
}

export default App
