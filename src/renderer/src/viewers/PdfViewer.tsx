import { useEffect, useRef, useState } from 'react'
import type { FileInfo } from '../../../shared/types'
import { pdfjs } from './pdfSetup'

export function PdfViewerView({
  file,
  content
}: {
  file: FileInfo
  content: Uint8Array
}): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [document, setDocument] = useState<pdfjs.PDFDocumentProxy | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [pageCount, setPageCount] = useState(0)
  const [scale, setScale] = useState(1)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(content) })
    loadingTask.promise
      .then((pdfDocument) => {
        if (!active) {
          void loadingTask.destroy()
          return
        }
        setDocument(pdfDocument)
        setPageCount(pdfDocument.numPages)
        setLoading(false)
      })
      .catch((cause: unknown) => {
        if (!active) return
        const message = cause instanceof Error ? cause.message : ''
        setError(
          /password|encrypted/i.test(message)
            ? 'Bu PDF parola ile korunuyor. Parolalı PDF dosyaları açılamıyor.'
            : `PDF açılamadı: ${message || 'Dosya bozuk veya desteklenmiyor.'}`
        )
        setLoading(false)
      })

    return () => {
      active = false
      void loadingTask.destroy()
    }
  }, [content])

  useEffect(() => {
    if (!document || !canvasRef.current) return
    let active = true
    let renderTask: pdfjs.RenderTask | undefined

    document
      .getPage(pageNumber)
      .then((page) => {
        if (!active || !canvasRef.current) return
        const viewport = page.getViewport({ scale })
        const canvas = canvasRef.current
        const context = canvas.getContext('2d')
        if (!context) throw new Error('Canvas çizim bağlamı oluşturulamadı.')
        canvas.width = Math.ceil(viewport.width)
        canvas.height = Math.ceil(viewport.height)
        renderTask = page.render({ canvas, canvasContext: context, viewport })
        return renderTask.promise
      })
      .catch((cause: unknown) => {
        if (active && !(cause instanceof Error && cause.name === 'RenderingCancelledException')) {
          setError(cause instanceof Error ? cause.message : 'PDF sayfası çizilemedi.')
        }
      })

    return () => {
      active = false
      renderTask?.cancel()
    }
  }, [document, pageNumber, scale])

  if (error)
    return (
      <p className="pdf-error" role="alert">
        {error}
      </p>
    )

  return (
    <section className="file-viewer pdf-viewer" aria-label={`${file.name} PDF görüntüleyici`}>
      <nav className="pdf-toolbar" aria-label="PDF kontrolleri">
        <button
          type="button"
          aria-label="Önceki sayfa"
          disabled={pageNumber <= 1}
          onClick={() => setPageNumber((current) => Math.max(1, current - 1))}
        >
          Önceki
        </button>
        <span data-testid="pdf-page-count">
          Sayfa {pageCount > 0 ? pageNumber : 0} / {pageCount}
        </span>
        <button
          type="button"
          aria-label="Sonraki sayfa"
          disabled={pageNumber >= pageCount}
          onClick={() => setPageNumber((current) => Math.min(pageCount, current + 1))}
        >
          Sonraki
        </button>
        <button
          type="button"
          aria-label="Uzaklaştır"
          onClick={() => setScale((value) => Math.max(0.5, value - 0.25))}
        >
          −
        </button>
        <span>{Math.round(scale * 100)}%</span>
        <button
          type="button"
          aria-label="Yakınlaştır"
          onClick={() => setScale((value) => Math.min(3, value + 0.25))}
        >
          +
        </button>
      </nav>
      <div className="pdf-page" aria-busy={loading}>
        {loading && <p>PDF yükleniyor…</p>}
        <canvas ref={canvasRef} data-testid="pdf-page-canvas" />
      </div>
    </section>
  )
}
