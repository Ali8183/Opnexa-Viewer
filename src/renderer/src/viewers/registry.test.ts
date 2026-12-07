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
import { ExecutableViewer } from './executableViewerPlugin'
import { DiskImageViewer } from './diskImageViewerPlugin'
import { CadViewer } from './cadViewerPlugin'
import { ScientificViewer } from './scientificViewerPlugin'
import { TorrentViewer } from './torrentViewerPlugin'
import { CalendarContactViewer } from './calendarContactViewerPlugin'
import { EmailViewer } from './emailViewerPlugin'
import { PlistViewer } from './plistViewerPlugin'
import { ShortcutConfigViewer } from './shortcutConfigViewerPlugin'
import { CertificateViewer } from './certificateViewerPlugin'
import { HarViewer } from './harViewerPlugin'
import { JsonlViewer } from './jsonlViewerPlugin'
import { SubtitleViewer } from './subtitleViewerPlugin'
import { PlaylistViewer } from './playlistViewerPlugin'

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

  it('routes executables and disk images by magic (>=90) or extension (60) without capturing unknown.bin', () => {
    const pe = makeFileInfo({
      extension: 'exe',
      detectedFormat: 'exe',
      mimeType: 'application/x-msdownload',
      detectionSource: 'magic'
    })
    const elf = makeFileInfo({
      extension: 'bin',
      detectedFormat: 'elf',
      mimeType: 'application/x-elf',
      detectionSource: 'magic'
    })
    const jar = makeFileInfo({
      extension: 'jar',
      detectedFormat: 'zip',
      mimeType: 'application/zip',
      detectionSource: 'magic'
    })
    const unknownBin = makeFileInfo({
      extension: 'bin',
      detectedFormat: 'unknown',
      mimeType: 'unknown',
      detectionSource: 'unknown'
    })
    const isoMagic = makeFileInfo({
      extension: 'iso',
      detectedFormat: 'iso',
      mimeType: 'application/x-iso9660-image',
      detectionSource: 'magic'
    })
    const imgExt = makeFileInfo({
      extension: 'img',
      detectedFormat: 'img',
      mimeType: 'application/x-raw-disk-image',
      detectionSource: 'extension'
    })

    expect(ExecutableViewer.canHandle(pe)).toBeGreaterThanOrEqual(90)
    expect(getViewer(pe)).toBe(ExecutableViewer)
    expect(ExecutableViewer.canHandle(elf)).toBeGreaterThanOrEqual(90)
    expect(getViewer(elf)).toBe(ExecutableViewer)
    expect(ExecutableViewer.canHandle(jar)).toBeGreaterThanOrEqual(90)
    expect(ArchiveViewer.canHandle(jar)).toBe(0)
    expect(getViewer(jar)).toBe(ExecutableViewer)
    expect(ExecutableViewer.canHandle(unknownBin)).toBe(0)
    expect(getViewer(unknownBin)).toBe(HexViewer)

    expect(DiskImageViewer.canHandle(isoMagic)).toBeGreaterThanOrEqual(90)
    expect(getViewer(isoMagic)).toBe(DiskImageViewer)
    expect(DiskImageViewer.canHandle(imgExt)).toBe(60)
    expect(getViewer(imgExt)).toBe(DiskImageViewer)
  })

  it('scores CAD, scientific, and legacy plugins by magic (>=90) or extension (60)', () => {
    expect(getViewer(makeFileInfo({ extension: 'dxf', detectionSource: 'extension' }))).toBe(
      CadViewer
    )
    expect(
      getViewer(makeFileInfo({ extension: 'dwg', detectedFormat: 'dwg', detectionSource: 'magic' }))
    ).toBe(CadViewer)
    expect(
      CadViewer.canHandle(
        makeFileInfo({ extension: 'dwg', detectedFormat: 'dwg', detectionSource: 'magic' })
      )
    ).toBeGreaterThanOrEqual(90)

    expect(
      getViewer(makeFileInfo({ extension: 'h5', detectedFormat: 'hdf5', detectionSource: 'magic' }))
    ).toBe(ScientificViewer)
    expect(
      getViewer(
        makeFileInfo({ extension: 'fits', detectedFormat: 'fits', detectionSource: 'magic' })
      )
    ).toBe(ScientificViewer)
    expect(getViewer(makeFileInfo({ extension: 'pkl', detectionSource: 'extension' }))).toBe(
      ScientificViewer
    )

    expect(getViewer(makeFileInfo({ extension: 'db3', detectionSource: 'extension' }))).toBe(
      DatabaseViewer
    )
    expect(getViewer(makeFileInfo({ extension: 'torrent', detectionSource: 'extension' }))).toBe(
      TorrentViewer
    )
    expect(getViewer(makeFileInfo({ extension: 'ics', detectionSource: 'extension' }))).toBe(
      CalendarContactViewer
    )
    expect(getViewer(makeFileInfo({ extension: 'eml', detectionSource: 'extension' }))).toBe(
      EmailViewer
    )
    expect(getViewer(makeFileInfo({ extension: 'plist', detectionSource: 'extension' }))).toBe(
      PlistViewer
    )
    expect(
      getViewer(makeFileInfo({ extension: 'lnk', detectedFormat: 'lnk', detectionSource: 'magic' }))
    ).toBe(ShortcutConfigViewer)
    expect(getViewer(makeFileInfo({ extension: 'crt', detectionSource: 'extension' }))).toBe(
      CertificateViewer
    )
    expect(getViewer(makeFileInfo({ extension: 'har', detectionSource: 'extension' }))).toBe(
      HarViewer
    )
    expect(getViewer(makeFileInfo({ extension: 'jsonl', detectionSource: 'extension' }))).toBe(
      JsonlViewer
    )
    expect(getViewer(makeFileInfo({ extension: 'srt', detectionSource: 'extension' }))).toBe(
      SubtitleViewer
    )
    expect(getViewer(makeFileInfo({ extension: 'm3u', detectionSource: 'extension' }))).toBe(
      PlaylistViewer
    )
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

  it('keeps specialized viewers ahead of TextViewer, ImageViewer, MediaViewer, and ArchiveViewer for overlapping magic bytes', () => {
    for (const [extension, expected] of [
      ['kml', 'GISViewer'],
      ['gpx', 'GISViewer'],
      ['fb2', 'EbookViewer'],
      ['dae', 'ModelViewer'],
      ['plist', 'PlistViewer'],
      ['xspf', 'PlaylistViewer']
    ] as const) {
      expect(
        getViewer(
          makeFileInfo({
            extension,
            mimeType: 'application/xml',
            detectedFormat: 'xml',
            detectionSource: 'magic'
          })
        )?.displayName
      ).toBe(expected)
    }

    expect(
      getViewer(
        makeFileInfo({
          extension: 'dwg',
          mimeType: 'image/vnd.dwg',
          detectedFormat: 'dwg',
          detectionSource: 'magic'
        })
      )?.displayName
    ).toBe('CadViewer')

    expect(
      getViewer(
        makeFileInfo({
          extension: 'npz',
          mimeType: 'application/zip',
          detectedFormat: 'zip',
          detectionSource: 'magic'
        })
      )?.displayName
    ).toBe('ScientificViewer')

    expect(
      getViewer(
        makeFileInfo({
          extension: 'mts',
          mimeType: 'text/plain',
          detectedFormat: 'text',
          detectionSource: 'content'
        })
      )?.displayName
    ).toBe('TextViewer')

    expect(
      getViewer(
        makeFileInfo({
          extension: 'm3u',
          mimeType: 'audio/x-mpegurl',
          detectedFormat: 'm3u',
          detectionSource: 'extension'
        })
      )?.displayName
    ).toBe('PlaylistViewer')

    expect(
      getViewer(
        makeFileInfo({
          extension: 'vtt',
          mimeType: 'text/vtt',
          detectedFormat: 'vtt',
          detectionSource: 'magic'
        })
      )?.displayName
    ).toBe('SubtitleViewer')

    expect(
      getViewer(
        makeFileInfo({
          extension: 'tar',
          mimeType: 'application/x-tar',
          detectedFormat: 'tar',
          detectionSource: 'magic'
        })
      )?.displayName
    ).toBe('ArchiveViewer')

    expect(
      getViewer(
        makeFileInfo({
          extension: 'zst',
          mimeType: 'application/zstd',
          detectedFormat: 'zst',
          detectionSource: 'magic'
        })
      )?.displayName
    ).toBe('ArchiveViewer')
  })
})
