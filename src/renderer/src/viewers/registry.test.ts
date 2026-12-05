import { describe, expect, it, vi } from 'vitest'
import type { FileInfo, Viewer } from '../../../shared/types'
import { HexViewer } from './HexViewer'
import { ImageViewer } from './imageViewerPlugin'
import { MediaViewer } from './mediaViewerPlugin'
import { ArchiveViewer } from './archiveViewerPlugin'
import { createViewerRegistry, getViewer } from './registry'
import { TextViewer } from './textViewerPlugin'
import { PdfViewer } from './pdfViewerPlugin'
import { OfficeViewer } from './officeViewerPlugin'
import { GISViewer } from './gisViewerPlugin'
import { DatabaseViewer } from './databaseViewerPlugin'
import { ModelViewer } from './modelViewerPlugin'

vi.mock('./monacoSetup', () => ({
  monaco: {
    editor: {
      create: () => ({ dispose: () => undefined })
    }
  }
}))

function makeFileInfo(values: Partial<FileInfo>): FileInfo {
  return {
    path: '/test/file',
    name: 'file',
    extension: '',
    size: 12,
    mimeType: 'unknown',
    detectedFormat: 'unknown',
    detectionSource: 'unknown',
    ...values
  }
}

describe('viewer scoring and selection', () => {
  it('prefers PNG magic bytes over the extension and selects ImageViewer', () => {
    const file = makeFileInfo({
      extension: 'png',
      mimeType: 'image/png',
      detectedFormat: 'png',
      detectionSource: 'magic'
    })

    expect(ImageViewer.canHandle(file)).toBeGreaterThanOrEqual(90)
    expect(getViewer(file)).toBe(ImageViewer)
  })

  it('does not trust an incorrect extension over recognized image magic', () => {
    const file = makeFileInfo({
      extension: 'txt',
      mimeType: 'image/png',
      detectedFormat: 'png',
      detectionSource: 'magic'
    })

    expect(ImageViewer.canHandle(file)).toBeGreaterThanOrEqual(90)
    expect(TextViewer.canHandle(file)).toBe(0)
    expect(getViewer(file)).toBe(ImageViewer)
  })

  it.each(['json', 'ts'])('selects TextViewer for a .%s file', (extension) => {
    const file = makeFileInfo({
      extension,
      mimeType: extension === 'json' ? 'application/json' : 'text/plain',
      detectedFormat: extension,
      detectionSource: 'extension'
    })

    expect(TextViewer.canHandle(file)).toBe(60)
    expect(getViewer(file)).toBe(TextViewer)
  })

  it('selects HexViewer for unknown binary data', () => {
    const file = makeFileInfo({ extension: '', mimeType: 'unknown', detectionSource: 'unknown' })
    expect(HexViewer.canHandle(file)).toBe(1)
    expect(getViewer(file)).toBe(HexViewer)
  })

  it('routes GeoJSON JSON to GIS while preserving the explicit text fallback', () => {
    const file = makeFileInfo({
      extension: 'json',
      mimeType: 'application/json',
      detectedFormat: 'json',
      detectionSource: 'extension',
      geoJsonFeatureCollection: true
    })
    expect(GISViewer.canHandle(file)).toBe(80)
    expect(TextViewer.canHandle(file)).toBe(60)
    expect(getViewer(file)).toBe(GISViewer)
    expect(
      GISViewer.render(
        file,
        {
          kind: 'gis',
          sourceFormat: 'GeoJSON',
          features: [],
          bounds: null,
          crs: null,
          truncated: false
        },
        { openAsText: vi.fn() }
      )
    ).not.toBeNull()
  })

  it('prefers specialized GeoJSON and model viewers over content-detected text', () => {
    const geoJson = makeFileInfo({
      extension: 'geojson',
      detectedFormat: 'text',
      detectionSource: 'content',
      geoJsonFeatureCollection: true
    })
    const obj = makeFileInfo({
      extension: 'obj',
      detectedFormat: 'text',
      detectionSource: 'content'
    })

    expect(TextViewer.canHandle(geoJson)).toBe(50)
    expect(getViewer(geoJson)).toBe(GISViewer)
    expect(TextViewer.canHandle(obj)).toBe(50)
    expect(getViewer(obj)).toBe(ModelViewer)
  })

  it('selects the database plugin for SQLite and Parquet', () => {
    expect(getViewer(makeFileInfo({ extension: 'sqlite', detectionSource: 'extension' }))).toBe(
      DatabaseViewer
    )
    expect(getViewer(makeFileInfo({ extension: 'parquet', detectionSource: 'extension' }))).toBe(
      DatabaseViewer
    )
  })

  it('scores supported media and archive formats above HexViewer', () => {
    const audio = makeFileInfo({
      extension: 'mp3',
      mimeType: 'audio/mpeg',
      detectionSource: 'magic'
    })
    const archive = makeFileInfo({
      extension: 'zip',
      mimeType: 'application/zip',
      detectionSource: 'magic'
    })
    expect(MediaViewer.canHandle(audio)).toBeGreaterThanOrEqual(90)
    expect(ArchiveViewer.canHandle(archive)).toBeGreaterThanOrEqual(90)
    expect(getViewer(audio)).toBe(MediaViewer)
    expect(getViewer(archive)).toBe(ArchiveViewer)
    expect(getViewer(makeFileInfo({ extension: 'pdf', detectedFormat: 'pdf' }))).toBe(PdfViewer)
  })

  it('selects OfficeViewer by ZIP magic or Office extension', () => {
    const docx = makeFileInfo({
      extension: 'docx',
      mimeType: 'application/zip',
      detectedFormat: 'zip',
      detectionSource: 'magic'
    })
    const legacyDoc = makeFileInfo({ extension: 'doc', detectionSource: 'extension' })

    expect(OfficeViewer.canHandle(docx)).toBe(100)
    expect(getViewer(docx)).toBe(OfficeViewer)
    expect(OfficeViewer.canHandle(legacyDoc)).toBe(60)
    expect(getViewer(legacyDoc)).toBe(OfficeViewer)
  })

  it('allows a new plugin to be registered without changing core selection code', () => {
    const registry = createViewerRegistry()
    const plugin: Viewer = {
      id: 'test-plugin',
      displayName: 'TestPlugin',
      canHandle: () => 99,
      maxBytes: () => 10,
      render: () => null
    }

    registry.registerViewer(plugin)
    expect(registry.getViewer(makeFileInfo({}))).toBe(plugin)
  })
})
