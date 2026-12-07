import { mkdtemp, rm, writeFile, truncate } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import { inspectGISFile, openGISFile } from './gis'
import type { FileInfo } from '../shared/types'

describe('GIS file parsing and limits', () => {
  let directory = ''

  afterEach(async () => {
    if (directory) await rm(directory, { recursive: true, force: true })
    directory = ''
  })

  async function makeFixture(name: string, value: string | Uint8Array): Promise<string> {
    if (!directory) directory = await mkdtemp(join(tmpdir(), 'gis-viewer-'))
    const path = join(directory, name)
    await writeFile(path, value)
    return path
  }

  it('parses GeoJSON, KML, GPX, and TopoJSON features', async () => {
    const geoJsonPath = await makeFixture(
      'sample.geojson',
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            properties: { name: 'Pinned place' },
            geometry: { type: 'Point', coordinates: [10, 20] }
          }
        ]
      })
    )
    const geoJson = await openGISFile(geoJsonPath)
    expect(geoJson.features).toHaveLength(1)
    expect(geoJson.bounds).toEqual([10, 20, 10, 20])

    const kmlPath = await makeFixture(
      'sample.kml',
      '<kml xmlns="http://www.opengis.net/kml/2.2"><Placemark><name>Pin</name><Point><coordinates>10,20,0</coordinates></Point></Placemark></kml>'
    )
    expect((await openGISFile(kmlPath)).features).toHaveLength(1)

    const gpxPath = await makeFixture(
      'sample.gpx',
      '<gpx version="1.1" creator="test"><wpt lat="20" lon="10"><name>Waypoint</name></wpt></gpx>'
    )
    expect((await openGISFile(gpxPath)).features).toHaveLength(1)

    const topoPath = await makeFixture(
      'sample.topojson',
      JSON.stringify({
        type: 'Topology',
        arcs: [],
        objects: {
          pins: {
            type: 'GeometryCollection',
            geometries: [{ type: 'Point', coordinates: [10, 20], properties: { name: 'Topo pin' } }]
          }
        }
      })
    )
    expect((await openGISFile(topoPath)).features).toHaveLength(1)
  })

  it('automatically identifies JSON feature collections and matching Shapefile ZIPs', async () => {
    const jsonPath = await makeFixture(
      'features.json',
      JSON.stringify({ type: 'FeatureCollection', features: [] })
    )
    const jsonFile = makeInfo('features.json', 'json')
    expect(await inspectGISFile(jsonPath, jsonFile)).toEqual({ geoJsonFeatureCollection: true })

    const zipBytes = zipSync({
      'folder/roads.shp': strToU8('placeholder'),
      'folder/roads.dbf': strToU8('placeholder')
    })
    const zipPath = await makeFixture('shapefiles.zip', zipBytes)
    expect(await inspectGISFile(zipPath, makeInfo('shapefiles.zip', 'zip'))).toEqual({
      shapefileArchive: true
    })
  })

  it('rejects XML external-entity declarations and oversized GIS files', async () => {
    const xmlPath = await makeFixture(
      'unsafe.kml',
      '<!DOCTYPE kml [<!ENTITY x SYSTEM "file:///secret">]><kml><Placemark><name>&x;</name></Placemark></kml>'
    )
    await expect(openGISFile(xmlPath)).rejects.toThrow(/DTD ve harici varlıklara/)

    const largePath = await makeFixture('large.geojson', '')
    await truncate(largePath, 50 * 1024 * 1024 + 1)
    await expect(openGISFile(largePath)).rejects.toThrow(/50 MB/)
  })

  it('rejects malformed GeoJSON rather than crashing the viewer process', async () => {
    const path = await makeFixture('broken.geojson', '{ broken')
    await expect(openGISFile(path)).rejects.toThrow(/JSON içeriği geçersiz/)
  })

  it('ignores corrupted ZIP headers during GIS inspection so fallback handling works', async () => {
    const brokenZipPath = await makeFixture('corrupt.zip', Buffer.from('PK\x03\x04broken'))
    expect(await inspectGISFile(brokenZipPath, makeInfo('corrupt.zip', 'zip'))).toEqual({})
  })
})

function makeInfo(name: string, extension: string): FileInfo {
  return {
    path: name,
    name,
    extension,
    size: 12,
    mimeType: 'application/octet-stream',
    detectedFormat: 'unknown',
    detectionSource: 'extension'
  }
}
