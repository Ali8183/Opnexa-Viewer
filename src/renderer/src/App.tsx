import { useRef, useState } from 'react'
import type { FileInfo } from '../../shared/types'
import { getViewer } from './viewers/registry'

function App(): React.JSX.Element {
  const [fileInfo, setFileInfo] = useState<FileInfo | null>(null)
  const [content, setContent] = useState<Uint8Array | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const dragDepth = useRef(0)

  const displayFile = async (loadFileInfo: () => Promise<FileInfo | null>): Promise<void> => {
    setError(null)

    try {
      const selectedFile = await loadFileInfo()
      if (!selectedFile) return

      const fileContent = await window.api.readFile(selectedFile.path, 64 * 1024)
      setFileInfo(selectedFile)
      setContent(fileContent)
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
      const path = window.api.getPathForFile(droppedFile)
      return window.api.getFileInfo(path)
    })
  }

  const viewer = fileInfo && content ? getViewer(fileInfo) : null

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
      </nav>
      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
      {viewer && fileInfo && content ? (
        viewer.render(fileInfo, content)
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
