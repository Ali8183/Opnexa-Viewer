import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent, WheelEvent } from 'react'
import type { FileInfo } from '../../../shared/types'

export function ImageViewerView({
  file,
  content
}: {
  file: FileInfo
  content: Uint8Array
}): React.JSX.Element {
  const viewport = useRef<HTMLDivElement>(null)
  const image = useRef<HTMLImageElement>(null)
  const dragStart = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null)
  const [scale, setScale] = useState(1)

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
              if (viewport.current && width > 0 && height > 0) {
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

export function ImageConversionViewer({ file }: { file: FileInfo }): React.JSX.Element {
  const [convertedContent, setConvertedContent] = useState<Uint8Array | null>(null)
  const [conversionError, setConversionError] = useState<string | null>(null)
  const [jobId, setJobId] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const [isConverting, setIsConverting] = useState(false)

  useEffect(() => {
    if (!jobId) return
    return window.api.onConversionProgress((update) => {
      if (update.jobId === jobId) setProgress(update.percent)
    })
  }, [jobId])

  const convertImage = async (): Promise<void> => {
    const newJobId = window.crypto.randomUUID()
    setJobId(newJobId)
    setProgress(0)
    setIsConverting(true)
    setConversionError(null)
    try {
      setConvertedContent(await window.api.convertImage(file.path, newJobId))
    } catch (error) {
      setConversionError(error instanceof Error ? error.message : 'Görsel dönüştürülemedi.')
    } finally {
      setIsConverting(false)
      setJobId(null)
    }
  }

  const cancelConversion = (): void => {
    if (jobId) void window.api.cancelConversion(jobId)
  }

  if (convertedContent) {
    return <ImageViewerView file={{ ...file, mimeType: 'image/png' }} content={convertedContent} />
  }

  return (
    <section className="file-viewer image-conversion-viewer">
      <p>Bu görsel biçimi doğrudan açılamıyor. FFmpeg ile PNG’ye dönüştürmeyi deneyin.</p>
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
        <button type="button" onClick={() => void convertImage()}>
          PNG’ye dönüştür
        </button>
      )}
    </section>
  )
}
