import { useEffect, useMemo, useRef } from 'react'
import type { FileInfo, ViewerRenderContext } from '../../../shared/types'
import { parseNetpbm } from './netpbmParser'

export function NetpbmViewerView({
  file,
  content,
  context
}: {
  file: FileInfo
  content: Uint8Array
  context?: ViewerRenderContext
}): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const parsed = useMemo(() => {
    try {
      return { image: parseNetpbm(content), error: null as string | null }
    } catch (cause) {
      return {
        image: null,
        error: cause instanceof Error ? cause.message : 'Netpbm görseli ayrıştırılamadı.'
      }
    }
  }, [content])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !parsed.image) return
    canvas.width = parsed.image.width
    canvas.height = parsed.image.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const imgData = new ImageData(
      new Uint8ClampedArray(parsed.image.rgba),
      parsed.image.width,
      parsed.image.height
    )
    ctx.putImageData(imgData, 0, 0)
  }, [parsed.image])

  if (parsed.error || !parsed.image) {
    return (
      <section className="file-viewer" role="alert">
        <p className="error-message">{parsed.error ?? 'Netpbm görseli okunamadı.'}</p>
        {context?.openAsHex && (
          <button type="button" onClick={context.openAsHex}>
            Hex olarak aç
          </button>
        )}
      </section>
    )
  }

  return (
    <section className="file-viewer netpbm-viewer" aria-label={`${file.name} Netpbm önizleme`}>
      <div className="rich-viewer-toolbar">
        <span>
          Biçim: <strong>{parsed.image.magic}</strong> · {parsed.image.width} ×{' '}
          {parsed.image.height} px · maxval: {parsed.image.maxVal}
        </span>
      </div>
      <div className="image-stage">
        <canvas ref={canvasRef} className="netpbm-canvas" />
      </div>
    </section>
  )
}
