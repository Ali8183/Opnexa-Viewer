import { useState } from 'react'
import type { FileInfo } from '../../shared/types'
import { getViewer } from './viewers/registry'

function App(): React.JSX.Element {
  const [fileInfo, setFileInfo] = useState<FileInfo | null>(null)
  const [content, setContent] = useState<Uint8Array | null>(null)
  const [error, setError] = useState<string | null>(null)

  const openFile = async (): Promise<void> => {
    setError(null)

    try {
      const selectedFile = await window.api.openFile()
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

  const viewer = fileInfo && content ? getViewer(fileInfo) : null

  return (
    <main className="app">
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
    </main>
  )
}

export default App
