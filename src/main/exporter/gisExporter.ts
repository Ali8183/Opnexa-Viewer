import { writeFile } from 'node:fs/promises'
import type { Feature, Geometry, Position } from 'geojson'
import * as XLSX from 'xlsx'
import type { ExportTargetOption, FileInfo } from '../../shared/types'
import { openGISFile } from '../gis'
import type { ExportExecutionContext, ExporterPlugin } from './types'
import { escapeHtmlText, normalizeSourceExtension } from './utils'
import { atomicConvertToFile } from './verify'

const GIS_EXTENSIONS = new Set(['geojson', 'topojson', 'kml', 'kmz', 'gpx', 'shp'])

function isGisCapableSource(file: FileInfo): boolean {
  const ext = normalizeSourceExtension(file)
  if (GIS_EXTENSIONS.has(ext)) return true
  if (ext === 'json' && file.geoJsonFeatureCollection) return true
  if (ext === 'zip' && file.shapefileArchive) return true
  return false
}

function posStr(pos: Position): string {
  return pos.slice(0, 3).join(',')
}

function ringCoords(ring: Position[]): string {
  return ring.map(posStr).join(' ')
}

function geometryToKmlXml(geometry: Geometry | null): string {
  if (!geometry) return ''
  switch (geometry.type) {
    case 'Point':
      return `<Point><coordinates>${posStr(geometry.coordinates)}</coordinates></Point>`
    case 'MultiPoint':
      return `<MultiGeometry>${geometry.coordinates.map((c) => `<Point><coordinates>${posStr(c)}</coordinates></Point>`).join('')}</MultiGeometry>`
    case 'LineString':
      return `<LineString><coordinates>${ringCoords(geometry.coordinates)}</coordinates></LineString>`
    case 'MultiLineString':
      return `<MultiGeometry>${geometry.coordinates.map((line) => `<LineString><coordinates>${ringCoords(line)}</coordinates></LineString>`).join('')}</MultiGeometry>`
    case 'Polygon': {
      const [outer, ...inners] = geometry.coordinates
      return `<Polygon>${
        outer
          ? `<outerBoundaryIs><LinearRing><coordinates>${ringCoords(outer)}</coordinates></LinearRing></outerBoundaryIs>`
          : ''
      }${inners.map((inner) => `<innerBoundaryIs><LinearRing><coordinates>${ringCoords(inner)}</coordinates></LinearRing></innerBoundaryIs>`).join('')}</Polygon>`
    }
    case 'MultiPolygon':
      return `<MultiGeometry>${geometry.coordinates
        .map((poly) => geometryToKmlXml({ type: 'Polygon', coordinates: poly }))
        .join('')}</MultiGeometry>`
    case 'GeometryCollection':
      return `<MultiGeometry>${geometry.geometries.map(geometryToKmlXml).join('')}</MultiGeometry>`
  }
}

export function featuresToKmlString(title: string, features: Feature<Geometry | null>[]): string {
  const placemarks = features.map((feature, index) => {
    const props = (feature.properties ?? {}) as Record<string, unknown>
    const name = escapeHtmlText(String(props.name ?? props.title ?? `Feature ${index + 1}`))
    const extData = Object.entries(props)
      .map(
        ([k, v]) =>
          `<Data name="${escapeHtmlText(k)}"><value>${escapeHtmlText(String(v ?? ''))}</value></Data>`
      )
      .join('')
    return `<Placemark><name>${name}</name>${extData ? `<ExtendedData>${extData}</ExtendedData>` : ''}${geometryToKmlXml(feature.geometry)}</Placemark>`
  })
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n<Document><name>${escapeHtmlText(title)}</name>\n${placemarks.join('\n')}\n</Document>\n</kml>\n`
}

export function featuresToGpxString(title: string, features: Feature<Geometry | null>[]): string {
  const waypoints: string[] = []
  const tracks: string[] = []

  const pushPoint = (pos: Position, name: string): void => {
    waypoints.push(
      `<wpt lat="${pos[1]}" lon="${pos[0]}"><name>${escapeHtmlText(name)}</name></wpt>`
    )
  }
  const pushTrack = (coords: Position[], name: string): void => {
    const pts = coords.map((p) => `<trkpt lat="${p[1]}" lon="${p[0]}" />`).join('')
    tracks.push(`<trk><name>${escapeHtmlText(name)}</name><trkseg>${pts}</trkseg></trk>`)
  }

  for (const [index, feature] of features.entries()) {
    const g = feature.geometry
    if (!g) continue
    const name = String(
      (feature.properties as Record<string, unknown> | null)?.name ?? `Item ${index + 1}`
    )
    if (g.type === 'Point') pushPoint(g.coordinates, name)
    else if (g.type === 'MultiPoint') g.coordinates.forEach((p) => pushPoint(p, name))
    else if (g.type === 'LineString') pushTrack(g.coordinates, name)
    else if (g.type === 'MultiLineString') g.coordinates.forEach((line) => pushTrack(line, name))
    else if (g.type === 'Polygon' && g.coordinates[0]) pushTrack(g.coordinates[0], name)
    else if (g.type === 'MultiPolygon') {
      g.coordinates.forEach((poly) => {
        if (poly[0]) pushTrack(poly[0], name)
      })
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Opnexa Viewer" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><name>${escapeHtmlText(title)}</name></metadata>\n${waypoints.join('\n')}\n${tracks.join('\n')}\n</gpx>\n`
}

