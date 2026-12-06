import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import type { IDxf, IEntity } from 'dxf-parser'
import type { CadDocument, FileInfo } from '../../../shared/types'

const LazyStepMeshPreview = lazy(() => import('./StepMeshPreview'))

interface Bounds2D {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

function expandBounds(bounds: Bounds2D | null, x: number, y: number): Bounds2D {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return bounds ?? { minX: 0, minY: 0, maxX: 1, maxY: 1 }
  }
  if (!bounds) return { minX: x, minY: y, maxX: x, maxY: y }
  return {
    minX: Math.min(bounds.minX, x),
    minY: Math.min(bounds.minY, y),
    maxX: Math.max(bounds.maxX, x),
    maxY: Math.max(bounds.maxY, y)
  }
}

function collectDxfBoundsAndLayers(dxf: IDxf): {
  bounds: Bounds2D
  layers: string[]
  entityCount: number
} {
  const layerSet = new Set<string>(Object.keys(dxf.tables?.layer?.layers ?? {}))
  let bounds: Bounds2D | null = null

  for (const entity of dxf.entities ?? []) {
    layerSet.add(entity.layer || '0')
    const rec = entity as unknown as Record<string, unknown>
    if (Array.isArray(rec.vertices)) {
      for (const v of rec.vertices as Array<{ x: number; y: number }>) {
        bounds = expandBounds(bounds, v.x, v.y)
      }
    }
    if (rec.center && typeof rec.center === 'object') {
      const c = rec.center as { x: number; y: number }
      const r = typeof rec.radius === 'number' ? rec.radius : 0
      bounds = expandBounds(bounds, c.x - r, c.y - r)
      bounds = expandBounds(bounds, c.x + r, c.y + r)
    }
    if (rec.startPoint && typeof rec.startPoint === 'object') {
      const p = rec.startPoint as { x: number; y: number }
      bounds = expandBounds(bounds, p.x, p.y)
    }
    if (rec.position && typeof rec.position === 'object') {
      const p = rec.position as { x: number; y: number }
      bounds = expandBounds(bounds, p.x, p.y)
    }
  }

  return {
    bounds: bounds ?? { minX: 0, minY: 0, maxX: 100, maxY: 100 },
    layers: Array.from(layerSet).sort(),
    entityCount: dxf.entities?.length ?? 0
  }
}

