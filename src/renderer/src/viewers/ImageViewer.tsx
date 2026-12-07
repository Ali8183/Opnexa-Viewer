import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent, WheelEvent } from 'react'
import type {
  FileInfo,
  ImageConversionResult,
  OptionalComponentStatus,
  ViewerRenderContext
} from '../../../shared/types'

const rawImageExtensions = new Set([
  'arw',
  'cr2',
  'cr3',
  'dng',
  'nef',
  'nrw',
  'orf',
  'pef',
  'raf',
  'rw2',
  'sr2',
  'srf',
  'srw'
])
const ffmpegSupportedExtensions = new Set(['tif', 'tiff', 'psd', 'exr'])
const ghostscriptUnsupportedExtensions = new Set(['eps', 'ai'])

export function ImageViewerView({
  file,
  content,
  pageCount = 1,
  pageIndex = 0,
  initialScale,
  onScaleChange,
  onPageChange
}: {
  file: FileInfo
  content: Uint8Array
  pageCount?: number
  pageIndex?: number
  initialScale?: number
  onScaleChange?: (scale: number) => void
  onPageChange?: (pageIndex: number) => void
}): React.JSX.Element {
  const viewport = useRef<HTMLDivElement>(null)
  const image = useRef<HTMLImageElement>(null)
  const dragStart = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null)
  const [scale, setScale] = useState(initialScale ?? 1)
  const onScaleChangeRef = useRef(onScaleChange)

  useEffect(() => {
    onScaleChangeRef.current = onScaleChange
  }, [onScaleChange])

  useEffect(() => {
    onScaleChangeRef.current?.(scale)
  }, [scale])

  const source = useMemo(() => {
    const bytes = new Uint8Array(content)
    return URL.createObjectURL(
      new Blob([bytes], { type: file.mimeType ?? 'application/octet-stream' })
    )
  }, [content, file.mimeType])

  useEffect(() => () => URL.revokeObjectURL(source), [source])

  const fitImage = (): void => {
    if (!viewport.current || !image.current || !dimensions) return
    const horizontalScale = (viewport.current.clientWidth - 32) / dimensions.width
    const verticalScale = (viewport.current.clientHeight - 32) / dimensions.height
    setScale(Math.min(horizontalScale, verticalScale, 10))
    viewport.current.scrollLeft = 0
    viewport.current.scrollTop = 0
  }

  const handleWheel = (event: WheelEvent<HTMLDivElement>): void => {
    setScale((current) => Math.min(10, Math.max(0.1, current * (event.deltaY < 0 ? 1.1 : 0.9))))
  }

  const startPan = (event: PointerEvent<HTMLDivElement>): void => {
    if (!viewport.current) return
    dragStart.current = {
      x: event.clientX,
      y: event.clientY,
      left: viewport.current.scrollLeft,
      top: viewport.current.scrollTop
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const pan = (event: PointerEvent<HTMLDivElement>): void => {
    if (!viewport.current || !dragStart.current) return
    viewport.current.scrollLeft = dragStart.current.left - (event.clientX - dragStart.current.x)
    viewport.current.scrollTop = dragStart.current.top - (event.clientY - dragStart.current.y)
  }

  return (
    <section className="file-viewer image-viewer">
      <div className="image-toolbar">
        <button type="button" onClick={fitImage}>
          Sığdır
        </button>
        {pageCount > 1 && (
          <>
            <button
              type="button"
              aria-label="Önceki sayfa"
              disabled={pageIndex <= 0}
              onClick={() => onPageChange?.(pageIndex - 1)}
            >
              Önceki
            </button>
            <span>
              Sayfa {pageIndex + 1}/{pageCount}
            </span>
            <button
              type="button"
              aria-label="Sonraki sayfa"
              disabled={pageIndex >= pageCount - 1}
              onClick={() => onPageChange?.(pageIndex + 1)}
            >
              Sonraki
            </button>
          </>
        )}
        <span>
          {dimensions ? `${dimensions.width} × ${dimensions.height} px` : 'Boyut okunuyor…'}
        </span>
        <span>{Math.round(scale * 100)}%</span>
      </div>
      <div
        className="image-viewport"
        ref={viewport}
        onWheel={handleWheel}
        onPointerDown={startPan}
        onPointerMove={pan}
        onPointerUp={() => {
          dragStart.current = null
        }}
        onPointerCancel={() => {
          dragStart.current = null
        }}
      >
        {source && (
          <img
            ref={image}
            src={source}
            alt={file.name}
            draggable={false}
            onLoad={(event) => {
              const width = event.currentTarget.naturalWidth
              const height = event.currentTarget.naturalHeight
              setDimensions({ width, height })
              if (viewport.current && width > 0 && height > 0 && initialScale === undefined) {
                setScale(
                  Math.min(
                    (viewport.current.clientWidth - 32) / width,
                    (viewport.current.clientHeight - 32) / height,
                    10
                  )
                )
              }
            }}
            onError={() => setDimensions(null)}
            style={
              dimensions
                ? { width: dimensions.width * scale, height: dimensions.height * scale }
                : undefined
            }
          />
        )}
      </div>
    </section>
  )
}

export function ImageConversionViewer({
  file,
  context,
  onFileInfoChange
}: {
  file: FileInfo
  context?: ViewerRenderContext
  onFileInfoChange?: (changes: Partial<FileInfo>) => void
}): React.JSX.Element {
  const [convertedContent, setConvertedContent] = useState<Uint8Array | null>(null)
  const [conversionError, setConversionError] = useState<string | null>(null)
  const [jobId, setJobId] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const [isConverting, setIsConverting] = useState(false)
  const [pageCount, setPageCount] = useState(1)
  const [pageIndex, setPageIndex] = useState(0)
  const [mimeType, setMimeType] = useState<ImageConversionResult['mimeType']>('image/png')
  const [componentLookup, setComponentLookup] = useState<{
    path: string
    magick: OptionalComponentStatus | null
    ffmpeg: OptionalComponentStatus | null
  } | null>(null)
  const [downloadingComponent, setDownloadingComponent] = useState(false)
  const [downloadProgress, setDownloadProgress] = useState(0)
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const downloadJobId = useRef<string | null>(null)
  const extension = file.extension.toLowerCase()
  const isRaw = rawImageExtensions.has(extension)
  const hasFfmpegFallback = ffmpegSupportedExtensions.has(extension)
  const isGhostscriptFormat = ghostscriptUnsupportedExtensions.has(extension)
  const requiresComponentCheck = !isRaw && !isGhostscriptFormat
  const checkingComponent = requiresComponentCheck && componentLookup?.path !== file.path
  const magickComponent =
    requiresComponentCheck && componentLookup?.path === file.path ? componentLookup.magick : null
  const ffmpegComponent =
    requiresComponentCheck && componentLookup?.path === file.path ? componentLookup.ffmpeg : null

  useEffect(() => {
    if (!jobId) return
    return window.api.onConversionProgress((update) => {
      if (update.jobId === jobId) setProgress(update.percent)
    })
  }, [jobId])

  useEffect(() => {
    return () => {
      if (downloadJobId.current) void window.api.cancelComponentInstall(downloadJobId.current)
    }
  }, [])

  const convertImage = useCallback(
    async (targetPage = 0): Promise<void> => {
      const newJobId = window.crypto.randomUUID()
      setJobId(newJobId)
      setProgress(0)
      setIsConverting(true)
      setConversionError(null)
      try {
        const result = await window.api.convertImage(file.path, targetPage, newJobId)
        setConvertedContent(result.content)
        setPageCount(result.pageCount)
        setPageIndex(result.pageIndex)
        setMimeType(result.mimeType)
        onFileInfoChange?.({ previewSource: result.previewSource })
      } catch (error) {
        setConversionError(error instanceof Error ? error.message : 'Görsel dönüştürülemedi.')
      } finally {
        setIsConverting(false)
        setJobId(null)
      }
    },
    [file.path, onFileInfoChange]
  )

  useEffect(() => {
    if (!requiresComponentCheck) return
    let active = true
    void window.api
      .getComponentStatuses()
      .then((statuses) => {
        if (!active) return
        setComponentLookup({
          path: file.path,
          magick: statuses.find((item) => item.id === 'imagemagick') ?? null,
          ffmpeg: statuses.find((item) => item.id === 'ffmpeg') ?? null
        })
      })
      .catch(() => {
        if (active) setComponentLookup({ path: file.path, magick: null, ffmpeg: null })
      })
    return () => {
      active = false
    }
  }, [file.path, requiresComponentCheck])

  useEffect(() => {
    if (!isRaw) return
    let active = true
    queueMicrotask(() => {
      if (active) void convertImage(0)
    })
    return () => {
      active = false
    }
  }, [convertImage, isRaw])

  const cancelConversion = (): void => {
    if (jobId) void window.api.cancelConversion(jobId)
  }

  const startComponentDownload = async (componentId: 'imagemagick' | 'ffmpeg'): Promise<void> => {
    const newJobId = `component-${window.crypto.randomUUID()}`
    downloadJobId.current = newJobId
    const unsubscribe = window.api.onComponentProgress((update) => {
      if (update.jobId === newJobId) setDownloadProgress(update.percent)
    })
    setDownloadingComponent(true)
    setDownloadProgress(0)
    setDownloadError(null)
    try {
      const status = await window.api.installComponent(componentId, newJobId)
      if (!status.installed) throw new Error(`${status.name} kurulumu tamamlanmadı.`)
      setComponentLookup((current) =>
        current && current.path === file.path
          ? {
              ...current,
              ...(componentId === 'imagemagick' ? { magick: status } : { ffmpeg: status })
            }
          : current
      )
      downloadJobId.current = null
      await convertImage(pageIndex)
    } catch (cause) {
      setDownloadError(
        cause instanceof Error ? cause.message : 'Bileşen indirilirken bilinmeyen bir hata oluştu.'
      )
    } finally {
      unsubscribe()
      setDownloadingComponent(false)
      downloadJobId.current = null
    }
  }

  const cancelComponentDownload = (): void => {
    if (downloadJobId.current) void window.api.cancelComponentInstall(downloadJobId.current)
  }

  if (convertedContent) {
    return (
      <ImageViewerView
        file={{ ...file, mimeType }}
        content={convertedContent}
        pageCount={pageCount}
        pageIndex={pageIndex}
        onPageChange={(targetPage) => void convertImage(targetPage)}
      />
    )
  }

  if (requiresComponentCheck && checkingComponent) {
    return (
      <section className="file-viewer image-conversion-viewer">
        <p role="status">Görsel bileşeni kontrol ediliyor…</p>
      </section>
    )
  }

  const preferredMissingComponent = hasFfmpegFallback
    ? magickComponent?.installed || ffmpegComponent?.installed
      ? null
      : (ffmpegComponent ?? magickComponent)
    : magickComponent && !magickComponent.installed
      ? magickComponent
      : null

  if (preferredMissingComponent) {
    const sizeMb = Math.max(1, Math.ceil(preferredMissingComponent.sizeBytes / (1024 * 1024)))
    const canInstallMagickAsAlternative =
      hasFfmpegFallback &&
      magickComponent &&
      !magickComponent.installed &&
      magickComponent.configured
    return (
      <section
        className="file-viewer image-conversion-viewer image-component-prompt"
        aria-label={`${preferredMissingComponent.name} bileşeni`}
      >
        {preferredMissingComponent.configured ? (
          <p>
            Bu dosya için {preferredMissingComponent.name} bileşeni gerekli (~{sizeMb} MB).
            İndirilsin mi?
          </p>
        ) : (
          <p>{preferredMissingComponent.name} bileşeni bu platform için yapılandırılmadı.</p>
        )}
        {downloadingComponent && (
          <div className="office-download-progress" role="status">
            <progress max={100} value={downloadProgress} />
            <span>{downloadProgress}%</span>
            <button type="button" onClick={cancelComponentDownload}>
              İptal
            </button>
          </div>
        )}
        {downloadError && (
          <p className="conversion-error" role="alert">
            {downloadError}
          </p>
        )}
        <div className="office-prompt-actions">
          {preferredMissingComponent.configured && (
            <button
              type="button"
              onClick={() =>
                void startComponentDownload(
                  preferredMissingComponent.id as 'imagemagick' | 'ffmpeg'
                )
              }
              disabled={downloadingComponent}
            >
              İndir
            </button>
          )}
          {canInstallMagickAsAlternative && preferredMissingComponent.id !== 'imagemagick' && (
            <button
              type="button"
              onClick={() => void startComponentDownload('imagemagick')}
              disabled={downloadingComponent}
            >
              ImageMagick İndir
            </button>
          )}
          <button type="button" onClick={() => context?.openAsHex?.()}>
            Hex olarak aç
          </button>
        </div>
      </section>
    )
  }

  return (
    <section className="file-viewer image-conversion-viewer">
      <p>
        {isRaw
          ? 'RAW dosyasındaki gömülü JPEG önizlemesi aranıyor.'
          : hasFfmpegFallback && !magickComponent?.installed
            ? 'Bu görsel biçimi doğrudan açılamıyor. FFmpeg veya ImageMagick ile PNG’ye dönüştürmeyi deneyin.'
            : 'Bu görsel biçimi doğrudan açılamıyor. ImageMagick ile PNG’ye dönüştürmeyi deneyin.'}
      </p>
      {conversionError && (
        <p className="conversion-error" role="alert">
          {conversionError}
        </p>
      )}
      {isConverting ? (
        <div className="conversion-progress">
          <span>Dönüştürülüyor: {progress}%</span>
          <button type="button" onClick={cancelConversion}>
            İptal
          </button>
        </div>
      ) : (
        <div className="office-prompt-actions">
          <button type="button" onClick={() => void convertImage(pageIndex)}>
            PNG’ye dönüştür
          </button>
          {conversionError && (
            <button type="button" onClick={() => context?.openAsHex?.()}>
              Hex olarak aç
            </button>
          )}
        </div>
      )}
    </section>
  )
}
