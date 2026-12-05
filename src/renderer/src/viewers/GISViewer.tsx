import { useMemo, useState } from 'react'
import type { Feature, Geometry, Position } from 'geojson'
import type { GISDocument } from '../../../shared/types'

interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

const SVG_WIDTH = 800
const SVG_HEIGHT = 480
const MAP_PADDING = 24

function positionsIn(value: unknown): Position[] {
  if (!Array.isArray(value)) return []
  if (value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') {
    return [value as Position]
  }
  return value.flatMap(positionsIn)
}

function geometryPositions(geometry: Geometry | null): Position[] {
  if (!geometry) return []
  if (geometry.type === 'GeometryCollection') {
    return geometry.geometries.flatMap(geometryPositions)
  }
  return positionsIn(geometry.coordinates)
}

function getBounds(features: Feature<Geometry | null>[]): Bounds {
  const positions = features.flatMap((feature) => geometryPositions(feature.geometry))
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const [x, y] of positions) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }
  return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : { minX: 0, minY: 0, maxX: 1, maxY: 1 }
}

function makeProjector(bounds: Bounds): (position: Position) => [number, number] {
  const rangeX = Math.max(bounds.maxX - bounds.minX, 0.000001)
  const rangeY = Math.max(bounds.maxY - bounds.minY, 0.000001)
  const scale = Math.min(
    (SVG_WIDTH - MAP_PADDING * 2) / rangeX,
    (SVG_HEIGHT - MAP_PADDING * 2) / rangeY
  )
  const width = rangeX * scale
  const height = rangeY * scale
  const offsetX = (SVG_WIDTH - width) / 2
  const offsetY = (SVG_HEIGHT - height) / 2
  return ([x, y]) => [
    offsetX + (x - bounds.minX) * scale,
    SVG_HEIGHT - offsetY - (y - bounds.minY) * scale
  ]
}

function geometryPaths(
  geometry: Geometry | null,
  project: (position: Position) => [number, number]
): string[] {
  if (!geometry) return []
  if (geometry.type === 'GeometryCollection') {
    return geometry.geometries.flatMap((item) => geometryPaths(item, project))
  }
  const coordinates = geometry.coordinates
  const makePath = (line: unknown, close = false): string => {
    const points = positionsIn(line).map(project)
    if (points.length === 0) return ''
    return (
      points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x},${y}`).join(' ') +
      (close ? ' Z' : '')
    )
  }
  if (geometry.type === 'Point') return []
  if (geometry.type === 'MultiPoint') return []
  if (geometry.type === 'LineString') return [makePath(coordinates)]
  if (geometry.type === 'MultiLineString') return coordinates.map((line) => makePath(line))
  if (geometry.type === 'Polygon') return coordinates.map((ring) => makePath(ring, true))
  if (geometry.type === 'MultiPolygon') {
    return coordinates.flatMap((polygon) => polygon.map((ring) => makePath(ring, true)))
  }
  return []
}

function pointPositions(geometry: Geometry | null): Position[] {
  if (!geometry) return []
  if (geometry.type === 'Point') return [geometry.coordinates]
  if (geometry.type === 'MultiPoint') return geometry.coordinates
  if (geometry.type === 'GeometryCollection') return geometry.geometries.flatMap(pointPositions)
  return []
}

function featureLabel(feature: Feature<Geometry | null>, index: number): string {
  const properties = feature.properties
  if (properties && typeof properties === 'object') {
    const candidate = properties.name ?? properties.NAME ?? properties.title
    if (typeof candidate === 'string' || typeof candidate === 'number') return String(candidate)
  }
  return `Özellik ${index + 1}`
}

export function GISViewerView({
  document,
  onOpenAsText
}: {
  document: GISDocument
  onOpenAsText?: () => void
}): React.JSX.Element {
  const [selectedIndex, setSelectedIndex] = useState(0)
  const bounds = useMemo(() => getBounds(document.features), [document.features])
  const project = useMemo(() => makeProjector(bounds), [bounds])
  const selected = document.features[selectedIndex]
  const formatBounds = document.bounds?.map((coordinate) => coordinate.toFixed(5)).join(', ')

  return (
    <section className="file-viewer gis-viewer" aria-label="GIS görüntüleyici">
      <div className="gis-map-details">
        <span>Biçim: {document.sourceFormat}</span>
        <span>CRS: {document.crs ?? 'Belirtilmemiş'}</span>
        <span>Sınırlar: {formatBounds ?? 'Bulunamadı'}</span>
        <span>
          {document.features.length} özellik{document.truncated ? ' (kısaltıldı)' : ''}
        </span>
        {onOpenAsText && (
          <button type="button" onClick={onOpenAsText}>
            Metin olarak aç
          </button>
        )}
      </div>
      {document.truncated && <p role="status">Özellik sayısı 20.000 ile sınırlandırıldı.</p>}
      <svg
        className="gis-map"
        data-testid="gis-map"
        viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
        role="img"
        aria-label={`${document.sourceFormat} vektör haritası`}
      >
        <rect width={SVG_WIDTH} height={SVG_HEIGHT} fill="#f1f5f9" />
        {document.features.map((feature, index) => {
          const paths = geometryPaths(feature.geometry, project).filter(Boolean)
          const points = pointPositions(feature.geometry).map(project)
          return (
            <g
              key={index}
              className={`gis-feature${selectedIndex === index ? ' selected' : ''}`}
              data-testid="gis-feature"
              onClick={() => setSelectedIndex(index)}
              role="button"
              aria-label={featureLabel(feature, index)}
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') setSelectedIndex(index)
              }}
            >
              {paths.map((path, pathIndex) => (
                <path key={pathIndex} d={path} />
              ))}
              {points.map(([x, y], pointIndex) => (
                <circle key={pointIndex} cx={x} cy={y} r={5} />
              ))}
            </g>
          )
        })}
      </svg>
      <div className="gis-feature-table">
        <h2>Özellikler</h2>
        <table aria-label="GIS özellik tablosu">
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Ad</th>
              <th scope="col">Öznitelikler</th>
            </tr>
          </thead>
          <tbody>
            {document.features.map((feature, index) => (
              <tr
                key={index}
                className={index === selectedIndex ? 'selected' : ''}
                onClick={() => setSelectedIndex(index)}
              >
                <td>{index + 1}</td>
                <td>{featureLabel(feature, index)}</td>
                <td>{Object.keys(feature.properties ?? {}).length}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <section className="gis-feature-detail" aria-label="Seçili özellik ayrıntıları">
          <h3>{selected ? featureLabel(selected, selectedIndex) : 'Özellik seçilmedi'}</h3>
          <dl>
            {Object.entries(selected?.properties ?? {}).map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{typeof value === 'string' ? value : JSON.stringify(value)}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </section>
  )
}
