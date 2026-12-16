import { Buffer } from 'node:buffer'
import { existsSync } from 'node:fs'
import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { unzipSync, zipSync } from 'fflate'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { PNG } from 'pngjs'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { parseNetpbm } from '../../renderer/src/viewers/netpbmParser'
import type { OptionalComponentId, OptionalComponentStatus } from '../../shared/types'
import { listArchiveEntries } from '../archive'
import { dataExporter } from './dataExporter'
import { extractTextFromPdfBuffer } from './documentExporter'
import { decodeBmpBufferToRgba } from './imageExporter'
import { collectTargetsForFile, exportFileToFormat, inspectSourceFileForExport } from './registry'
import type { ExporterRuntime } from './types'
import { atomicConvertToFile } from './verify'

function createMockRuntime(tempRoot: string): ExporterRuntime {
  const componentIds: Array<{ id: OptionalComponentId; name: string }> = [
    { id: 'ffmpeg', name: 'FFmpeg' },
    { id: 'imagemagick', name: 'ImageMagick' },
    { id: 'ghostscript', name: 'Ghostscript' },
    { id: 'libreoffice', name: 'LibreOffice' }
  ]
  const componentStatuses: OptionalComponentStatus[] = componentIds.map((item) => ({
    id: item.id,
    name: item.name,
    version: 'test',
    sizeBytes: 1024,
    installed: false,
    configured: true
  }))

  return {
    toolRuntime: {
      isPackaged: false,
      componentMagickPath: null,
      componentFfmpegPath: null,
      componentFfprobePath: null
    },
    componentStatuses,
    tempRoot,
    sofficePath: null,
    gsPath: null
  }
}

