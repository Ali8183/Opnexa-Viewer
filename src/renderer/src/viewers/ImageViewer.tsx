import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent, WheelEvent } from 'react'
import type {
  FileInfo,
  ImageConversionResult,
  OptionalComponentStatus,
  SaveFileResult,
  ViewerContent,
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
const RASTER_EDITABLE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp'])

function encodeImageDataToBmpBytes(imageData: ImageData): Uint8Array {
  const { width, height, data } = imageData
  const rowStride = Math.ceil((width * 3) / 4) * 4
  const pixelBytes = rowStride * height
  const buf = new Uint8Array(54 + pixelBytes)
  const view = new DataView(buf.buffer)
  buf[0] = 0x42
  buf[1] = 0x4d
  view.setUint32(2, 54 + pixelBytes, true)
  view.setUint32(10, 54, true)
  view.setUint32(14, 40, true)
  view.setInt32(18, width, true)
  view.setInt32(22, height, true)
  view.setUint16(26, 1, true)
  view.setUint16(28, 24, true)
  view.setUint32(34, pixelBytes, true)
  for (let y = 0; y < height; y += 1) {
    const srcRow = (height - 1 - y) * width * 4
    const dstRow = 54 + y * rowStride
    for (let x = 0; x < width; x += 1) {
      const s = srcRow + x * 4
      const d = dstRow + x * 3
      buf[d] = data[s + 2]
      buf[d + 1] = data[s + 1]
      buf[d + 2] = data[s]
    }
  }
  return buf
}

async function renderEditedImageBytes(params: {
  imgElement: HTMLImageElement
  naturalWidth: number
  naturalHeight: number
  rotation: number
  flipH: boolean
  flipV: boolean
  brightness: number
  contrast: number
  saturation: number
  grayscale: boolean
  targetWidth: number
  targetHeight: number
  targetExtension: string
}): Promise<Uint8Array> {
  const swapAxes = params.rotation === 90 || params.rotation === 270
  const outWidth = Math.max(1, Math.min(16384, params.targetWidth))
  const outHeight = Math.max(1, Math.min(16384, params.targetHeight))
  const canvas = document.createElement('canvas')
  canvas.width = outWidth
  canvas.height = outHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2B görsel bağlamı oluşturulamadı.')

  ctx.filter = [
    `brightness(${params.brightness}%)`,
    `contrast(${params.contrast}%)`,
    `saturate(${params.saturation}%)`,
    params.grayscale ? 'grayscale(100%)' : 'grayscale(0%)'
  ].join(' ')
  ctx.translate(outWidth / 2, outHeight / 2)
  ctx.rotate((params.rotation * Math.PI) / 180)
  ctx.scale(params.flipH ? -1 : 1, params.flipV ? -1 : 1)
  const drawW = swapAxes ? outHeight : outWidth
  const drawH = swapAxes ? outWidth : outHeight
  ctx.drawImage(params.imgElement, -drawW / 2, -drawH / 2, drawW, drawH)

  const ext = params.targetExtension.toLowerCase()
  if (ext === 'bmp') {
    const imgData = ctx.getImageData(0, 0, outWidth, outHeight)
    return encodeImageDataToBmpBytes(imgData)
  }

  const mime =
    ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : 'image/png'
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.92))
  if (!blob) throw new Error('Düzenlenmiş görsel kodlanamadı.')
  return new Uint8Array(await blob.arrayBuffer())
}