function DxfViewerCanvas({ file, dxf }: { file: FileInfo; dxf: IDxf }): React.JSX.Element {
  const { bounds, layers, entityCount } = useMemo(() => collectDxfBoundsAndLayers(dxf), [dxf])
  const [hiddenLayers, setHiddenLayers] = useState<Set<string>>(() => new Set())
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 })
  const draggingRef = useRef<{ x: number; y: number } | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const widthSpan = Math.max(1e-6, bounds.maxX - bounds.minX)
  const heightSpan = Math.max(1e-6, bounds.maxY - bounds.minY)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const w = canvas.width
    const h = canvas.height
    ctx.fillStyle = '#12151b'
    ctx.fillRect(0, 0, w, h)

    const pad = 28
    const baseScale = Math.min((w - pad * 2) / widthSpan, (h - pad * 2) / heightSpan)
    const scale = baseScale * zoom
    const centerX = (bounds.minX + bounds.maxX) / 2
    const centerY = (bounds.minY + bounds.maxY) / 2

    const toScreenX = (wx: number): number => w / 2 + (wx - centerX) * scale + pan.x
    const toScreenY = (wy: number): number => h / 2 - (wy - centerY) * scale + pan.y

    ctx.lineWidth = 1.5
    ctx.font = '12px sans-serif'

    const drawEntity = (entity: IEntity): void => {
      const layer = entity.layer || '0'
      if (hiddenLayers.has(layer)) return

      const rec = entity as unknown as Record<string, unknown>
      ctx.strokeStyle = '#6bc5ff'
      ctx.fillStyle = '#e5eef8'

      if (entity.type === 'LINE' && Array.isArray(rec.vertices) && rec.vertices.length >= 2) {
        const [a, b] = rec.vertices as Array<{ x: number; y: number }>
        ctx.beginPath()
        ctx.moveTo(toScreenX(a.x), toScreenY(a.y))
        ctx.lineTo(toScreenX(b.x), toScreenY(b.y))
        ctx.stroke()
      } else if (
        (entity.type === 'LWPOLYLINE' || entity.type === 'POLYLINE') &&
        Array.isArray(rec.vertices) &&
        rec.vertices.length >= 2
      ) {
        const verts = rec.vertices as Array<{ x: number; y: number }>
        ctx.beginPath()
        ctx.moveTo(toScreenX(verts[0].x), toScreenY(verts[0].y))
        for (let i = 1; i < verts.length; i += 1) {
          ctx.lineTo(toScreenX(verts[i].x), toScreenY(verts[i].y))
        }
        if (rec.shape) ctx.closePath()
        ctx.stroke()
      } else if (entity.type === 'CIRCLE' && rec.center && typeof rec.radius === 'number') {
        const c = rec.center as { x: number; y: number }
        ctx.beginPath()
        ctx.arc(toScreenX(c.x), toScreenY(c.y), Math.max(0.5, rec.radius * scale), 0, Math.PI * 2)
        ctx.stroke()
      } else if (entity.type === 'ARC' && rec.center && typeof rec.radius === 'number') {
        const c = rec.center as { x: number; y: number }
        const startAngle = typeof rec.startAngle === 'number' ? rec.startAngle : 0
        const endAngle = typeof rec.endAngle === 'number' ? rec.endAngle : Math.PI
        ctx.beginPath()
        ctx.arc(
          toScreenX(c.x),
          toScreenY(c.y),
          Math.max(0.5, rec.radius * scale),
          -endAngle,
          -startAngle
        )
        ctx.stroke()
      } else if (
        (entity.type === 'TEXT' || entity.type === 'MTEXT') &&
        typeof rec.text === 'string'
      ) {
        const pos = (rec.startPoint ?? rec.position) as { x: number; y: number } | undefined
        if (pos) {
          ctx.fillText(rec.text.slice(0, 120), toScreenX(pos.x), toScreenY(pos.y))
        }
      }
    }

    for (const entity of dxf.entities) {
      drawEntity(entity)
    }
  }, [dxf, bounds, widthSpan, heightSpan, hiddenLayers, zoom, pan])

  const toggleLayer = (layer: string): void => {
    setHiddenLayers((prev) => {
      const next = new Set(prev)
      if (next.has(layer)) next.delete(layer)
      else next.add(layer)
      return next
    })
  }

  return (
    <section className="file-viewer cad-viewer" aria-label={`${file.name} DXF 2B CAD görünümü`}>
      <div className="analysis-toolbar">
        <button type="button" onClick={() => setZoom((z) => Math.min(20, z * 1.25))}>
          Yakınlaştır
        </button>
        <button type="button" onClick={() => setZoom((z) => Math.max(0.1, z / 1.25))}>
          Uzaklaştır
        </button>
        <button
          type="button"
          onClick={() => {
            setZoom(1)
            setPan({ x: 0, y: 0 })
          }}
        >
          Sığdır
        </button>
        <span>Varlıklar: {entityCount}</span>
        <span>
          Sınır Kutusu: ({bounds.minX.toFixed(1)}, {bounds.minY.toFixed(1)}) → (
          {bounds.maxX.toFixed(1)}, {bounds.maxY.toFixed(1)})
        </span>
      </div>

      <div className="cad-layout">
        <aside className="cad-layers" aria-label="DXF Katmanları">
          <h3>Katmanlar ({layers.length})</h3>
          <ul>
            {layers.map((layer) => (
              <li key={layer}>
                <label>
                  <input
                    type="checkbox"
                    checked={!hiddenLayers.has(layer)}
                    onChange={() => toggleLayer(layer)}
                  />
                  {layer}
                </label>
              </li>
            ))}
          </ul>
        </aside>

        <canvas
          ref={canvasRef}
          width={800}
          height={500}
          className="cad-canvas"
          aria-label="DXF 2B çizim alanı"
          onWheel={(event) => {
            event.preventDefault()
            setZoom((z) => Math.min(20, Math.max(0.1, z * (event.deltaY < 0 ? 1.15 : 0.87))))
          }}
          onMouseDown={(event) => {
            draggingRef.current = { x: event.clientX, y: event.clientY }
          }}
          onMouseMove={(event) => {
            if (!draggingRef.current) return
            const dx = event.clientX - draggingRef.current.x
            const dy = event.clientY - draggingRef.current.y
            draggingRef.current = { x: event.clientX, y: event.clientY }
            setPan((prev) => ({ x: prev.x + dx, y: prev.y + dy }))
          }}
          onMouseUp={() => {
            draggingRef.current = null
          }}
          onMouseLeave={() => {
            draggingRef.current = null
          }}
        />
      </div>
    </section>
  )
}

export function CadViewerView({
  file,
  content
}: {
  file: FileInfo
  content: CadDocument
}): React.JSX.Element {
  if (content.kind === 'cad-dxf') {
    return <DxfViewerCanvas file={file} dxf={content.dxf as IDxf} />
  }

  const showMeshPreview =
    content.format === 'STEP' || content.format === 'IGES' || content.format === 'BREP'

  return (
    <section className="file-viewer cad-viewer" aria-label={`${file.name} CAD başlık görünümü`}>
      {content.notice && (
        <p className="truncated-warning" role="status">
          {content.notice}
        </p>
      )}
      {showMeshPreview && (
        <Suspense fallback={<p>3B CAD motoru yükleniyor…</p>}>
          <LazyStepMeshPreview
            filePath={file.path}
            format={content.format as 'STEP' | 'IGES' | 'BREP'}
          />
        </Suspense>
      )}
      <dl className="analysis-meta-list">
        <div>
          <dt>Biçim</dt>
          <dd>{content.format}</dd>
        </div>
        <div>
          <dt>Sürüm</dt>
          <dd>{content.version ?? '—'}</dd>
        </div>
        {content.fields.map((field, index) => (
          <div key={`${field.key}-${index}`}>
            <dt>{field.key}</dt>
            <dd>{field.value}</dd>
          </div>
        ))}
      </dl>

      {content.thumbnailDataUrl && (
        <div className="cad-thumbnail">
          <h3>Gömülü Küçük Resim</h3>
          <img src={content.thumbnailDataUrl} alt={`${file.name} gömülü önizleme`} />
        </div>
      )}

      {content.metadataGroups.length > 0 && (
        <div className="analysis-table-wrap">
          <h3>ExifTool Metadata</h3>
          <table className="analysis-table">
            <thead>
              <tr>
                <th>Grup</th>
                <th>Alan</th>
                <th>Değer</th>
              </tr>
            </thead>
            <tbody>
              {content.metadataGroups.flatMap((group) =>
                group.items.map((item, idx) => (
                  <tr key={`${group.name}-${item.key}-${idx}`}>
                    <td>{group.name}</td>
                    <td>{item.key}</td>
                    <td>{item.value}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
