import { readFile, stat } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import { DOMParser } from '@xmldom/xmldom'
import { gpx, kml } from '@tmcw/togeojson'
import { feature as topoFeature } from 'topojson-client'
import type { Feature, FeatureCollection, Geometry, Position } from 'geojson'
import type { Topology } from 'topojson-specification'
import type { FileInfo, GISDocument } from '../shared/types'
import { listZipEntries, readZipEntry } from './archive'
import { readModelAsset } from './modelFiles'

const MAX_GIS_FILE_BYTES = 50 * 1024 * 1024
const MAX_GIS_EXPANDED_BYTES = 100 * 1024 * 1024
const MAX_GIS_FEATURES = 20_000
const MAX_GIS_POSITIONS = 1_000_000

function isFeatureCollection(value: unknown): value is FeatureCollection {
  return Boolean(
    value &&
    typeof value === 'object' &&
    'type' in value &&
    value.type === 'FeatureCollection' &&
    'features' in value &&
    Array.isArray(value.features)
  )
}

function isTopology(value: unknown): value is Topology {
  return Boolean(
    value &&
    typeof value === 'object' &&
    'type' in value &&
    value.type === 'Topology' &&
    'objects' in value &&
    value.objects &&
    typeof value.objects === 'object'
  )
}

function parseXml(xml: string): Document {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) {
    throw new Error('GIS XML dosyalarında DTD ve harici varlıklara izin verilmez.')
  }
  const errors: string[] = []
  const document = new DOMParser({
    onError: (_level, message) => errors.push(message)
  }).parseFromString(xml, 'application/xml')
  if (errors.length > 0) throw new Error(`GIS XML ayrıştırılamadı: ${errors[0]}`)
  return document as unknown as Document
}

function featureCollectionFromTopology(topology: Topology): FeatureCollection {
  const features: Feature[] = []
  for (const object of Object.values(topology.objects)) {
    const converted = topoFeature(topology, object)
    if (converted.type === 'FeatureCollection') features.push(...converted.features)
    else features.push(converted)
    if (features.length > MAX_GIS_FEATURES) break
  }
  return { type: 'FeatureCollection', features }
}

function countPositions(value: unknown, counter: { count: number }): void {
  const pending: Array<{ value: unknown; depth: number }> = [{ value, depth: 0 }]
  while (pending.length > 0) {
    const current = pending.pop()!
    if (!Array.isArray(current.value) || current.depth > 64) {
      throw new TypeError('GIS koordinat yapısı geçersiz veya çok derin.')
    }
    if (current.value.length >= 2 && typeof current.value[0] === 'number') {
      if (
        current.value.length < 2 ||
        current.value.length > 4 ||
        !current.value.every(
          (coordinate) => typeof coordinate === 'number' && Number.isFinite(coordinate)
        )
      ) {
        throw new TypeError('GIS koordinatı geçersiz.')
      }
      counter.count += 1
      if (counter.count > MAX_GIS_POSITIONS) {
        throw new RangeError('GIS geometrisi 1.000.000 koordinat sınırını aşıyor.')
      }
      continue
    }
    for (const child of current.value) pending.push({ value: child, depth: current.depth + 1 })
  }
}

function isValidGeometry(value: unknown, depth = 0): value is Geometry | null {
  if (value === null) return true
  if (!value || typeof value !== 'object' || depth > 32 || !('type' in value)) return false
  const geometry = value as { type: string; coordinates?: unknown; geometries?: unknown }
  if (geometry.type === 'GeometryCollection') {
    return (
      Array.isArray(geometry.geometries) &&
      geometry.geometries.every((child) => isValidGeometry(child, depth + 1))
    )
  }
  if (
    !['Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon'].includes(
      geometry.type
    ) ||
    !Array.isArray(geometry.coordinates)
  ) {
    return false
  }
  try {
    countPositions(geometry.coordinates, { count: 0 })
    return true
  } catch {
    return false
  }
}

function validateFeatures(features: Feature<Geometry | null>[]): void {
  for (const feature of features) {
    if (
      !feature ||
      typeof feature !== 'object' ||
      feature.type !== 'Feature' ||
      !('geometry' in feature) ||
      !isValidGeometry(feature.geometry) ||
      (feature.properties !== null &&
        (typeof feature.properties !== 'object' || Array.isArray(feature.properties)))
    ) {
      throw new TypeError('GIS özelliğinin yapısı geçersiz.')
    }
  }
}

function collectBounds(
  features: Feature<Geometry | null>[]
): [number, number, number, number] | null {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const positionCounter = { count: 0 }
  const visitGeometry = (geometry: Geometry | null): void => {
    if (!geometry) return
    if (geometry.type === 'GeometryCollection') {
      geometry.geometries.forEach(visitGeometry)
      return
    }
    countPositions(geometry.coordinates, positionCounter)
    const visit = (coordinates: Position): void => {
      const [x, y] = coordinates
      if (
        typeof x !== 'number' ||
        typeof y !== 'number' ||
        !Number.isFinite(x) ||
        !Number.isFinite(y)
      ) {
        return
      }
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
    }
    const walk = (coordinates: unknown): void => {
      if (!Array.isArray(coordinates)) return
      if (coordinates.length >= 2 && typeof coordinates[0] === 'number') {
        visit(coordinates as Position)
        return
      }
      coordinates.forEach(walk)
    }
    walk(geometry.coordinates)
  }
  for (const item of features) visitGeometry(item.geometry)
  return Number.isFinite(minX) ? [minX, minY, maxX, maxY] : null
}

function toGISDocument(
  collection: FeatureCollection<Geometry | null>,
  sourceFormat: string,
  crs: string | null = null
): GISDocument {
  const truncated = collection.features.length > MAX_GIS_FEATURES
  const features = collection.features.slice(0, MAX_GIS_FEATURES)
  validateFeatures(features)
  const bounds = collectBounds(features)
  return { kind: 'gis', sourceFormat, features, bounds, crs, truncated }
}