function featuresToTableRows(features: Feature<Geometry | null>[]): Array<Record<string, unknown>> {
  return features.map((feature, index) => ({
    index: index + 1,
    geometryType: feature.geometry?.type ?? 'None',
    geometry: JSON.stringify(feature.geometry ?? null),
    ...(feature.properties ?? {})
  }))
}

export const gisExporter: ExporterPlugin = {
  id: 'gis-exporter',

  getTargets(sourceFile: FileInfo): ExportTargetOption[] {
    if (!isGisCapableSource(sourceFile)) return []
    const ext = normalizeSourceExtension(sourceFile)

    return [
      {
        targetFormat: 'geojson',
        label: 'GeoJSON (.geojson)',
        category: 'gis' as const,
        extensions: ['geojson'],
        mimeType: 'application/geo+json',
        engine: 'builtin' as const,
        lossless: true,
        description: 'Standart RFC 7946 GeoJSON FeatureCollection.'
      },
      {
        targetFormat: 'kml',
        label: 'Keyhole Markup (.kml)',
        category: 'gis' as const,
        extensions: ['kml'],
        mimeType: 'application/vnd.google-earth.kml+xml',
        engine: 'builtin' as const,
        lossless: false,
        description: 'Google Earth ve harita yazılımları için KML.'
      },
      {
        targetFormat: 'gpx',
        label: 'GPS Exchange (.gpx)',
        category: 'gis' as const,
        extensions: ['gpx'],
        mimeType: 'application/gpx+xml',
        engine: 'builtin' as const,
        lossless: false,
        description: 'Navigasyon ve rota yazılımları için GPX 1.1.'
      },
      {
        targetFormat: 'csv',
        label: 'Öznitelik Tablosu (.csv)',
        category: 'spreadsheet' as const,
        extensions: ['csv'],
        mimeType: 'text/csv',
        engine: 'builtin' as const,
        lossless: false,
        description: 'Harita özelliklerini ve geometrilerini CSV tablosuna aktarır.'
      },
      {
        targetFormat: 'xlsx',
        label: 'Excel Çalışma Kitabı (.xlsx)',
        category: 'spreadsheet' as const,
        extensions: ['xlsx'],
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        engine: 'builtin' as const,
        lossless: false,
        description: 'Coğrafi öznitelikleri Excel tablosuna aktarır.'
      },
      {
        targetFormat: 'json',
        label: 'JSON (.json)',
        category: 'data' as const,
        extensions: ['json'],
        mimeType: 'application/json',
        engine: 'builtin' as const,
        lossless: true,
        description: 'Standart JSON dosyası.'
      }
    ].filter((target) => target.targetFormat !== ext)
  },

  canConvert(sourceFile: FileInfo, targetFormat: string): boolean {
    if (!isGisCapableSource(sourceFile)) return false
    return ['geojson', 'kml', 'gpx', 'csv', 'xlsx', 'json'].includes(targetFormat.toLowerCase())
  },

  async convert(context: ExportExecutionContext): Promise<void> {
    const fmt = context.targetFormat.toLowerCase()
    await atomicConvertToFile(context.sourcePath, context.outputPath, fmt, async (tempPath) => {
      context.onProgress?.(25, 'Coğrafi katman ayrıştırılıyor…')
      const gis = await openGISFile(context.sourcePath)
      const fc = { type: 'FeatureCollection', features: gis.features }

      context.onProgress?.(70, 'Hedef harita biçimi oluşturuluyor…')
      if (fmt === 'geojson' || fmt === 'json') {
        await writeFile(tempPath, `${JSON.stringify(fc, null, 2)}\n`, 'utf8')
      } else if (fmt === 'kml') {
        await writeFile(
          tempPath,
          featuresToKmlString(context.sourceFile.name, gis.features),
          'utf8'
        )
      } else if (fmt === 'gpx') {
        await writeFile(
          tempPath,
          featuresToGpxString(context.sourceFile.name, gis.features),
          'utf8'
        )
      } else if (fmt === 'csv') {
        const ws = XLSX.utils.json_to_sheet(featuresToTableRows(gis.features))
        await writeFile(
          tempPath,
          XLSX.utils.sheet_to_csv(ws, { FS: context.options.delimiter ?? ',' }),
          'utf8'
        )
      } else if (fmt === 'xlsx') {
        const wb = XLSX.utils.book_new()
        XLSX.utils.book_append_sheet(
          wb,
          XLSX.utils.json_to_sheet(featuresToTableRows(gis.features)),
          'GIS'
        )
        await writeFile(tempPath, Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })))
      } else {
        throw new TypeError(`Desteklenmeyen GIS hedef formatı: ${fmt}`)
      }
      context.onProgress?.(95)
    })
  }
}