describe('Evrensel dosya dönüştürücü (exporter) bütünlük ve geri dönüş testleri', () => {
  let workDir = ''
  let runtime: ExporterRuntime

  beforeEach(async () => {
    workDir = await mkdtemp(join(tmpdir(), 'opnexa-exporter-test-'))
    runtime = createMockRuntime(join(workDir, 'runtime-temp'))
  })

  afterEach(async () => {
    await rm(workDir, { recursive: true, force: true })
  })

  describe('verify ve atomicConvertToFile güvenliği', () => {
    it('kaynak dosyanın üzerine yazmayı reddeder, hata durumunda geçici dosyayı siler ve boş çıktıyı engeller', async () => {
      const src = join(workDir, 'source.txt')
      await writeFile(src, 'orijinal veri', 'utf8')

      await expect(
        atomicConvertToFile(src, src, 'txt', async (tempPath) => {
          await writeFile(tempPath, 'üzerine yazma girişimi', 'utf8')
        })
      ).rejects.toThrow(/üzerine doğrudan yazılamaz/i)
      expect(await readFile(src, 'utf8')).toBe('orijinal veri')

      const badOut = join(workDir, 'broken.png')
      await expect(
        atomicConvertToFile(src, badOut, 'png', async (tempPath) => {
          await writeFile(tempPath, 'bu bir png değil', 'utf8')
        })
      ).rejects.toThrow()
      expect(existsSync(badOut)).toBe(false)

      const emptyOut = join(workDir, 'empty.txt')
      await expect(
        atomicConvertToFile(src, emptyOut, 'txt', async (tempPath) => {
          await writeFile(tempPath, '', 'utf8')
        })
      ).rejects.toThrow(/boş/i)

      const entriesAfter = await readdir(workDir)
      expect(entriesAfter.some((name) => name.includes('.opnexa-export-'))).toBe(false)
    })
  })

  describe('imageExporter', () => {
    it('PNG -> BMP -> PNG ve PPM/PDF dönüşümlerinde piksel boyutlarını ve renklerini korur', async () => {
      const png = new PNG({ width: 4, height: 3 })
      const expectedPixels: Array<[number, number, number, number]> = [
        [255, 0, 0, 255],
        [0, 255, 0, 255],
        [0, 0, 255, 255],
        [255, 255, 0, 255],
        [255, 0, 255, 255],
        [0, 255, 255, 255],
        [12, 34, 56, 255],
        [200, 150, 100, 255],
        [10, 20, 30, 255],
        [250, 240, 230, 255],
        [99, 88, 77, 255],
        [1, 2, 3, 255]
      ]
      expectedPixels.forEach(([r, g, b, a], idx) => {
        png.data[idx * 4] = r
        png.data[idx * 4 + 1] = g
        png.data[idx * 4 + 2] = b
        png.data[idx * 4 + 3] = a
      })

      const srcPng = join(workDir, 'pixels.png')
      await writeFile(srcPng, PNG.sync.write(png))

      const bmpPath = join(workDir, 'pixels.bmp')
      await exportFileToFormat({
        sourcePath: srcPng,
        outputPath: bmpPath,
        targetFormat: 'bmp',
        runtime
      })
      const decodedBmp = decodeBmpBufferToRgba(await readFile(bmpPath))
      expect(decodedBmp).not.toBeNull()
      if (!decodedBmp) throw new Error('BMP çözümlenemedi')
      expect(decodedBmp.width).toBe(4)
      expect(decodedBmp.height).toBe(3)
      expectedPixels.forEach(([r, g, b], idx) => {
        expect(decodedBmp.rgba[idx * 4]).toBe(r)
        expect(decodedBmp.rgba[idx * 4 + 1]).toBe(g)
        expect(decodedBmp.rgba[idx * 4 + 2]).toBe(b)
      })

      const roundTripPngPath = join(workDir, 'roundtrip.png')
      await exportFileToFormat({
        sourcePath: bmpPath,
        outputPath: roundTripPngPath,
        targetFormat: 'png',
        runtime
      })
      const decodedRoundTrip = PNG.sync.read(await readFile(roundTripPngPath))
      expect(decodedRoundTrip.width).toBe(4)
      expect(decodedRoundTrip.height).toBe(3)
      expect(decodedRoundTrip.data[0]).toBe(255)
      expect(decodedRoundTrip.data[1]).toBe(0)
      expect(decodedRoundTrip.data[2]).toBe(0)

      const ppmPath = join(workDir, 'pixels.ppm')
      await exportFileToFormat({
        sourcePath: srcPng,
        outputPath: ppmPath,
        targetFormat: 'ppm',
        runtime
      })
      const parsedPpm = parseNetpbm(await readFile(ppmPath))
      expect(parsedPpm.width).toBe(4)
      expect(parsedPpm.height).toBe(3)
      expect(parsedPpm.rgba[0]).toBe(255)
      expect(parsedPpm.rgba[1]).toBe(0)
      expect(parsedPpm.rgba[2]).toBe(0)

      const pdfPath = join(workDir, 'pixels.pdf')
      await exportFileToFormat({
        sourcePath: srcPng,
        outputPath: pdfPath,
        targetFormat: 'pdf',
        runtime
      })
      const pdfBytes = await readFile(pdfPath)
      expect(pdfBytes.subarray(0, 5).toString('ascii')).toBe('%PDF-')
      const loadedPdf = await PDFDocument.load(pdfBytes)
      expect(loadedPdf.getPageCount()).toBe(1)
    })
  })

  describe('dataExporter', () => {
    it('JSON <-> YAML <-> XML ve TOML / INI / CSV / JSONL dönüşümlerinde alanları korur', async () => {
      const payload = {
        proje: 'OpnexaViewer',
        surum: 2,
        etkin: true,
        etiketler: ['hızlı', 'güvenli', 'çevrimdışı']
      }
      const srcJson = join(workDir, 'config.json')
      await writeFile(srcJson, JSON.stringify(payload, null, 2), 'utf8')

      const yamlPath = join(workDir, 'config.yaml')
      const xmlPath = join(workDir, 'config.xml')
      const tomlPath = join(workDir, 'config.toml')
      const iniPath = join(workDir, 'config.ini')
      const backJsonFromXml = join(workDir, 'from-xml.json')
      const backJsonFromToml = join(workDir, 'from-toml.json')

      await exportFileToFormat({
        sourcePath: srcJson,
        outputPath: yamlPath,
        targetFormat: 'yaml',
        runtime
      })
      await exportFileToFormat({
        sourcePath: yamlPath,
        outputPath: xmlPath,
        targetFormat: 'xml',
        runtime
      })
      await exportFileToFormat({
        sourcePath: xmlPath,
        outputPath: backJsonFromXml,
        targetFormat: 'json',
        runtime
      })
      const fromXml = JSON.parse(await readFile(backJsonFromXml, 'utf8'))
      expect(JSON.stringify(fromXml)).toContain('OpnexaViewer')
      expect(JSON.stringify(fromXml)).toContain('çevrimdışı')

      await exportFileToFormat({
        sourcePath: yamlPath,
        outputPath: tomlPath,
        targetFormat: 'toml',
        runtime
      })
      await exportFileToFormat({
        sourcePath: tomlPath,
        outputPath: backJsonFromToml,
        targetFormat: 'json',
        runtime
      })
      const fromToml = JSON.parse(await readFile(backJsonFromToml, 'utf8'))
      expect(fromToml.proje).toBe('OpnexaViewer')
      expect(fromToml.surum).toBe(2)
      expect(fromToml.etkin).toBe(true)
      expect(fromToml.etiketler).toEqual(['hızlı', 'güvenli', 'çevrimdışı'])

      await exportFileToFormat({
        sourcePath: srcJson,
        outputPath: iniPath,
        targetFormat: 'ini',
        runtime
      })
      expect(await readFile(iniPath, 'utf8')).toContain('proje=OpnexaViewer')

      const rowsJson = join(workDir, 'rows.json')
      await writeFile(
        rowsJson,
        JSON.stringify([
          { id: 1, ad: 'Şemsiye', stok: 14 },
          { id: 2, ad: 'Kalem', stok: 40 }
        ]),
        'utf8'
      )
      const csvPath = join(workDir, 'rows.csv')
      const jsonlPath = join(workDir, 'rows.jsonl')
      await exportFileToFormat({
        sourcePath: rowsJson,
        outputPath: csvPath,
        targetFormat: 'csv',
        runtime
      })
      await exportFileToFormat({
        sourcePath: csvPath,
        outputPath: jsonlPath,
        targetFormat: 'jsonl',
        runtime
      })
      const jsonlLines = (await readFile(jsonlPath, 'utf8')).trim().split(/\r?\n/)
      expect(jsonlLines).toHaveLength(2)
      expect(JSON.parse(jsonlLines[0]).ad).toBe('Şemsiye')

      const info = await inspectSourceFileForExport(srcJson)
      expect(dataExporter.canConvert(info, 'yaml', runtime)).toBe(true)
    })

    it('.ipynb defterini Markdown ve Python betiğine içerik kaybetmeden dönüştürür', async () => {
      const nb = {
        nbformat: 4,
        nbformat_minor: 5,
        metadata: {},
        cells: [
          { cell_type: 'markdown', metadata: {}, source: ['# Deney Başlığı\n', 'Türkçe not'] },
          {
            cell_type: 'code',
            metadata: {},
            execution_count: 1,
            outputs: [{ output_type: 'stream', text: ['Sonuç: 42\n'] }],
            source: ['x = 42\n', 'print("Sonuç:", x)']
          }
        ]
      }
      const srcNb = join(workDir, 'notebook.ipynb')
      await writeFile(srcNb, JSON.stringify(nb), 'utf8')

      const mdOut = join(workDir, 'notebook.md')
      const pyOut = join(workDir, 'notebook.py')
      await exportFileToFormat({
        sourcePath: srcNb,
        outputPath: mdOut,
        targetFormat: 'md',
        runtime
      })
      await exportFileToFormat({
        sourcePath: srcNb,
        outputPath: pyOut,
        targetFormat: 'py',
        runtime
      })

      const mdContent = await readFile(mdOut, 'utf8')
      expect(mdContent).toContain('# Deney Başlığı')
      expect(mdContent).toContain('print("Sonuç:", x)')
      expect(mdContent).toContain('Sonuç: 42')

      const pyContent = await readFile(pyOut, 'utf8')
      expect(pyContent).toContain('# # Deney Başlığı')
      expect(pyContent).toContain('x = 42')
    })
  })

  describe('documentExporter', () => {
    it('XLSX -> ODS -> CSV -> JSON -> PDF tablo akışında hücre değerlerini korur', async () => {
      const wb = XLSX.utils.book_new()
      const ws = XLSX.utils.aoa_to_sheet([
        ['Şehir', 'Nüfus', 'Bölge'],
        ['İzmir', 4462056, 'Ege'],
        ['Çanakkale', 570499, 'Marmara']
      ])
      XLSX.utils.book_append_sheet(wb, ws, 'İller')

      const srcXlsx = join(workDir, 'iller.xlsx')
      await writeFile(srcXlsx, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }))

      const odsPath = join(workDir, 'iller.ods')
      const csvPath = join(workDir, 'iller.csv')
      const jsonPath = join(workDir, 'iller.json')
      const pdfPath = join(workDir, 'iller.pdf')

      await exportFileToFormat({
        sourcePath: srcXlsx,
        outputPath: odsPath,
        targetFormat: 'ods',
        runtime
      })
      await exportFileToFormat({
        sourcePath: odsPath,
        outputPath: csvPath,
        targetFormat: 'csv',
        runtime
      })
      await exportFileToFormat({
        sourcePath: csvPath,
        outputPath: jsonPath,
        targetFormat: 'json',
        runtime
      })
      await exportFileToFormat({
        sourcePath: srcXlsx,
        outputPath: pdfPath,
        targetFormat: 'pdf',
        runtime
      })

      const sheetMap = JSON.parse(await readFile(jsonPath, 'utf8')) as Record<
        string,
        Array<Record<string, unknown>>
      >
      const firstSheetRows = Object.values(sheetMap)[0] ?? []
      expect(firstSheetRows[0]).toMatchObject({ Şehir: 'İzmir', Nüfus: 4462056, Bölge: 'Ege' })
      expect(firstSheetRows[1]).toMatchObject({ Şehir: 'Çanakkale', Bölge: 'Marmara' })

      const pdfBuf = await readFile(pdfPath)
      expect(pdfBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-')
    })

    it('Türkçe TXT, MD, HTML ve RTF belgelerini geçerli PDF dosyasına çevirir ve PDF metin çıkarır', async () => {
      const turkishText = 'Günaydın Türkiye! Şeker, ılık su, ağaç ve öğrenci testi.'
      const srcTxt = join(workDir, 'metin.txt')
      const srcMd = join(workDir, 'belge.md')
      const srcHtml = join(workDir, 'sayfa.html')
      const srcRtf = join(workDir, 'mektup.rtf')

      await writeFile(srcTxt, turkishText, 'utf8')
      await writeFile(srcMd, `# Başlık\n\n${turkishText}`, 'utf8')
      await writeFile(
        srcHtml,
        `<html><body><h1>Başlık</h1><p>${turkishText}</p></body></html>`,
        'utf8'
      )
      await writeFile(
        srcRtf,
        '{\\rtf1\\ansi{\\fonttbl\\f0 Helvetica;}\\f0 Merhaba \\u351?ehir ve a\\u287?a\\u231?!}',
        'utf8'
      )

      for (const src of [srcTxt, srcMd, srcHtml, srcRtf]) {
        const pdfOut = `${src}.pdf`
        await exportFileToFormat({
          sourcePath: src,
          outputPath: pdfOut,
          targetFormat: 'pdf',
          runtime
        })
        const doc = await PDFDocument.load(await readFile(pdfOut))
        expect(doc.getPageCount()).toBeGreaterThanOrEqual(1)
      }

      const rtfMdOut = join(workDir, 'mektup.md')
      await exportFileToFormat({
        sourcePath: srcRtf,
        outputPath: rtfMdOut,
        targetFormat: 'md',
        runtime
      })
      expect(await readFile(rtfMdOut, 'utf8')).toContain('şehir ve ağaç!')

      // WinAnsi PDF oluşturup pdf -> txt / md dönüşümünde metnin aynen çıkarıldığını doğrula
      const winPdf = await PDFDocument.create()
      const font = await winPdf.embedFont(StandardFonts.Helvetica)
      const page = winPdf.addPage([600, 400])
      page.drawText('Opnexa Conversion Integrity 2026', { x: 40, y: 340, size: 16, font })
      const winPdfBytes = Buffer.from(await winPdf.save())
      expect(extractTextFromPdfBuffer(winPdfBytes)).toContain('Opnexa Conversion Integrity 2026')

      const samplePdfPath = join(workDir, 'sample.pdf')
      await writeFile(samplePdfPath, winPdfBytes)
      const outTxt = join(workDir, 'sample.txt')
      await exportFileToFormat({
        sourcePath: samplePdfPath,
        outputPath: outTxt,
        targetFormat: 'txt',
        runtime
      })
      expect(await readFile(outTxt, 'utf8')).toContain('Opnexa Conversion Integrity 2026')
    })
  })

  describe('archiveExporter', () => {
    it('ZIP -> TAR -> TAR.GZ -> 7Z -> ZIP zincirinde tüm girdileri ve içerikleri bayt bayt korur', async () => {
      const srcZip = join(workDir, 'pack.zip')
      const originalFiles = {
        'hello.txt': Buffer.from('Merhaba arşiv dünyası!\n', 'utf8'),
        'nested/veri.json': Buffer.from('{"anahtar":"değer","sayi":99}', 'utf8')
      }
      await writeFile(srcZip, Buffer.from(zipSync(originalFiles)))

      const tarPath = join(workDir, 'pack.tar')
      const tgzPath = join(workDir, 'pack.tar.gz')
      const sevenZPath = join(workDir, 'pack.7z')
      const finalZipPath = join(workDir, 'pack-final.zip')

      await exportFileToFormat({
        sourcePath: srcZip,
        outputPath: tarPath,
        targetFormat: 'tar',
        runtime
      })
      await exportFileToFormat({
        sourcePath: tarPath,
        outputPath: tgzPath,
        targetFormat: 'tar.gz',
        runtime
      })
      await exportFileToFormat({
        sourcePath: tgzPath,
        outputPath: sevenZPath,
        targetFormat: '7z',
        runtime
      })
      await exportFileToFormat({
        sourcePath: sevenZPath,
        outputPath: finalZipPath,
        targetFormat: 'zip',
        runtime
      })

      const finalListing = await listArchiveEntries(finalZipPath, 'zip')
      expect(finalListing.truncated).toBe(false)
      expect(finalListing.entries.map((entry) => entry.name)).toEqual(
        expect.arrayContaining(['hello.txt', 'nested/veri.json'])
      )
      const finalBuffer = await readFile(finalZipPath)
      const unzipped = unzipSync(new Uint8Array(finalBuffer))

      expect(Buffer.from(unzipped['hello.txt']).toString('utf8')).toBe('Merhaba arşiv dünyası!\n')
      expect(Buffer.from(unzipped['nested/veri.json']).toString('utf8')).toBe(
        '{"anahtar":"değer","sayi":99}'
      )
    })

    it('yol atlama (path traversal) içeren ZIP arşivini dönüştürmeyi reddeder', async () => {
      const evilZip = join(workDir, 'traversal.zip')
      await writeFile(
        evilZip,
        Buffer.from(
          zipSync({
            '../outside.txt': Buffer.from('tehlikeli', 'utf8')
          })
        )
      )
      await expect(
        exportFileToFormat({
          sourcePath: evilZip,
          outputPath: join(workDir, 'blocked.tar'),
          targetFormat: 'tar',
          runtime
        })
      ).rejects.toThrow(/yol|atlama|geçersiz|invalid relative path/i)
    })
  })

  describe('databaseExporter ve gisExporter', () => {
    it('SQLite veritabanını JSON, CSV, XLSX ve SQL formatlarına veri kaybı olmadan dönüştürür', async () => {
      const dbPath = join(workDir, 'kayitlar.sqlite')
      const db = new DatabaseSync(dbPath)
      db.exec('CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, score REAL);')
      db.exec(
        "INSERT INTO users (id, name, score) VALUES (1, 'Ayşe Yılmaz', 98.5), (2, 'Çağrı', 87.25);"
      )
      db.close()

      const jsonPath = join(workDir, 'kayitlar.json')
      const csvPath = join(workDir, 'kayitlar.csv')
      const xlsxPath = join(workDir, 'kayitlar.xlsx')
      const sqlPath = join(workDir, 'kayitlar.sql')

      await exportFileToFormat({
        sourcePath: dbPath,
        outputPath: jsonPath,
        targetFormat: 'json',
        runtime
      })
      await exportFileToFormat({
        sourcePath: dbPath,
        outputPath: csvPath,
        targetFormat: 'csv',
        runtime
      })
      await exportFileToFormat({
        sourcePath: dbPath,
        outputPath: xlsxPath,
        targetFormat: 'xlsx',
        runtime
      })
      await exportFileToFormat({
        sourcePath: dbPath,
        outputPath: sqlPath,
        targetFormat: 'sql',
        runtime
      })

      const jsonDump = JSON.parse(await readFile(jsonPath, 'utf8'))
      expect(jsonDump.users).toHaveLength(2)
      expect(jsonDump.users[0]).toMatchObject({ id: 1, name: 'Ayşe Yılmaz', score: 98.5 })

      const csvDump = await readFile(csvPath, 'utf8')
      expect(csvDump).toContain('Ayşe Yılmaz')
      expect(csvDump).toContain('98.5')

      const xlsxBook = XLSX.read(await readFile(xlsxPath), { type: 'buffer' })
      expect(xlsxBook.SheetNames).toContain('users')
      const sheetRows = XLSX.utils.sheet_to_json(xlsxBook.Sheets.users)
      expect(sheetRows[1]).toMatchObject({ name: 'Çağrı', score: 87.25 })

      const sqlDump = await readFile(sqlPath, 'utf8')
      expect(sqlDump).toContain('INSERT INTO "users"')
      expect(sqlDump).toContain("'Ayşe Yılmaz'")
    })

    it('GeoJSON <-> KML <-> GPX <-> CSV dönüşümlerinde coğrafi koordinatları ve nitelikleri korur', async () => {
      const geojsonPath = join(workDir, 'places.geojson')
      await writeFile(
        geojsonPath,
        JSON.stringify({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: { name: 'Ankara Kalesi', category: 'tarihi' },
              geometry: { type: 'Point', coordinates: [32.8647, 39.9412] }
            }
          ]
        }),
        'utf8'
      )

      const kmlPath = join(workDir, 'places.kml')
      const roundTripGeo = join(workDir, 'places-from-kml.geojson')
      const gpxPath = join(workDir, 'places.gpx')
      const csvPath = join(workDir, 'places.csv')

      await exportFileToFormat({
        sourcePath: geojsonPath,
        outputPath: kmlPath,
        targetFormat: 'kml',
        runtime
      })
      await exportFileToFormat({
        sourcePath: kmlPath,
        outputPath: roundTripGeo,
        targetFormat: 'geojson',
        runtime
      })
      await exportFileToFormat({
        sourcePath: geojsonPath,
        outputPath: gpxPath,
        targetFormat: 'gpx',
        runtime
      })
      await exportFileToFormat({
        sourcePath: gpxPath,
        outputPath: csvPath,
        targetFormat: 'csv',
        runtime
      })

      const rt = JSON.parse(await readFile(roundTripGeo, 'utf8'))
      expect(rt.features[0].properties.name).toBe('Ankara Kalesi')
      expect(rt.features[0].geometry.coordinates[0]).toBeCloseTo(32.8647, 3)
      expect(rt.features[0].geometry.coordinates[1]).toBeCloseTo(39.9412, 3)

      const csvText = await readFile(csvPath, 'utf8')
      expect(csvText).toContain('Ankara Kalesi')
      expect(csvText).toContain('32.8647')
    })
  })

  describe('miscExporter (e-kitap, altyazı, çalma listesi, PIM, 3B/CAD ve genel ikili yedek)', () => {
    it('FB2 e-kitabını HTML/MD/TXT/PDF formatlarına dönüştürür', async () => {
      const fb2Path = join(workDir, 'kitap.fb2')
      const fb2Xml = `<?xml version="1.0" encoding="utf-8"?>
<FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0">
  <description><title-info><book-title>Deneme Romanı</book-title></title-info></description>
  <body><section><title><p>Birinci Bölüm</p></title><p>Güneşli bir sabah başladı.</p></section></body>
</FictionBook>`
      await writeFile(fb2Path, fb2Xml, 'utf8')

      const htmlOut = join(workDir, 'kitap.html')
      const mdOut = join(workDir, 'kitap.md')
      const txtOut = join(workDir, 'kitap.txt')
      const pdfOut = join(workDir, 'kitap.pdf')

      await exportFileToFormat({
        sourcePath: fb2Path,
        outputPath: htmlOut,
        targetFormat: 'html',
        runtime
      })
      await exportFileToFormat({
        sourcePath: fb2Path,
        outputPath: mdOut,
        targetFormat: 'md',
        runtime
      })
      await exportFileToFormat({
        sourcePath: fb2Path,
        outputPath: txtOut,
        targetFormat: 'txt',
        runtime
      })
      await exportFileToFormat({
        sourcePath: fb2Path,
        outputPath: pdfOut,
        targetFormat: 'pdf',
        runtime
      })

      expect(await readFile(htmlOut, 'utf8')).toContain('Güneşli bir sabah başladı.')
      expect(await readFile(mdOut, 'utf8')).toContain('Güneşli bir sabah başladı.')
      expect(await readFile(txtOut, 'utf8')).toContain('Güneşli bir sabah başladı.')
      expect((await stat(pdfOut)).size).toBeGreaterThan(500)
    })

    it('SRT <-> VTT altyazı, M3U8 <-> PLS <-> XSPF çalma listesi ve ICS/VCF/EML dönüşümlerini korur', async () => {
      const srtPath = join(workDir, 'alt.srt')
      await writeFile(
        srtPath,
        '1\n00:00:01,000 --> 00:00:03,500\nMerhaba dünya!\n\n2\n00:00:04,000 --> 00:00:06,000\nİkinci satır.\n',
        'utf8'
      )
      const vttPath = join(workDir, 'alt.vtt')
      const rtSrtPath = join(workDir, 'alt-rt.srt')
      await exportFileToFormat({
        sourcePath: srtPath,
        outputPath: vttPath,
        targetFormat: 'vtt',
        runtime
      })
      await exportFileToFormat({
        sourcePath: vttPath,
        outputPath: rtSrtPath,
        targetFormat: 'srt',
        runtime
      })

      expect(await readFile(vttPath, 'utf8')).toContain('WEBVTT')
      const rtSrt = await readFile(rtSrtPath, 'utf8')
      expect(rtSrt).toContain('00:00:01,000 --> 00:00:03,500')
      expect(rtSrt).toContain('Merhaba dünya!')

      const m3uPath = join(workDir, 'liste.m3u8')
      await writeFile(
        m3uPath,
        '#EXTM3U\n#EXTINF:125,İlk Parça\ntrack1.mp3\n#EXTINF:240,İkinci Parça\ntrack2.flac\n',
        'utf8'
      )
      const plsPath = join(workDir, 'liste.pls')
      const xspfPath = join(workDir, 'liste.xspf')
      await exportFileToFormat({
        sourcePath: m3uPath,
        outputPath: plsPath,
        targetFormat: 'pls',
        runtime
      })
      await exportFileToFormat({
        sourcePath: plsPath,
        outputPath: xspfPath,
        targetFormat: 'xspf',
        runtime
      })
      const xspfText = await readFile(xspfPath, 'utf8')
      expect(xspfText).toContain('İlk Parça')
      expect(xspfText).toContain('track2.flac')

      const icsPath = join(workDir, 'takvim.ics')
      await writeFile(
        icsPath,
        'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:Proje Toplantısı\r\nDTSTART:20261217T100000Z\r\nLOCATION:İstanbul\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n',
        'utf8'
      )
      const icsJson = join(workDir, 'takvim.json')
      await exportFileToFormat({
        sourcePath: icsPath,
        outputPath: icsJson,
        targetFormat: 'json',
        runtime
      })
      expect(await readFile(icsJson, 'utf8')).toContain('Proje Toplantısı')

      const vcfPath = join(workDir, 'kisi.vcf')
      await writeFile(
        vcfPath,
        'BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Mehmet Öztürk\r\nEMAIL:ornek@example.com\r\nEND:VCARD\r\n',
        'utf8'
      )
      const vcfCsv = join(workDir, 'kisi.csv')
      await exportFileToFormat({
        sourcePath: vcfPath,
        outputPath: vcfCsv,
        targetFormat: 'csv',
        runtime
      })
      expect(await readFile(vcfCsv, 'utf8')).toContain('Mehmet Öztürk')
    })

    it('3B (STL -> OBJ -> PLY -> GLB) ve 2B CAD (DXF -> SVG) dönüşümlerini geometrik olarak üretir', async () => {
      const stlPath = join(workDir, 'ucgen.stl')
      const asciiStl = [
        'solid triangle',
        '  facet normal 0 0 1',
        '    outer loop',
        '      vertex 0 0 0',
        '      vertex 1 0 0',
        '      vertex 0 1 0',
        '    endloop',
        '  endfacet',
        'endsolid triangle'
      ].join('\n')
      await writeFile(stlPath, asciiStl, 'utf8')

      const objPath = join(workDir, 'ucgen.obj')
      const plyPath = join(workDir, 'ucgen.ply')
      const glbPath = join(workDir, 'ucgen.glb')

      await exportFileToFormat({
        sourcePath: stlPath,
        outputPath: objPath,
        targetFormat: 'obj',
        runtime
      })
      await exportFileToFormat({
        sourcePath: objPath,
        outputPath: plyPath,
        targetFormat: 'ply',
        runtime
      })
      await exportFileToFormat({
        sourcePath: plyPath,
        outputPath: glbPath,
        targetFormat: 'glb',
        runtime
      })

      expect(await readFile(objPath, 'utf8')).toContain('f 1 2 3')
      expect(await readFile(plyPath, 'utf8')).toContain('element face 1')
      expect((await readFile(glbPath)).subarray(0, 4).toString('ascii')).toBe('glTF')

      const dxfPath = join(workDir, 'cizim.dxf')
      const dxfContent = [
        '0',
        'SECTION',
        '2',
        'ENTITIES',
        '0',
        'LINE',
        '8',
        '0',
        '10',
        '0.0',
        '20',
        '0.0',
        '11',
        '100.0',
        '21',
        '50.0',
        '0',
        'ENDSEC',
        '0',
        'EOF'
      ].join('\n')
      await writeFile(dxfPath, dxfContent, 'utf8')
      const svgOut = join(workDir, 'cizim.svg')
      await exportFileToFormat({
        sourcePath: dxfPath,
        outputPath: svgOut,
        targetFormat: 'svg',
        runtime
      })
      const svgText = await readFile(svgOut, 'utf8')
      expect(svgText).toContain('<svg')
      expect(svgText).toContain('<line')
    })

    it('bilinmeyen ikili dosyalar için evrensel arşiv, HEX ve Base64 dönüşümleri sunar ve baytları korur', async () => {
      const binPath = join(workDir, 'payload.unknownbin')
      const rawBytes = Buffer.from([0xde, 0xad, 0xbe, 0xef, 0x00, 0x41, 0x7a, 0xff])
      await writeFile(binPath, rawBytes)

      const info = await inspectSourceFileForExport(binPath)
      const targetFormats = collectTargetsForFile(info, runtime).map((item) => item.targetFormat)
      expect(targetFormats).toEqual(
        expect.arrayContaining(['zip', 'tar.gz', '7z', 'hex.txt', 'base64.txt'])
      )

      const hexPath = join(workDir, 'payload.hex.txt')
      const b64Path = join(workDir, 'payload.base64.txt')
      const zipPath = join(workDir, 'payload.zip')

      await exportFileToFormat({
        sourcePath: binPath,
        outputPath: hexPath,
        targetFormat: 'hex.txt',
        runtime
      })
      await exportFileToFormat({
        sourcePath: binPath,
        outputPath: b64Path,
        targetFormat: 'base64.txt',
        runtime
      })
      await exportFileToFormat({
        sourcePath: binPath,
        outputPath: zipPath,
        targetFormat: 'zip',
        runtime
      })

      expect(await readFile(hexPath, 'utf8')).toContain('de ad be ef 00 41 7a ff')
      const decoded = Buffer.from((await readFile(b64Path, 'utf8')).replace(/\s+/g, ''), 'base64')
      expect(decoded.equals(rawBytes)).toBe(true)

      const unzipped = unzipSync(new Uint8Array(await readFile(zipPath)))
      expect(Buffer.from(unzipped['payload.unknownbin']).equals(rawBytes)).toBe(true)
    })
  })
})
