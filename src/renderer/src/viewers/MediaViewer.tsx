import { useEffect, useState } from 'react'
import type { FileInfo } from '../../../shared/types'

export function MediaViewerView({ file }: { file: FileInfo }): React.JSX.Element {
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
  const isVideo = file.mimeType?.startsWith('video/') ?? false
  const convertedForCurrentFile = convertedMedia?.filePath === file.path
  const mediaUrl = convertedForCurrentFile ? convertedMedia.mediaUrl : file.mediaUrl
  const supportsNativePlayback =
    convertedForCurrentFile ||
    document.createElement(isVideo ? 'video' : 'audio').canPlayType(file.mimeType ?? '') !== ''
  const unplayable = !supportsNativePlayback || failedMediaUrl === mediaUrl

  useEffect(() => {
    let active = true
    void window.api
      .getMediaInfo(file.path)
      .then((info) => {
        if (!active) return
        const streamLabels = info.streams.map((stream) => {
          const dimensions =
            stream.width && stream.height ? ` ${stream.width}×${stream.height}` : ''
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
        setMediaInfo([duration, bitrate, ...streamLabels])
      })
      .catch((error: unknown) => {
        if (active) {
          setProbeError(error instanceof Error ? error.message : 'Medya bilgisi alınamadı.')
        }
      })
    return () => {
      active = false
    }
  }, [file.path])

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
      {probeError && <p className="media-info-warning">{probeError}</p>}
      {unplayable && (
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
            <button type="button" onClick={() => void convertMedia()}>
              Dönüştürerek aç
            </button>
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
