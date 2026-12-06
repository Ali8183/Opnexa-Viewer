import { useEffect, useRef, useState } from 'react'
import type { WasmDocument } from 'djvu-rs'
import type { FileInfo, ViewerRenderContext } from '../../../shared/types'
import { loadLocalWasmBinary } from './wasmLoader'

let djvuInitPromise: Promise<typeof import('djvu-rs')> | null = null

async function getDjvuRuntime(): Promise<typeof import('djvu-rs')> {
  if (!djvuInitPromise) {
    djvuInitPromise = (async () => {
      const mod = await import('djvu-rs')
      const useSimd = mod.wasmSimd128Supported()
      const wasmUrl = useSimd
        ? (await import('@djvu-pkg/simd128/djvu_rs_bg.wasm?url')).default
        : (await import('@djvu-pkg/scalar/djvu_rs_bg.wasm?url')).default
      const wasmBytes = await loadLocalWasmBinary(wasmUrl)
      await mod.default(wasmBytes)
      return mod
    })().catch((error) => {
      djvuInitPromise = null
      throw error
    })
  }
  return djvuInitPromise
}

export function DjvuViewerView({
  file,
  content,
  context
}: {
  file: FileInfo
  content: Uint8Array
  context?: ViewerRenderContext
}): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const docRef = useRef<WasmDocument | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [pageCount, setPageCount] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [loading, setLoading] = useState(true)
  const [rendering, setRendering] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pageInfo, setPageInfo] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    docRef.current = null

    getDjvuRuntime()
      .then((djvu) => {
        if (!active) return
        const doc = djvu.WasmDocument.from_bytes(new Uint8Array(content))
        if (!active) {
          doc.free()
          return
        }
        const totalPages = doc.page_count()
        if (totalPages < 1) {
          doc.free()
          throw new Error('DjVu belgesinde görüntülenecek sayfa yok.')
        }
        docRef.current = doc
        setPageCount(totalPages)
        setPageNumber(1)
        setError(null)
        setLoading(false)
      })
      .catch((cause: unknown) => {
        if (!active) return
        const message = cause instanceof Error ? cause.message : 'DjVu belgesi okunamadı.'
        setError(`DjVu açılamadı: ${message}`)
        setLoading(false)
      })

    return () => {
      active = false
      docRef.current?.free()
      docRef.current = null
    }
  }, [content])

  useEffect(() => {
    const doc = docRef.current
    const canvas = canvasRef.current
    if (!doc || !canvas || pageCount < 1) return

    let active = true
    void Promise.resolve().then(() => {
      if (!active) return
      setRendering(true)
      try {
        const page = doc.page(pageNumber - 1)
        try {
          const baseDpi = Math.max(72, Math.min(300, page.dpi() || 100))
          const targetDpi = Math.max(36, Math.min(300, Math.round(baseDpi * zoom)))
          const width = page.width_at(targetDpi)
          const height = page.height_at(targetDpi)
          if (width < 1 || height < 1 || width * height > 25_000_000) {
            throw new RangeError('DjVu sayfa boyutu güvenli oluşturma sınırını aşıyor.')
          }
          const rgba = page.render(targetDpi)
          if (!active) return
          canvas.width = width
          canvas.height = height
          const ctx = canvas.getContext('2d')
          if (ctx) {
            const imageData = new ImageData(new Uint8ClampedArray(rgba), width, height)
            ctx.putImageData(imageData, 0, 0)
          }
          setPageInfo(`${width}×${height} px (${targetDpi} DPI)`)
          setError(null)
        } finally {
          page.free()
        }
      } catch (cause: unknown) {
        if (active) {
          setError(
            `DjVu sayfası oluşturulamadı: ${cause instanceof Error ? cause.message : 'bilinmeyen hata'}`
          )
        }
      } finally {
        if (active) setRendering(false)
      }
    })

    return () => {
      active = false
    }
  }, [pageNumber, pageCount, zoom])

  if (error) {
    return (
      <section className="file-viewer djvu-viewer" aria-label={`${file.name} DjVu hatası`}>
        <p className="viewer-error" role="alert">
          {error}
        </p>
        {context?.openAsHex && (
          <button type="button" onClick={context.openAsHex}>
            Analiz görünümünde aç
          </button>
        )}
      </section>
    )
  }

  return (
    <section className="file-viewer djvu-viewer" aria-label={`${file.name} DjVu görüntüleyici`}>
      <div className="analysis-toolbar">
        <button
          type="button"
          disabled={loading || rendering || pageNumber <= 1}
          onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
        >
          Önceki
        </button>
        <span>
          Sayfa {pageNumber} / {pageCount || 1}
        </span>
        <button
          type="button"
          disabled={loading || rendering || pageNumber >= pageCount}
          onClick={() => setPageNumber((p) => Math.min(pageCount, p + 1))}
        >
          Sonraki
        </button>
        <button type="button" onClick={() => setZoom((z) => Math.max(0.25, z - 0.25))}>
          Uzaklaştır
        </button>
        <span>{Math.round(zoom * 100)}%</span>
        <button type="button" onClick={() => setZoom((z) => Math.min(3, z + 0.25))}>
          Yakınlaştır
        </button>
        <button type="button" onClick={() => setZoom(1)}>
          Sığdır
        </button>
        {pageInfo && <span>{pageInfo}</span>}
      </div>

      {loading && <p>DjVu motoru yükleniyor…</p>}
      <div className="pdf-canvas-wrap">
        <canvas ref={canvasRef} className="djvu-canvas" aria-label={`${file.name} DjVu sayfası`} />
      </div>
    </section>
  )
}