export function ImageViewerView({
  file,
  content,
  pageCount = 1,
  pageIndex = 0,
  initialScale,
  onScaleChange,
  onPageChange,
  onDirtyChange,
  onFileSaved
}: {
  file: FileInfo
  content: Uint8Array
  pageCount?: number
  pageIndex?: number
  initialScale?: number
  onScaleChange?: (scale: number) => void
  onPageChange?: (pageIndex: number) => void
  onDirtyChange?: (dirty: boolean) => void
  onFileSaved?: (result: SaveFileResult, updatedContent?: ViewerContent) => void
}): React.JSX.Element {
  const viewport = useRef<HTMLDivElement>(null)
  const image = useRef<HTMLImageElement>(null)
  const dragStart = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const [currentBytes, setCurrentBytes] = useState<Uint8Array>(content)
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null)
  const [scale, setScale] = useState(initialScale ?? 1)
  const [editing, setEditing] = useState(false)
  const [rotation, setRotation] = useState(0)
  const [flipH, setFlipH] = useState(false)
  const [flipV, setFlipV] = useState(false)
  const [brightness, setBrightness] = useState(100)
  const [contrast, setContrast] = useState(100)
  const [saturation, setSaturation] = useState(100)
  const [grayscale, setGrayscale] = useState(false)
  const [resizeWidth, setResizeWidth] = useState<string>('')
  const [resizeHeight, setResizeHeight] = useState<string>('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savedFeedback, setSavedFeedback] = useState(false)
  const onScaleChangeRef = useRef(onScaleChange)

  const canEdit =
    pageCount === 1 &&
    RASTER_EDITABLE_EXTS.has(file.extension.toLowerCase()) &&
    typeof window !== 'undefined' &&
    Boolean(window.api?.saveBinaryFile)

  const resetTransforms = useCallback((): void => {
    setRotation(0)
    setFlipH(false)
    setFlipV(false)
    setBrightness(100)
    setContrast(100)
    setSaturation(100)
    setGrayscale(false)
    setResizeWidth('')
    setResizeHeight('')
  }, [])

  const dirty =
    rotation !== 0 ||
    flipH ||
    flipV ||
    brightness !== 100 ||
    contrast !== 100 ||
    saturation !== 100 ||
    grayscale ||
    resizeWidth !== '' ||
    resizeHeight !== ''

  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  useEffect(() => {
    onScaleChangeRef.current = onScaleChange
  }, [onScaleChange])

  useEffect(() => {
    onScaleChangeRef.current?.(scale)
  }, [scale])

  const source = useMemo(() => {
    const bytes = new Uint8Array(currentBytes)
    return URL.createObjectURL(
      new Blob([bytes], { type: file.mimeType ?? 'application/octet-stream' })
    )
  }, [currentBytes, file.mimeType])

  useEffect(() => () => URL.revokeObjectURL(source), [source])

  const performSave = useCallback(
    async (targetPath?: string): Promise<void> => {
      if (saving || !image.current || !dimensions) return
      setSaving(true)
      setSaveError(null)
      setSavedFeedback(false)
      try {
        const destination = targetPath ?? file.path
        const swapAxes = rotation === 90 || rotation === 270
        const defaultW = swapAxes ? dimensions.height : dimensions.width
        const defaultH = swapAxes ? dimensions.width : dimensions.height
        const targetW = resizeWidth ? Number.parseInt(resizeWidth, 10) || defaultW : defaultW
        const targetH = resizeHeight ? Number.parseInt(resizeHeight, 10) || defaultH : defaultH
        const targetExt = destination.split('.').pop()?.toLowerCase() ?? file.extension
        const bytes = await renderEditedImageBytes({
          imgElement: image.current,
          naturalWidth: dimensions.width,
          naturalHeight: dimensions.height,
          rotation,
          flipH,
          flipV,
          brightness,
          contrast,
          saturation,
          grayscale,
          targetWidth: targetW,
          targetHeight: targetH,
          targetExtension: targetExt
        })
        const result = await window.api.saveBinaryFile(destination, bytes)
        if (destination === file.path) {
          setCurrentBytes(bytes)
          resetTransforms()
          setSavedFeedback(true)
          onDirtyChange?.(false)
        }
        onFileSaved?.(result, destination === file.path ? bytes : undefined)
      } catch (cause) {
        setSaveError(cause instanceof Error ? cause.message : 'Görsel kaydedilemedi.')
      } finally {
        setSaving(false)
      }
    },
    [
      brightness,
      contrast,
      dimensions,
      file.extension,
      file.path,
      flipH,
      flipV,
      grayscale,
      onDirtyChange,
      onFileSaved,
      resetTransforms,
      resizeHeight,
      resizeWidth,
      rotation,
      saturation,
      saving
    ]
  )

  const handleSaveAs = useCallback(async (): Promise<void> => {
    const picked = await window.api.pickSaveAsPath(file.path, file.extension)
    if (picked.canceled || !picked.filePath) return
    await performSave(picked.filePath)
  }, [file.extension, file.path, performSave])

  useEffect(() => {
    const onSaveEvent = (event: Event): void => {
      const detail = (event as CustomEvent<{ path?: string }>).detail
      if (detail?.path === file.path && dirty && canEdit) {
        void performSave()
      }
    }
    window.addEventListener('opnexa:save-active', onSaveEvent)
    return () => window.removeEventListener('opnexa:save-active', onSaveEvent)
  }, [canEdit, dirty, file.path, performSave])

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
        {canEdit && (
          <button
            type="button"
            data-testid="toggle-edit-btn"
            aria-pressed={editing}
            onClick={() => {
              setEditing((prev) => !prev)
              setSavedFeedback(false)
            }}
          >
            {editing ? 'Salt Okunur' : 'Düzenle'}
          </button>
        )}
        {savedFeedback && (
          <span className="editor-status-text is-saved" data-testid="save-success-status">
            Kaydedildi
          </span>
        )}
        {saveError && (
          <span className="editor-status-text is-invalid" role="alert">
            {saveError}
          </span>
        )}
      </div>
      {canEdit && editing && (
        <div className="image-edit-bar" data-testid="image-edit-bar">
          <button
            type="button"
            data-testid="image-rotate-left"
            onClick={() => setRotation((r) => (r + 270) % 360)}
          >
            ↺ 90° Sol
          </button>
          <button
            type="button"
            data-testid="image-rotate-right"
            onClick={() => setRotation((r) => (r + 90) % 360)}
          >
            ↻ 90° Sağ
          </button>
          <button type="button" data-testid="image-flip-h" onClick={() => setFlipH((v) => !v)}>
            ⇄ Yatay
          </button>
          <button type="button" data-testid="image-flip-v" onClick={() => setFlipV((v) => !v)}>
            ⇅ Dikey
          </button>
          <label>
            Parlaklık ({brightness}%)
            <input
              type="range"
              min={50}
              max={150}
              value={brightness}
              onChange={(e) => setBrightness(Number(e.target.value))}
            />
          </label>
          <label>
            Kontrast ({contrast}%)
            <input
              type="range"
              min={50}
              max={150}
              value={contrast}
              onChange={(e) => setContrast(Number(e.target.value))}
            />
          </label>
          <label>
            Doygunluk ({saturation}%)
            <input
              type="range"
              min={0}
              max={200}
              value={saturation}
              onChange={(e) => setSaturation(Number(e.target.value))}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={grayscale}
              onChange={(e) => setGrayscale(e.target.checked)}
            />
            Gri Ton
          </label>
          <label>
            G×Y:
            <input
              type="number"
              min={1}
              max={16384}
              placeholder={String(dimensions?.width ?? '')}
              style={{ width: 64 }}
              value={resizeWidth}
              onChange={(e) => setResizeWidth(e.target.value)}
            />
            ×
            <input
              type="number"
              min={1}
              max={16384}
              placeholder={String(dimensions?.height ?? '')}
              style={{ width: 64 }}
              value={resizeHeight}
              onChange={(e) => setResizeHeight(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="primary-btn"
            data-testid="save-file-btn"
            disabled={!dirty || saving || !dimensions}
            onClick={() => void performSave()}
          >
            {saving ? 'Kaydediliyor…' : 'Kaydet'}
          </button>
          <button
            type="button"
            data-testid="save-as-btn"
            disabled={saving || !dimensions}
            onClick={() => void handleSaveAs()}
          >
            Farklı Kaydet
          </button>
          <button
            type="button"
            data-testid="revert-file-btn"
            disabled={!dirty || saving}
            onClick={() => {
              resetTransforms()
              setSavedFeedback(false)
            }}
          >
            Sıfırla
          </button>
        </div>
      )}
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
                ? {
                    width: dimensions.width * scale,
                    height: dimensions.height * scale,
                    transform: dirty
                      ? `rotate(${rotation}deg) scale(${flipH ? -1 : 1}, ${flipV ? -1 : 1})`
                      : undefined,
                    filter: dirty
                      ? `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)${grayscale ? ' grayscale(100%)' : ''}`
                      : undefined
                  }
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
