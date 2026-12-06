import { useCallback, useEffect, useRef, useState } from 'react'
import type { FileInfo, OptionalComponentStatus, ViewerRenderContext } from '../../../shared/types'

export function MediaViewerView({
  file,
  context
}: {
  file: FileInfo
  context?: ViewerRenderContext
}): React.JSX.Element {
  const [failedMediaUrl, setFailedMediaUrl] = useState<string | null>(null)
  const [convertedMedia, setConvertedMedia] = useState<{
    filePath: string
    mediaUrl: string
  } | null>(null)
  const [jobId, setJobId] = useState<string | null>(null)
  const [progress, setProgress] = useState(0)
  const [isConverting, setIsConverting] = useState(false)
  const [conversionError, setConversionError] = useState<string | null>(null)
  const [mediaInfo, setMediaInfo] = useState<string[]>([])
  const [probeError, setProbeError] = useState<string | null>(null)
  const [componentLookup, setComponentLookup] = useState<{
    path: string
    status: OptionalComponentStatus | null
  } | null>(null)
  const [downloadingComponent, setDownloadingComponent] = useState(false)
  const [downloadProgress, setDownloadProgress] = useState(0)
  const [downloadError, setDownloadError] = useState<string | null>(null)
  const downloadJobId = useRef<string | null>(null)

  const isVideo = file.mimeType?.startsWith('video/') ?? false
  const convertedForCurrentFile = convertedMedia?.filePath === file.path
  const mediaUrl = convertedForCurrentFile ? convertedMedia.mediaUrl : file.mediaUrl
  const supportsNativePlayback =
    convertedForCurrentFile ||
    document.createElement(isVideo ? 'video' : 'audio').canPlayType(file.mimeType ?? '') !== ''
  const unplayable = !supportsNativePlayback || failedMediaUrl === mediaUrl
  const ffmpegComponent = componentLookup?.path === file.path ? componentLookup.status : null
  const needsFfmpegComponent = Boolean(ffmpegComponent && !ffmpegComponent.installed)

  const loadMediaInfo = useCallback(async (): Promise<string[]> => {
    const info = await window.api.getMediaInfo(file.path)
    const streamLabels = info.streams.map((stream) => {
      const dimensions = stream.width && stream.height ? ` ${stream.width}×${stream.height}` : ''
      return `${stream.type}: ${stream.codec ?? 'bilinmiyor'}${dimensions}`
    })
    const duration =
      info.durationSeconds === null
        ? 'Süre: bilinmiyor'
        : `Süre: ${info.durationSeconds.toFixed(2)} sn`
    const bitrate =
      info.bitrate === null
        ? 'Bitrate: bilinmiyor'
        : `Bitrate: ${Math.round(info.bitrate / 1000)} kb/sn`
    return [duration, bitrate, ...streamLabels]
  }, [file.path])

  useEffect(() => {
    let active = true
    void window.api
      .getComponentStatuses()
      .then((statuses) => {
        if (!active) return
        setComponentLookup({
          path: file.path,
          status: statuses.find((item) => item.id === 'ffmpeg') ?? null
        })
      })
      .catch(() => {
        if (active) setComponentLookup({ path: file.path, status: null })
      })

    void loadMediaInfo()
      .then((items) => {
        if (active) {
          setMediaInfo(items)
          setProbeError(null)
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setProbeError(error instanceof Error ? error.message : 'Medya bilgisi alınamadı.')
        }
      })
    return () => {
      active = false
    }
  }, [file.path, loadMediaInfo])

  useEffect(() => {
    return () => {
      if (downloadJobId.current) void window.api.cancelComponentInstall(downloadJobId.current)
    }
  }, [])

  useEffect(() => {
    if (!jobId) return
    return window.api.onConversionProgress((update) => {
      if (update.jobId === jobId) setProgress(update.percent)
    })
  }, [jobId])

  const convertMedia = async (): Promise<void> => {
    const newJobId = window.crypto.randomUUID()
    setJobId(newJobId)
    setProgress(0)
    setIsConverting(true)
    setConversionError(null)
    try {
      const converted = await window.api.convertMedia(file.path, newJobId)
      setConvertedMedia({ filePath: file.path, mediaUrl: converted.mediaUrl })
    } catch (error) {
      setConversionError(
        error instanceof Error ? error.message : 'Medya FFmpeg ile dönüştürülemedi.'
      )
    } finally {
      setIsConverting(false)
      setJobId(null)
    }
  }

  const startComponentDownload = async (): Promise<void> => {
    const newJobId = `component-${window.crypto.randomUUID()}`
    downloadJobId.current = newJobId
    const unsubscribe = window.api.onComponentProgress((update) => {
      if (update.jobId === newJobId) setDownloadProgress(update.percent)
    })
    setDownloadingComponent(true)
    setDownloadProgress(0)
    setDownloadError(null)
    try {
      const status = await window.api.installComponent('ffmpeg', newJobId)
      if (!status.installed) throw new Error('FFmpeg kurulumu tamamlanmadı.')
      setComponentLookup({ path: file.path, status })
      downloadJobId.current = null
      void loadMediaInfo()
        .then((items) => {
          setMediaInfo(items)
          setProbeError(null)
        })
        .catch(() => undefined)
      await convertMedia()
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

  const cancelConversion = (): void => {
    if (jobId) void window.api.cancelConversion(jobId)
  }

  const mediaProps = {
    src: mediaUrl,
    controls: true,
    preload: 'metadata' as const,
    onError: () => setFailedMediaUrl(mediaUrl ?? null),
    'data-testid': isVideo ? 'video-player' : 'audio-player'
  }

  return (
    <section className="file-viewer media-viewer">
      {isVideo ? <video {...mediaProps} /> : <audio {...mediaProps} />}
      {mediaInfo.length > 0 && (
        <ul className="media-info" aria-label="Medya bilgileri">
          {mediaInfo.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      {probeError && !needsFfmpegComponent && <p className="media-info-warning">{probeError}</p>}
      {unplayable && needsFfmpegComponent && ffmpegComponent && (
        <div className="media-conversion media-component-prompt" aria-label="FFmpeg bileşeni">
          {ffmpegComponent.configured ? (
            <>
              <p className="media-error" role="alert">
                Bu format doğrudan oynatılamıyor. FFmpeg bileşeni gerekli (~
                {Math.max(1, Math.ceil(ffmpegComponent.sizeBytes / (1024 * 1024)))} MB). İndirilsin
                mi?
              </p>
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
                <button
                  type="button"
                  onClick={() => void startComponentDownload()}
                  disabled={downloadingComponent}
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
              <p className="media-error" role="alert">
                {ffmpegComponent.name} bileşeni bu platform için yapılandırılmadı.
              </p>
              <div className="office-prompt-actions">
                <button type="button" onClick={() => context?.openAsHex?.()}>
                  Hex olarak aç
                </button>
              </div>
            </>
          )}
        </div>
      )}
      {unplayable && !needsFfmpegComponent && (
        <div className="media-conversion">
          <p className="media-error" role="alert">
            Bu format doğrudan oynatılamıyor, dönüştürme gerekir.
          </p>
          {isConverting ? (
            <div className="conversion-progress">
              <span>Dönüştürülüyor: {progress}%</span>
              <button type="button" onClick={cancelConversion}>
                İptal
              </button>
            </div>
          ) : (
            <div className="office-prompt-actions">
              <button type="button" onClick={() => void convertMedia()}>
                Dönüştürerek aç
              </button>
              {conversionError && (
                <button type="button" onClick={() => context?.openAsHex?.()}>
                  Hex olarak aç
                </button>
              )}
            </div>
          )}
          {conversionError && (
            <p className="conversion-error" role="alert">
              {conversionError}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
