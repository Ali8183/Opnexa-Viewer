import { describe, expect, it } from 'vitest'
import { GISViewer } from './gisViewerPlugin'
import type { FileInfo } from '../../../shared/types'

describe('GISViewer selection', () => {
  it.each(['geojson', 'topojson', 'kml', 'kmz', 'gpx', 'shp'])(
    'selects .%s files by extension',
    (extension) => {
      expect(GISViewer.canHandle(makeFile(extension))).toBe(60)
    }
  )

  it('scores GeoJSON JSON files above text and detects Shapefile ZIP packages', () => {
    expect(GISViewer.canHandle({ ...makeFile('json'), geoJsonFeatureCollection: true })).toBe(80)
    expect(GISViewer.canHandle({ ...makeFile('geojson'), geoJsonFeatureCollection: true })).toBe(80)
    expect(GISViewer.canHandle({ ...makeFile('zip'), shapefileArchive: true })).toBe(95)
  })

  it('gives recognized Shapefile magic bytes a high score', () => {
    expect(
      GISViewer.canHandle({
        ...makeFile('shp'),
        detectionSource: 'magic',
        detectedFormat: 'shapefile'
      })
    ).toBe(100)
  })
})

function makeFile(extension: string): FileInfo {
  return {
    path: '/test/gis',
    name: 'gis',
    extension,
    size: 10,
    detectedFormat: 'unknown',
    detectionSource: 'extension'
  }
}