function parseGeoJson(bytes: Uint8Array, extension: string): GISDocument | null {
  let value: unknown
  try {
    value = JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    if (extension === 'json' || extension === 'geojson') {
      throw new Error('GeoJSON dosyasının JSON içeriği geçersiz.')
    }
    return null
  }
  if (isFeatureCollection(value)) return toGISDocument(value, 'GeoJSON')
  if (isTopology(value)) return toGISDocument(featureCollectionFromTopology(value), 'TopoJSON')
  if (extension === 'geojson' || extension === 'topojson') {
    throw new Error('Dosya beklenen GeoJSON/TopoJSON yapısında değil.')
  }
  return null
}

async function assertSafeGISArchive(path: string): Promise<void> {
  const listing = await listZipEntries(path)
  if (listing.truncated) throw new RangeError('GIS ZIP dosyası 10.000 girdi sınırını aşıyor.')
  const expandedSize = listing.entries.reduce((total, entry) => total + entry.size, 0)
  if (expandedSize > MAX_GIS_EXPANDED_BYTES) {
    throw new RangeError('GIS ZIP içeriği 100 MB genişletme sınırını aşıyor.')
  }
}

async function parseShapefileZip(path: string, bytes: Uint8Array): Promise<GISDocument> {
  await assertSafeGISArchive(path)
  const shpjs = await import('shpjs')
  const result = await shpjs.parseZip(Buffer.from(bytes))
  return toGISDocument(
    Array.isArray(result)
      ? { type: 'FeatureCollection', features: result.flatMap((item) => item.features) }
      : result,
    'Shapefile (ZIP)'
  )
}

export async function inspectGISFile(path: string, file: FileInfo): Promise<Partial<FileInfo>> {
  const extension = file.extension.toLowerCase()
  if (['geojson', 'topojson', 'kml', 'kmz', 'gpx', 'shp'].includes(extension)) {
    return { geoJsonFeatureCollection: extension === 'geojson' }
  }
  if (extension === 'json' && file.size <= 2 * 1024 * 1024) {
    const prefix = await readFile(path)
    try {
      const value: unknown = JSON.parse(prefix.toString('utf8'))
      if (isFeatureCollection(value) || isTopology(value)) return { geoJsonFeatureCollection: true }
    } catch {
      return {}
    }
  }
  if (extension === 'zip') {
    try {
      const listing = await listZipEntries(path)
      const bases = new Set(
        listing.entries
          .filter((entry) => !entry.isDirectory && extname(entry.name).toLowerCase() === '.shp')
          .map((entry) => entry.name.slice(0, -4).toLocaleLowerCase())
      )
      const hasDbf = listing.entries.some(
        (entry) =>
          !entry.isDirectory &&
          extname(entry.name).toLowerCase() === '.dbf' &&
          bases.has(entry.name.slice(0, -4).toLocaleLowerCase())
      )
      if (hasDbf) return { shapefileArchive: true }
    } catch {
      // Bozuk veya eksik ZIP dosyaları file:getInfo aşamasını çökertmeden görüntüleyiciye aktarılır
      return {}
    }
  }
  return {}
}

export async function openGISFile(path: string): Promise<GISDocument> {
  const fileInfo = await stat(path)
  if (!fileInfo.isFile()) throw new TypeError('GIS yolu bir dosya değil.')
  if (fileInfo.size > MAX_GIS_FILE_BYTES) {
    throw new RangeError('GIS dosyası 50 MB boyut sınırını aşıyor.')
  }
  const extension = extname(path).slice(1).toLowerCase()
  const bytes = await readFile(path)
  if (extension === 'shp') {
    const shpjs = await import('shpjs')
    const geometries = shpjs.parseShp(Buffer.from(bytes))
    let properties: Array<Record<string, unknown> | null> = []
    try {
      const baseName = basename(path, extname(path))
      const dbfBytes = await readModelAsset(path, `${baseName}.dbf`)
      let encodingBytes = Buffer.from('UTF-8')
      try {
        encodingBytes = Buffer.from(await readModelAsset(path, `${baseName}.cpg`))
      } catch (error) {
        if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
      }
      properties = shpjs.parseDbf(Buffer.from(dbfBytes), encodingBytes)
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error
    }
    const features = geometries.map((geometry, index) => ({
      type: 'Feature' as const,
      geometry,
      properties: properties[index] ?? {}
    }))
    return toGISDocument({ type: 'FeatureCollection', features }, 'Shapefile')
  }
  if (extension === 'zip') return parseShapefileZip(path, bytes)
  if (extension === 'kmz') {
    await assertSafeGISArchive(path)
    const listing = await listZipEntries(path)
    const kmlEntry = listing.entries.find(
      (entry) => !entry.isDirectory && extname(entry.name).toLowerCase() === '.kml'
    )
    if (!kmlEntry) throw new Error('KMZ arşivinde KML dosyası bulunamadı.')
    const xml = new TextDecoder().decode(
      await readZipEntry(path, kmlEntry.name, MAX_GIS_FILE_BYTES)
    )
    return toGISDocument(kml(parseXml(xml)), 'KMZ')
  }
  if (extension === 'kml' || extension === 'gpx') {
    const xml = new TextDecoder().decode(bytes)
    const document = parseXml(xml)
    return toGISDocument(
      extension === 'kml' ? kml(document) : gpx(document),
      extension.toUpperCase()
    )
  }

  const parsed = parseGeoJson(bytes, extension)
  if (!parsed) throw new Error('Bu dosya desteklenen GIS biçimi değil.')
  return parsed
}
