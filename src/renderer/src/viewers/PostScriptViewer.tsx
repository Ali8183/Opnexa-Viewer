import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import type { FileInfo, PostScriptPreview, ViewerRenderContext } from '../../../shared/types'

const LazyPdfViewerView = lazy(() =>
  import('./PdfViewer').then((module) => ({ default: module.PdfViewerView }))
)

export function PostScriptViewerView({
  file,
  context
}: {
  file: FileInfo
  context?: ViewerRenderContext
}): React.JSX.Element {
  const [preview, setPreview] = useState<PostScriptPreview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [downloadProgress, setDownloadProgress] = useState(0)
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const activeJobId = useRef<string | null>(null)
  const downloadJobId = useRef<string | null>(null)

  const loadPostScript = useCallback(async (): Promise<void> => {
    const jobId = `ps-${window.crypto.randomUUID()}`
    activeJobId.current = jobId
    setLoading(true)
    setError(null)
    try {
      setPreview(await window.api.openPostScript(file.path, jobId))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'PostScript dosyası açılamadı.')
    } finally {
      setLoading(false)
      activeJobId.current = null
    }
  }, [file.path])

  useEffect(() => {
    let active = true
    const jobId = `ps-${window.crypto.randomUUID()}`
    activeJobId.current = jobId
    void window.api
      .openPostScript(file.path, jobId)
      .then((result) => {
        if (active) setPreview(result)
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : 'PostScript dosyası açılamadı.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
        activeJobId.current = null
      })

    return () => {
      active = false
      if (activeJobId.current === jobId) {
        activeJobId.current = null
        void window.api.cancelConversion(jobId)
      }
      if (downloadJobId.current) {
        void window.api.cancelComponentInstall(downloadJobId.current)
      }
    }
  }, [file.path])

  const startDownload = async (componentId: 'ghostscript'): Promise<void> => {
    const jobId = `component-${window.crypto.randomUUID()}`
    downloadJobId.current = jobId
    const unsubscribe = window.api.onComponentProgress((update) => {
      if (update.jobId === jobId) setDownloadProgress(update.percent)
    })
    setDownloading(true)
    setDownloadProgress(0)
    setDownloadError(null)
    try {
      const status = await window.api.installComponent(componentId, jobId)
      if (!status.installed) throw new Error('Ghostscript kurulumu tamamlanmadı.')
      downloadJobId.current = null
      await loadPostScript()
    } catch (cause) {
      setDownloadError(
        cause instanceof Error ? cause.message : 'Ghostscript bileşeni indirilemedi.'
      )
    } finally {
      unsubscribe()
      setDownloading(false)
      downloadJobId.current = null
    }
  }

  if (loading) {
    return (
      <p className="file-viewer" role="status">
        PostScript / EPS belgesi hazırlanıyor…
      </p>
    )
  }
  if (error) {
    return (
      <section className="file-viewer" role="alert">
        <p>{error}</p>
        <button type="button" onClick={() => context?.openAsHex?.()}>
          Hex olarak aç
        </button>
      </section>
    )
  }
  if (!preview) return <p className="file-viewer">PostScript önizlemesi alınamadı.</p>

  if (preview.kind === 'requires-component') {
    const sizeMb = Math.ceil(preview.component.sizeBytes / (1024 * 1024))
    return (
      <section
        className="file-viewer postscript-component-prompt"
        aria-label="Ghostscript bileşeni"
      >
        {preview.component.configured ? (
          <>
            <p>
              Bu dosya için {preview.component.name} bileşeni gerekli (~{sizeMb} MB). İndirilsin mi?
            </p>
            {downloading && (
              <div className="office-download-progress" role="status">
                <progress max={100} value={downloadProgress} />
                <span>{downloadProgress}%</span>
                <button
                  type="button"
                  onClick={() => {
                    if (downloadJobId.current) {
                      void window.api.cancelComponentInstall(downloadJobId.current)
                    }
                  }}
                >
                  İptal
                </button>
              </div>
            )}
            {downloadError && <p role="alert">{downloadError}</p>}
            <div className="office-prompt-actions">
              <button
                type="button"
                disabled={downloading}
                onClick={() => void startDownload('ghostscript')}
              >
                İndir
              </button>
              <button type="button" onClick={() => context?.openAsHex?.()}>
                Hex olarak aç
              </button>
            </div>
          </>
        ) : (
          <>
            <p>{preview.component.name} bileşeni bu platform için yapılandırılmadı.</p>
            <div className="office-prompt-actions">
              <button type="button" onClick={() => context?.openAsHex?.()}>
                Hex olarak aç
              </button>
            </div>
          </>
        )}
      </section>
    )
  }

  return (
    <Suspense
      fallback={
        <p className="file-viewer" role="status">
          PDF görüntüleyici yükleniyor…
        </p>
      }
    >
      <LazyPdfViewerView file={file} content={preview.content} />
    </Suspense>
  )
}
