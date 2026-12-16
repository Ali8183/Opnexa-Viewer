import { createHash, createSign, generateKeyPairSync } from 'node:crypto'
import { spawn, spawnSync } from 'node:child_process'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron as electron, expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { DatabaseSync } from 'node:sqlite'
import { strToU8, zipSync } from 'fflate'
import { PNG } from 'pngjs'
import * as XLSX from 'xlsx'
import { runExecutable } from '../src/main/tools/run'
import { getImagePageCount } from '../src/main/imageMagick'
import { resolveToolPath } from '../src/main/tools/registry'
import { ComponentManager } from '../src/main/components/manager'
import { ConversionCache } from '../src/main/convert/cache'
import { convertOfficeFile } from '../src/main/office/conversion'

const root = resolve('.')
const screenshots = join(root, 'e2e-screenshots')
const electronLaunchGpuArgs = [
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist'
]
const darwinGpuArgCandidates: string[][] = [
  [
    '--disable-features=SkiaGraphite',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--disable-gpu-sandbox',
    '--ignore-gpu-blocklist'
  ],
  ['--disable-features=SkiaGraphite', '--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'],
  [
    '--disable-features=SkiaGraphite',
    '--use-gl=angle',
    '--use-angle=metal',
    '--ignore-gpu-blocklist'
  ],
  [
    '--disable-features=SkiaGraphite',
    '--in-process-gpu',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist'
  ],
  [
    '--disable-gpu',
    '--disable-features=SkiaGraphite',
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--disable-gpu-sandbox',
    '--ignore-gpu-blocklist'
  ],
  ['--ignore-gpu-blocklist']
]
const appRequire = createRequire(join(root, 'package.json'))
const imageMagickRuntime = { projectRoot: root, platform: 'win32', arch: 'x64' } as const
const hasLocalMagick = existsSync(join(root, 'resources', 'bin', 'imagemagick', 'magick.exe'))
let localFfmpegBinDir: string | null = null
let fixtures: Record<string, string>
let fixtureDirectory: string
let app: ElectronApplication
let page: Page
let closingApp = false
const consoleErrors: string[] = []
let electronOutput = ''
let mockComponentServer: Server | null = null
let userDataDir = ''
let allowCrashConsoleError = false

test.beforeAll(async () => {
  test.setTimeout(120_000)
  await mkdir(screenshots, { recursive: true })
  fixtureDirectory = await mkdtemp(join(tmpdir(), 'every-file-e2e-'))
  const paths: Record<string, string> = {}

  paths.txt = await writeFixture('sample.txt', 'E2E Monaco visible content\nSecond line.')
  paths.json = await writeFixture('sample.json', JSON.stringify({ e2e: 'JSON viewer content' }))
  const png = new PNG({ width: 512, height: 384 })
  for (let y = 0; y < png.height; y += 1) {
    for (let x = 0; x < png.width; x += 1) {
      const offset = (png.width * y + x) * 4
      png.data[offset] = Math.round((x / png.width) * 255)
      png.data[offset + 1] = Math.round((y / png.height) * 255)
      png.data[offset + 2] = (x + y) % 32 < 16 ? 60 : 220
      png.data[offset + 3] = 255
    }
  }
  paths.png = await writeFixture('sample.png', PNG.sync.write(png))
  paths.tga = await writeFixture('sample.tga', createMinimalTgaFixture(128, 96))
  // Görüntülenemeyen küçük HEIC başlık örneği (ImageMagick bileşen istemini test etmek için)
  paths.heic = await writeFixture(
    'sample.heic',
    Buffer.concat([
      Buffer.from([0x00, 0x00, 0x00, 0x18]),
      Buffer.from('ftypheic'),
      Buffer.alloc(4),
      Buffer.from('mif1heic')
    ])
  )

  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  for (const text of ['PDF page one', 'PDF page two']) {
    const pdfPage = pdf.addPage([612, 792])
    pdfPage.drawText(text, { x: 48, y: 720, size: 24, font })
  }
  paths.pdf = await writeFixture('sample.pdf', Buffer.from(await pdf.save()))

  paths.zip = await writeFixture(
    'sample.zip',
    Buffer.from(zipSync({ 'folder/inside.txt': strToU8('Listed without extraction') }))
  )
  paths.epub = await writeFixture(
    'book.epub',
    Buffer.from(
      zipSync(
        {
          mimetype: strToU8('application/epub+zip'),
          'META-INF/container.xml': strToU8(
            '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
          ),
          'OEBPS/content.opf': strToU8(
            '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">test-id</dc:identifier><dc:title>E2E EPUB Book</dc:title><dc:language>en</dc:language></metadata><manifest><item id="nav" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="chapter" href="chapter.xhtml" media-type="application/xhtml+xml"/></manifest><spine toc="nav"><itemref idref="chapter"/></spine></package>'
          ),
          'OEBPS/toc.ncx': strToU8(
            '<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="test-id"/></head><docTitle><text>E2E EPUB Book</text></docTitle><navMap><navPoint id="nav-1" playOrder="1"><navLabel><text>First Chapter</text></navLabel><content src="chapter.xhtml"/></navPoint></navMap></ncx>'
          ),
          'OEBPS/chapter.xhtml': strToU8(
            '<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><body><h1>First chapter</h1><p>E2E offline EPUB content.</p></body></html>'
          )
        },
        { level: 0 }
      )
    )
  )
  paths.docx = await writeFixture(
    'Office Türkçe &; belgesi.docx',
    Buffer.from(
      zipSync(
        {
          '[Content_Types].xml': strToU8(
            '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>'
          ),
          'word/document.xml': strToU8(
            '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>E2E DOCX lightweight preview</w:t></w:r></w:p></w:body></w:document>'
          )
        },
        { level: 0 }
      )
    )
  )
  paths.xlsx = join(fixtureDirectory, 'sample.xlsx')
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.aoa_to_sheet([
      ['Name', 'Value'],
      ['Spreadsheet E2E content', 42]
    ]),
    'Summary'
  )
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([['Second sheet']]), 'Details')
  await writeFile(paths.xlsx, XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }))
  paths.pptx = await writeFixture(
    'sample.pptx',
    Buffer.from(
      zipSync(
        {
          'ppt/slides/slide1.xml': strToU8(
            '<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:t>Presentation E2E title</a:t><a:t>Presentation E2E body</a:t></p:sld>'
          ),
          'ppt/notesSlides/notesSlide1.xml': strToU8(
            '<p:notes xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:t>Presentation E2E speaker notes</a:t></p:notes>'
          )
        },
        { level: 0 }
      )
    )
  )
  paths.legacyDoc = await writeFixture(
    'legacy-document.doc',
    Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00, 0x01])
  )
  paths.legacyPpt = await writeFixture(
    'legacy-presentation.ppt',
    Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00, 0x01])
  )
  paths.ttf = await writeFixture(
    'Türkçe font örneği.ttf',
    await readFile(
      join(root, 'node_modules', 'pdfjs-dist', 'standard_fonts', 'LiberationSans-Regular.ttf')
    )
  )
  paths.unknown = await writeFixture(
    'unknown.bin',
    Buffer.from([0x00, 0xff, 0x80, 0x02, 0xfe, 0x00, 0x91, 0xc3])
  )
  paths.stl = await writeFixture(
    'triangle.stl',
    `solid triangle
facet normal 0 0 1
outer loop
vertex 0 0 0
vertex 1 0 0
vertex 0 1 0
endloop
endfacet
endsolid triangle
`
  )
  paths.obj = await writeFixture('triangle.obj', 'o Triangle\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n')
  paths.sqlite = join(fixtureDirectory, 'sample.sqlite')
  const testDatabase = new DatabaseSync(paths.sqlite)
  testDatabase.exec(
    "CREATE TABLE places (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO places VALUES (1, 'E2E database row'), (2, 'Second place');"
  )
  testDatabase.close()
  paths.geojson = await writeFixture(
    'features.geojson',
    JSON.stringify({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { name: 'E2E GIS feature', category: 'test' },
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [10, 10],
                [20, 10],
                [20, 20],
                [10, 20],
                [10, 10]
              ]
            ]
          }
        }
      ]
    })
  )
  paths.cbz = await writeFixture(
    'comic.cbz',
    Buffer.from(zipSync({ 'pages/001.png': new Uint8Array(await readFile(paths.png)) }))
  )
  paths.pe = await writeFixture('sample.exe', createMinimalPe64Fixture())
  paths.elf = await writeFixture('sample.elf', createMinimalElf64Fixture())
  paths.iso = await writeFixture('sample.iso', createIso9660Fixture('E2E_DISC'))
  const uniformBlock = Buffer.from(Array.from({ length: 512 }, (_, index) => index % 256))
  paths.analysisBin = await writeFixture(
    'analysis-test.bin',
    Buffer.concat([
      Buffer.from([0xff, 0x00, 0xfe, 0x80, 0x00]),
      Buffer.from('VisibleAnalysisString', 'ascii'),
      Buffer.alloc(256, 0x00),
      uniformBlock
    ])
  )
  paths.dxf = await writeFixture('sample.dxf', createMinimalDxfFixture())
  paths.corruptDxf = await writeFixture('broken.dxf', 'INVALID DXF CONTENT')
  paths.fits = await writeFixture('image.fits', createMinimalFitsFixture())
  paths.npy = await writeFixture('weights.npy', createMinimalNpyFixture())
  paths.pkl = await writeFixture('unsafe.pkl', Buffer.from([0x80, 0x04, 0x95, 0x00]))
  paths.eml = await writeFixture(
    'sample.eml',
    [
      'From: sender@example.com',
      'To: reader@example.com',
      'Subject: E2E Email Test',
      'Content-Type: multipart/mixed; boundary="E2E_BOUND"',
      '',
      '--E2E_BOUND',
      'Content-Type: text/html; charset="utf-8"',
      '',
      '<p>E2E Email Body</p><script>window.__xss=1</script>',
      '--E2E_BOUND',
      'Content-Type: application/pdf',
      'Content-Disposition: attachment; filename="report.pdf"',
      '',
      '%PDF-1.4',
      '--E2E_BOUND--'
    ].join('\r\n')
  )
  paths.crt = await writeFixture('cert.crt', createSelfSignedCertDerFixture())
  paths.rtf = await writeFixture(
    'sample.rtf',
    '{\\rtf1\\ansi{\\fonttbl{\\f0 Arial;}}\\uc1 E2E RTF \\u246?nizleme metni}'
  )
  paths.md = await writeFixture(
    'sample.md',
    '# E2E Markdown Başlık\n\nMetin <script>window.__mdXss=1</script> **kalın**.\n\n- İlk öğe\n'
  )
  paths.html = await writeFixture(
    'sample.html',
    '<!doctype html><html><body><h1>E2E HTML Önizleme</h1><img src="https://example.invalid/ping.png"><script>window.top.__htmlXss=1</script></body></html>'
  )
  paths.ipynb = await writeFixture(
    'sample.ipynb',
    JSON.stringify({
      cells: [
        { cell_type: 'markdown', source: ['# Notebook Başlık'] },
        {
          cell_type: 'code',
          execution_count: 1,
          source: ['print("merhaba")'],
          outputs: [{ text: ['merhaba\n'] }]
        }
      ]
    })
  )
  paths.diff = await writeFixture(
    'sample.diff',
    'diff --git a/app.ts b/app.ts\n--- a/app.ts\n+++ b/app.ts\n@@ -1,2 +1,2 @@\n-oldLine()\n+newLine()\n contextLine()\n'
  )
  paths.xml = await writeFixture(
    'sample.xml',
    '<?xml version="1.0"?><catalog><book id="1">Türkçe Başlık</book></catalog>'
  )
  paths.treeJson = await writeFixture(
    'tree-sample.json',
    JSON.stringify({ app: 'OpnexaViewer', features: ['tree', 'inspect'] })
  )
  paths.eps = await writeFixture(
    'sample.eps',
    '%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 100 100\nshowpage\n%%EOF\n'
  )
  paths.ppm = await writeFixture(
    'sample.ppm',
    Buffer.concat([
      Buffer.from('P6 2 2 255\n', 'ascii'),
      Buffer.from([255, 0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 0])
    ])
  )
  paths.mbox = await writeFixture(
    'sample.mbox',
    'From alice@example.com Sat Dec 06 10:00:00 2026\nFrom: Alice <alice@example.com>\nSubject: E2E MBOX İleti\nDate: Sat, 6 Dec 2026\n\nMerhaba E2E mbox özeti\n'
  )
  paths.wav = await writeFixture('sample.wav', createWaveFile())
  paths.avi = await writeFixture(
    'örnek boşluk &; tırnak.avi',
    createMinimalAviFixture(128, 96, 8, 8)
  )
  paths.tiff = await writeFixture('metadata sample.tiff', createMinimalTwoPageTiffFixture(128, 96))
  try {
    const exifToolPath = appRequire(
      process.platform === 'win32' ? 'exiftool-vendored.exe' : 'exiftool-vendored.pl'
    ) as string
    await runExecutable(
      exifToolPath,
      ['-overwrite_original', '-Make=E2E Camera', '-Model=E2E Metadata Test', paths.png],
      { timeoutMs: 30_000 }
    )
  } catch {
    // ExifTool opsiyonel ortam eksikliği durumunda PNG önizlemesini engellemez
  }
  await rm(join(tmpdir(), 'OpnexaViewer', 'test-components'), {
    recursive: true,
    force: true
  })

  // Yerel sahte HTTP bileşen ve sürüm denetimi sunucusu
  const sevenZipPath = resolveToolPath('7z', { projectRoot: root })
  let magickArchiveBytes: Buffer | null = null
  let magickArchiveSha256 = ''
  if (hasLocalMagick && sevenZipPath) {
    const magickArchivePath = join(fixtureDirectory, 'imagemagick-component.7z')
    const magickDir = join(root, 'resources', 'bin', 'imagemagick')
    const archiveInputs = [
      'magick.exe',
      'colors.xml',
      'configure.xml',
      'delegates.xml',
      'english.xml',
      'locale.xml',
      'log.xml',
      'mime.xml',
      'thresholds.xml',
      'type.xml',
      'sRGB.icc'
    ].map((name) => join(magickDir, name))
    await runExecutable(sevenZipPath, ['a', '-y', '-mx=1', magickArchivePath, ...archiveInputs], {
      timeoutMs: 60_000
    })
    magickArchiveBytes = await readFile(magickArchivePath)
    magickArchiveSha256 = createHash('sha256').update(magickArchiveBytes).digest('hex')
  }

  localFfmpegBinDir = await findLocalFfmpegBinDir()
  let ffmpegArchiveBytes: Buffer | null = null
  let ffmpegArchiveSha256 = ''
  if (localFfmpegBinDir && sevenZipPath) {
    const ffmpegArchivePath = join(fixtureDirectory, 'ffmpeg-component.7z')
    await runExecutable(
      sevenZipPath,
      ['a', '-y', '-mx=1', ffmpegArchivePath, join(localFfmpegBinDir, '*')],
      { timeoutMs: 120_000 }
    )
    ffmpegArchiveBytes = await readFile(ffmpegArchivePath)
    ffmpegArchiveSha256 = createHash('sha256').update(ffmpegArchiveBytes).digest('hex')
  }

  mockComponentServer = createServer((req, res) => {
    if (req.url === '/imagemagick.7z' && magickArchiveBytes) {
      res.writeHead(200, {
        'content-type': 'application/x-7z-compressed',
        'content-length': magickArchiveBytes.length
      })
      res.end(magickArchiveBytes)
      return
    }
    if (req.url === '/ffmpeg.7z' && ffmpegArchiveBytes) {
      res.writeHead(200, {
        'content-type': 'application/x-7z-compressed',
        'content-length': ffmpegArchiveBytes.length
      })
      res.end(ffmpegArchiveBytes)
      return
    }
    if (req.url === '/repos/Ali8183/Opnexa-Viewer/releases/latest') {
      const json = JSON.stringify({ tag_name: 'v1.0.0', body: 'Initial release' })
      res.writeHead(200, {
        'content-type': 'application/json',
        'content-length': Buffer.byteLength(json)
      })
      res.end(json)
      return
    }
    res.writeHead(404)
    res.end()
  })
  await new Promise<void>((resolveListen) =>
    mockComponentServer!.listen(0, '127.0.0.1', resolveListen)
  )
  const mockAddress = mockComponentServer.address() as AddressInfo
  userDataDir = join(fixtureDirectory, 'user-data')
  await mkdir(userDataDir, { recursive: true })

  const launchEnv: Record<string, string | undefined> = {
    ...process.env,
    NODE_ENV: 'test',
    TEST_USER_DATA_DIR: userDataDir,
    TEST_UPDATE_CHECK_API_URL: `http://127.0.0.1:${mockAddress.port}`,
    ...(magickArchiveBytes
      ? {
          TEST_IMAGEMAGICK_COMPONENT_URL: `http://127.0.0.1:${mockAddress.port}/imagemagick.7z`,
          TEST_IMAGEMAGICK_COMPONENT_SHA256: magickArchiveSha256,
          TEST_IMAGEMAGICK_COMPONENT_SIZE: String(magickArchiveBytes.length)
        }
      : {}),
    ...(ffmpegArchiveBytes
      ? {
          TEST_FFMPEG_COMPONENT_URL: `http://127.0.0.1:${mockAddress.port}/ffmpeg.7z`,
          TEST_FFMPEG_COMPONENT_SHA256: ffmpegArchiveSha256,
          TEST_FFMPEG_COMPONENT_SIZE: String(ffmpegArchiveBytes.length)
        }
      : {})
  }
  delete launchEnv.ELECTRON_RUN_AS_NODE
  const gpuCandidates =
    process.platform === 'darwin' ? darwinGpuArgCandidates : [electronLaunchGpuArgs]

  for (let index = 0; index < gpuCandidates.length; index += 1) {
    const candidateArgs = gpuCandidates[index]
    const isLastCandidate = index === gpuCandidates.length - 1
    electronOutput = ''
    const candidateApp = await electron.launch({
      args: [...candidateArgs, join(root, 'out', 'main', 'index.js')],
      env: launchEnv
    })
    candidateApp.process().stdout?.on('data', (chunk: Buffer) => {
      electronOutput = `${electronOutput}${chunk.toString('utf8')}`.slice(-8000)
    })
    candidateApp.process().stderr?.on('data', (chunk: Buffer) => {
      electronOutput = `${electronOutput}${chunk.toString('utf8')}`.slice(-8000)
    })

    let candidatePage: Page
    try {
      candidatePage = await candidateApp.firstWindow()
    } catch (error) {
      await candidateApp.close().catch(() => {})
      if (!isLastCandidate) continue
      throw new Error(
        `Electron penceresi açılamadı: ${error instanceof Error ? error.message : String(error)}\n${electronOutput}`,
        { cause: error }
      )
    }

    if (process.platform === 'darwin') {
      const hasWebGl = await candidatePage
        .evaluate(() => {
          const canvas = document.createElement('canvas')
          return Boolean(
            canvas.getContext('webgl2') ??
            canvas.getContext('webgl') ??
            canvas.getContext('experimental-webgl')
          )
        })
        .catch(() => false)

      if (hasWebGl) {
        console.log('[E2E macOS WebGL] active args:', candidateArgs.join(' '))
        app = candidateApp
        page = candidatePage
        break
      }

      if (!isLastCandidate) {
        await candidateApp.close().catch(() => {})
        continue
      }

      const gpuStatus = await candidateApp
        .evaluate(({ app: electronApp }) => electronApp.getGPUFeatureStatus())
        .catch(() => null)
      console.error('[E2E macOS WebGL] no candidate worked. gpuStatus:', gpuStatus, electronOutput)
    }

    app = candidateApp
    page = candidatePage
    break
  }

  consoleErrors.length = 0
  app.process().on('exit', (code, signal) => {
    if (process.platform === 'darwin' && !closingApp) {
      electronOutput = `${electronOutput}\n[exit code=${code} signal=${signal}]`.slice(-8000)
    }
    if (process.env.RUN_REAL_LO_E2E === '1' && !closingApp) {
      consoleErrors.push(
        `Electron exited during opt-in LibreOffice E2E (code=${code}, signal=${signal}).\n${electronOutput}`
      )
    }
  })
  page.on('console', (message) => {
    if (message.type() === 'error') {
      const text = message.text()
      if (
        text.includes('Test amaçlı görüntüleyici çökmesi') ||
        text.includes('ViewerErrorBoundary') ||
        (allowCrashConsoleError && text.includes('Minified React error'))
      ) {
        return
      }
      consoleErrors.push(text)
    }
  })
  page.on('pageerror', (error) => {
    if (error.message.includes('Test amaçlı görüntüleyici çökmesi')) return
    consoleErrors.push(error.message)
  })
  await page.waitForSelector('.toolbar')

  fixtures = paths
})

test.afterAll(async () => {
  closingApp = true
  if (app) await app.close()
  if (mockComponentServer) {
    await new Promise<void>((resolveClose) => mockComponentServer!.close(() => resolveClose()))
  }
  if (fixtureDirectory) await rm(fixtureDirectory, { recursive: true, force: true })
  await rm(join(tmpdir(), 'OpnexaViewer', 'test-components'), {
    recursive: true,
    force: true
  })
  expect(consoleErrors, `Unexpected renderer console errors:\n${consoleErrors.join('\n')}`).toEqual(
    []
  )
})

async function writeFixture(name: string, content: string | Buffer): Promise<string> {
  const path = join(fixtureDirectory, name)
  await writeFile(path, content)
  return path
}

function createWaveFile(): Buffer {
  const samples = 800
  const data = Buffer.alloc(samples * 2)
  for (let index = 0; index < samples; index += 1) {
    data.writeInt16LE(Math.round(Math.sin((index / 8000) * Math.PI * 2 * 440) * 5000), index * 2)
  }

  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + data.length, 4)
  header.write('WAVE', 8)
  header.write('fmt ', 12)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(8000, 24)
  header.writeUInt32LE(16000, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(data.length, 40)
  return Buffer.concat([header, data])
}

async function dropFileOn(
  targetPage: Page,
  path: string,
  screenshotName: string,
  viewer: string
): Promise<void> {
  await targetPage.evaluate(() => {
    document.querySelector('#e2e-drop-source')?.remove()
    const input = document.createElement('input')
    input.id = 'e2e-drop-source'
    input.type = 'file'
    input.style.position = 'fixed'
    input.style.opacity = '0'
    document.body.append(input)
  })
  await targetPage.locator('#e2e-drop-source').setInputFiles(path)
  await targetPage.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>('#e2e-drop-source')
    const rootElement = document.querySelector('main.app')
    if (!input?.files?.[0] || !rootElement) throw new Error('E2E file drop target missing')
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(input.files[0])
    rootElement.dispatchEvent(
      new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer })
    )
  })
  await expect(targetPage.getByText('Dosyayı bırakın')).toBeVisible()
  await targetPage.screenshot({ path: join(screenshots, `${screenshotName}-drag.png`) })
  await targetPage.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>('#e2e-drop-source')
    const rootElement = document.querySelector('main.app')
    if (!input?.files?.[0] || !rootElement) throw new Error('E2E file drop target missing')
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(input.files[0])
    rootElement.dispatchEvent(
      new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer })
    )
  })
  await expect(targetPage.getByText(`Görüntüleyici: ${viewer}`, { exact: true })).toBeVisible()
}

async function dropFile(path: string, screenshotName: string, viewer: string): Promise<void> {
  return dropFileOn(page, path, screenshotName, viewer)
}

async function capture(name: string): Promise<void> {
  await page.screenshot({ path: join(screenshots, `${name}.png`) })
}

test('Monaco renders text and JSON files via drag and drop', async () => {
  await dropFile(fixtures.txt, 'text', 'TextViewer')
  await expect(page.locator('.monaco-editor')).toBeVisible()
  await expect(page.locator('.view-lines')).toContainText('E2E Monaco visible content')
  await capture('text')

  await dropFile(fixtures.json, 'json', 'TextViewer')
  await expect(page.locator('.monaco-editor')).toBeVisible()
  await expect(page.locator('.view-lines')).toContainText('JSON viewer content')
  await capture('json')
})

test('ImageViewer loads pixels and zoom/fit controls work', async () => {
  await dropFile(fixtures.png, 'image', 'ImageViewer')
  const image = page.getByRole('img', { name: 'sample.png' })
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBe(512)

  const zoom = page.getByText(/\d+%/).last()
  const before = await zoom.textContent()
  const viewport = page.locator('.image-viewport')
  for (let step = 0; step < 6; step += 1) {
    await viewport.dispatchEvent('wheel', { deltaY: -100 })
  }
  await expect(zoom).not.toHaveText(before ?? '')
  const bounds = await viewport.boundingBox()
  if (!bounds) throw new Error('Image viewport is not visible.')
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)
  await page.mouse.down()
  await page.mouse.move(bounds.x + bounds.width / 2 - 100, bounds.y + bounds.height / 2 - 100)
  await page.mouse.up()
  await expect.poll(() => viewport.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Sığdır' }).click()
  await expect.poll(() => viewport.evaluate((element) => element.scrollTop)).toBe(0)
  await expect(zoom).toBeVisible()
  await capture('image')
})

test('PDF pages render and page navigation/zoom work', async () => {
  await dropFile(fixtures.pdf, 'pdf', 'PdfViewer')
  await expect(page.getByTestId('pdf-page-count')).toHaveText('Sayfa 1 / 2')
  await expect
    .poll(() =>
      page.getByTestId('pdf-page-canvas').evaluate((canvas: HTMLCanvasElement) => canvas.width)
    )
    .toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Sonraki sayfa' }).click()
  await expect(page.getByTestId('pdf-page-count')).toHaveText('Sayfa 2 / 2')
  await page.getByRole('button', { name: 'Yakınlaştır' }).click()
  await expect(page.getByText('125%')).toBeVisible()
  await capture('pdf')
})

test('audio loads and unsupported AVI playback offers FFmpeg optional component prompt', async () => {
  await dropFile(fixtures.wav, 'audio', 'MediaViewer')
  const audio = page.getByTestId('audio-player')
  await expect(audio).toHaveAttribute('src', /^app-file:\/\/.+\/media$/)
  await expect
    .poll(() => audio.evaluate((element: HTMLAudioElement) => element.readyState))
    .toBeGreaterThan(0)
  await capture('audio')

  await dropFile(fixtures.avi, 'video', 'MediaViewer')
  const video = page.getByTestId('video-player')
  await expect(video).toHaveAttribute('src', /^app-file:\/\/.+\/media$/)
  await expect(video).toBeVisible()
  const mediaPrompt = page.locator('.media-component-prompt')
  await expect(mediaPrompt).toBeVisible()
  if (process.platform === 'darwin') {
    await expect(mediaPrompt).toContainText('yapılandırılmadı')
  } else {
    await expect(mediaPrompt).toContainText('FFmpeg bileşeni gerekli')
    await expect(mediaPrompt.getByRole('button', { name: 'İndir' })).toBeVisible()
  }
  await mediaPrompt.getByRole('button', { name: 'Hex olarak aç' }).click()
  await expect(page.getByText('Görüntüleyici: HexViewer', { exact: true })).toBeVisible()
  await expect(page.locator('.hex-viewer')).toBeVisible()
  await capture('video')

  await dropFile(fixtures.txt, 'hex-toggle', 'TextViewer')
  await page.getByRole('button', { name: 'Hex olarak aç' }).click()
  await expect(page.getByText('Görüntüleyici: HexViewer', { exact: true })).toBeVisible()
  await expect(page.locator('.hex-viewer')).toBeVisible()
  await capture('hex-toggle')

  while ((await page.locator('.tab-close-btn').count()) > 0) {
    await page.locator('.tab-close-btn').first().click()
  }
})

test('FFmpeg installs from mock server and converts an AVI with shell metacharacters into MP4', async () => {
  test.skip(
    !localFfmpegBinDir,
    'Requires local FFmpeg LGPL binaries to serve from mock HTTP server.'
  )
  await dropFile(fixtures.avi, 'converted-avi', 'MediaViewer')
  const mediaPrompt = page.locator('.media-component-prompt')
  await expect(mediaPrompt).toContainText('FFmpeg bileşeni gerekli')
  await mediaPrompt.getByRole('button', { name: 'İndir' }).click()

  const video = page.getByTestId('video-player')
  await expect
    .poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState), {
      timeout: 60_000
    })
    .toBeGreaterThan(0)
  await expect
    .poll(() => video.evaluate((element: HTMLVideoElement) => element.duration))
    .toBeGreaterThan(0)
  await expect(video).toHaveAttribute('src', /^app-file:\/\/.+\/media$/)
  await capture('converted-avi')
})

test('without ImageMagick, TIFF converts via FFmpeg (or prompts) while HEIC/TGA prompt or fall back to Hex', async () => {
  const initialMagick = await page.evaluate(async () =>
    (await window.api.getToolStatuses()).find((tool) => tool.id === 'magick')
  )
  expect(initialMagick?.installed).toBe(false)

  await dropFile(fixtures.tiff, 'tiff-ffmpeg-fallback', 'ImageViewer')
  if (localFfmpegBinDir) {
    // FFmpeg bileşeni önceki testte kurulduğu için TIFF ilk sayfası PNG olarak açılabilmeli
    await page.getByRole('button', { name: 'PNG’ye dönüştür' }).click()
    const tiffImage = page.locator('.image-viewport img')
    await expect
      .poll(() => tiffImage.evaluate((element: HTMLImageElement) => element.naturalWidth))
      .toBe(128)
  } else {
    const tiffPrompt = page.locator('.image-component-prompt')
    await expect(tiffPrompt).toBeVisible()
    await tiffPrompt.getByRole('button', { name: 'Hex olarak aç' }).click()
    await expect(page.locator('.hex-viewer')).toBeVisible()
  }

  // HEIC açılınca bileşen indirme istemi (Win64) veya yapılandırılmadı (Linux/Mac) + Hex fallback sunmalı
  await dropFile(fixtures.heic, 'heic-prompt', 'ImageViewer')
  const heicPrompt = page.locator('.image-component-prompt')
  if (process.platform === 'win32') {
    await expect(heicPrompt).toContainText('Bu dosya için ImageMagick bileşeni gerekli')
    await expect(heicPrompt.getByRole('button', { name: 'İndir' })).toBeVisible()
  } else {
    await expect(heicPrompt).toContainText('yapılandırılmadı')
  }
  await heicPrompt.getByRole('button', { name: 'Hex olarak aç' }).click()
  await expect(page.getByText('Görüntüleyici: HexViewer', { exact: true })).toBeVisible()
  await expect(page.locator('.hex-viewer')).toBeVisible()
  await capture('heic-component-hex')

  if (hasLocalMagick) {
    // TGA için indirme istemi üzerinden yerel sahte sunucudan ImageMagick kurulup dönüşüm tamamlanmalı
    await dropFile(fixtures.tga, 'tga-prompt', 'ImageViewer')
    const tgaPrompt = page.locator('.image-component-prompt')
    await expect(tgaPrompt).toContainText('Bu dosya için ImageMagick bileşeni gerekli')
    await tgaPrompt.getByRole('button', { name: 'İndir' }).click()
    const tgaImage = page.locator('.image-viewport img')
    await expect
      .poll(() => tgaImage.evaluate((element: HTMLImageElement) => element.naturalWidth), {
        timeout: 30_000
      })
      .toBe(128)
    await capture('converted-tga')
  }

  // Sonraki TIFF ve TGA testlerinin temiz sekmelerle başlaması için bu testte açılan sekmeleri kapat
  while ((await page.locator('.tab-close-btn').count()) > 0) {
    await page.locator('.tab-close-btn').first().click()
  }
})

test('TIFF pages render and metadata loads in the details panel', async () => {
  test.skip(!hasLocalMagick, 'Requires local ImageMagick archive.')
  expect(await getImagePageCount(fixtures.tiff, imageMagickRuntime)).toBe(2)
  await dropFile(fixtures.tiff, 'tiff', 'ImageViewer')
  await expect(page.getByText(/ImageMagick ile PNG’ye dönüştürmeyi/)).toBeVisible()
  const magickStatus = await page.evaluate(async () =>
    (await window.api.getToolStatuses()).find((tool) => tool.id === 'magick')
  )
  expect(magickStatus?.installed).toBe(true)
  const conversionInfo = await page.evaluate(async (path) => {
    const result = await window.api.convertImage(path, 0, 'tiff-page-count-check')
    return { pageCount: result.pageCount, pageIndex: result.pageIndex }
  }, fixtures.tiff)
  expect(conversionInfo).toEqual({ pageCount: 2, pageIndex: 0 })
  await page.getByRole('button', { name: 'PNG’ye dönüştür' }).click()
  const image = page.locator('.image-viewport img')
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBe(128)
  await expect(page.getByText('Sayfa 1/2')).toBeVisible()
  await capture('converted-tiff-page1')
  await page.getByRole('button', { name: 'Sonraki sayfa' }).click()
  await expect(page.getByText('Sayfa 2/2')).toBeVisible()
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBe(128)
  await capture('converted-tiff-page2')

  await dropFile(fixtures.png, 'image-metadata', 'ImageViewer')
  await page.getByRole('button', { name: 'Dosya Hakkında', exact: true }).click()
  const metadataPanel = page.getByRole('complementary', { name: 'Dosya Hakkında' })
  await expect(metadataPanel.getByText('E2E Camera')).toBeVisible()
  await expect(metadataPanel.getByText('E2E Metadata Test')).toBeVisible()
  await metadataPanel.getByRole('searchbox').fill('E2E Camera')
  await expect(metadataPanel.getByText('E2E Camera')).toBeVisible()
  await capture('tiff-metadata')
})

test('ImageMagick converts a TGA image into a visible PNG preview', async () => {
  test.skip(!hasLocalMagick, 'Requires local ImageMagick archive.')
  await dropFile(fixtures.tga, 'tga', 'ImageViewer')
  await expect(page.getByText('Format: tga')).toBeVisible()
  await page.getByRole('button', { name: 'PNG’ye dönüştür' }).click()
  const image = page.locator('.image-viewport img')
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBe(128)
  await capture('converted-tga')
})

test('FontViewer parses and renders the open-license Liberation Sans TTF font', async () => {
  await dropFile(fixtures.ttf, 'font', 'FontViewer')
  await expect(page.locator('.font-details')).toContainText('Liberation Sans')
  await expect(page.locator('.font-preview')).toContainText('Çok güzel bir şöför')
  await expect(page.locator('.font-viewer [role="alert"]')).toHaveCount(0)
  await expect(page.locator('.font-preview')).toHaveCSS('font-family', /Liberation Sans/)
  await expect(page.locator('.font-glyph-grid span').first()).toBeVisible()
  await page.getByRole('textbox', { name: 'Önizleme metni' }).fill('Özel metin ğüşiöç')
  await expect(page.locator('.font-preview')).toContainText('Özel metin ğüşiöç')
  await capture('font')
})

test('EbookViewer opens an EPUB with its table of contents in a sandboxed frame', async () => {
  await dropFile(fixtures.epub, 'epub', 'EbookViewer')
  await expect(page.getByRole('heading', { name: 'E2E EPUB Book' })).toBeVisible()
  const frame = page.locator('.ebook-chapter-frame')
  await expect(frame).toHaveAttribute('sandbox', '')
  await expect(frame).toHaveAttribute('srcdoc', /default-src 'none'/)
  await expect(frame).toHaveAttribute('srcdoc', /E2E offline EPUB content/)
  await expect(page.getByLabel('İçindekiler')).toBeVisible()
  await capture('epub')
})

test('ModelViewer renders STL and OBJ meshes with software WebGL', async () => {
  for (const [fixture, screenshot] of [
    [fixtures.stl, 'model-stl'],
    [fixtures.obj, 'model-obj']
  ]) {
    await dropFile(fixture, screenshot, 'ModelViewer')
    await expect(page.locator('.model-viewer')).toBeVisible()
    await expect(page.locator('.model-metrics')).toContainText('Üçgen:')
    await expect(page.locator('.model-viewer [role="alert"]')).toHaveCount(0)
    const canvas = page.getByLabel('3D model canvas')
    await expect
      .poll(() =>
        canvas.evaluate((element: HTMLCanvasElement) => {
          const gl =
            element.getContext('webgl2') ??
            element.getContext('webgl') ??
            element.getContext('experimental-webgl')
          if (!gl) return -1
          const pixels = new Uint8Array(element.width * element.height * 4)
          gl.readPixels(0, 0, element.width, element.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
          let visiblePixels = 0
          for (let index = 0; index < pixels.length; index += 4) {
            if (
              pixels[index + 3] > 0 &&
              pixels[index] + pixels[index + 1] + pixels[index + 2] > 25
            ) {
              visiblePixels += 1
            }
          }
          return visiblePixels
        })
      )
      .toBeGreaterThan(0)
    await page.getByRole('button', { name: 'Tel kafes' }).click()
    await page.getByRole('button', { name: 'Sığdır' }).click()
    await capture(screenshot)
  }
})

test('DatabaseViewer shows a read-only SQLite table and paged rows', async () => {
  await dropFile(fixtures.sqlite, 'sqlite', 'DatabaseViewer')
  await expect(page.getByRole('combobox', { name: 'Veritabanı tablosu' })).toHaveValue('places')
  await expect(page.getByTestId('database-table')).toContainText('E2E database row')
  await expect(page.getByText('Salt okunur')).toBeVisible()
  await capture('sqlite')
})

test('GISViewer draws GeoJSON and displays selected feature attributes', async () => {
  await dropFile(fixtures.geojson, 'geojson', 'GISViewer')
  const map = page.getByTestId('gis-map')
  await expect(map.locator('path')).toHaveCount(1)
  await expect(map.locator('path').first()).toHaveAttribute('d', /M.*L.*Z/)
  await expect(page.getByRole('heading', { name: 'E2E GIS feature' })).toBeVisible()
  await expect(page.getByText('category', { exact: true })).toBeVisible()
  await capture('geojson')
  await page.getByRole('button', { name: 'Metin olarak aç' }).click()
  await expect(page.getByText('Görüntüleyici: TextViewer', { exact: true })).toBeVisible()
  await expect(page.locator('.view-lines')).toContainText('E2E GIS feature')
})

test('CBZ comics load image pages from the archive without extraction', async () => {
  await dropFile(fixtures.cbz, 'comic', 'EbookViewer')
  const image = page.locator('.comic-page')
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBe(512)
  await expect(page.getByText('Sayfa 1/1')).toBeVisible()
  await capture('comic')
})

test('lightweight Office previews render DOCX, workbook sheets and PPTX notes', async () => {
  await dropFile(fixtures.docx, 'office-docx', 'OfficeViewer')
  const docxFrame = page.frameLocator('.office-document-frame')
  await expect(docxFrame.locator('body')).toContainText('E2E DOCX lightweight preview')
  await expect(page.locator('.office-document-frame')).toHaveAttribute('sandbox', '')
  await capture('office-docx')

  await dropFile(fixtures.xlsx, 'office-xlsx', 'OfficeViewer')
  await expect(page.getByRole('tab', { name: 'Summary' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Summary tablosu' })).toContainText(
    'Spreadsheet E2E content'
  )
  await page.getByRole('tab', { name: 'Details' }).click()
  await expect(page.getByRole('region', { name: 'Details tablosu' })).toContainText('Second sheet')
  await capture('office-xlsx')

  await dropFile(fixtures.pptx, 'office-pptx', 'OfficeViewer')
  await expect(page.getByText('Presentation E2E title')).toBeVisible()
  await expect(page.getByText('Presentation E2E speaker notes')).toBeVisible()
  await capture('office-pptx')
})

test('component screen shows status and unsupported Office file offers Hex fallback', async () => {
  await page.getByRole('button', { name: 'Bileşenler' }).click()
  const dialog = page.getByRole('dialog', { name: 'Bileşenler' })
  await expect(dialog).toContainText('LibreOffice')
  await expect(dialog).toContainText('FFmpeg (LGPL)')
  if (process.platform === 'win32') {
    await expect(dialog).toContainText('Kurulu değil')
  }
  await expect(dialog).toContainText('ImageMagick')
  if (hasLocalMagick) {
    await expect(dialog).toContainText('Kurulu')
  }
  await capture('component-status')
  await dialog.getByRole('button', { name: 'Kapat' }).click()

  await dropFile(fixtures.legacyDoc, 'office-component-prompt', 'OfficeViewer')
  const prompt = page.locator('.office-component-prompt')
  if (process.platform === 'win32') {
    await expect(prompt).toContainText('Bu dosya için LibreOffice bileşeni gerekli')
    await expect(prompt.getByRole('button', { name: 'İndir' })).toBeVisible()
  } else {
    await expect(prompt).toContainText('yapılandırılmadı')
  }
  await capture('office-component-prompt')
  await prompt.getByRole('button', { name: 'Hex olarak aç' }).click()
  await expect(page.getByText('Görüntüleyici: HexViewer', { exact: true })).toBeVisible()
  await expect(page.locator('.hex-viewer')).toBeVisible()
  await capture('office-component-hex')
})

test('legacy .ppt offers LibreOffice download prompt and falls back to HexViewer', async () => {
  await dropFile(fixtures.legacyPpt, 'office-ppt-prompt', 'OfficeViewer')
  const prompt = page.locator('.office-component-prompt')
  if (process.platform === 'win32') {
    await expect(prompt).toContainText('Bu dosya için LibreOffice bileşeni gerekli')
    await expect(prompt.getByRole('button', { name: 'İndir' })).toBeVisible()
  } else {
    await expect(prompt).toContainText('yapılandırılmadı')
  }
  await capture('office-ppt-prompt')
  await prompt.getByRole('button', { name: 'Hex olarak aç' }).click()
  await expect(page.getByText('Görüntüleyici: HexViewer', { exact: true })).toBeVisible()
  await expect(page.locator('.hex-viewer')).toBeVisible()
  await capture('office-ppt-hex')
})

test('archive contents are listed without extracting files', async () => {
  await dropFile(fixtures.zip, 'archive', 'ArchiveViewer')
  await expect(page.getByRole('treeitem').first()).toContainText('folder')
  await expect(page.getByRole('treeitem').last()).toContainText('inside.txt')
  await expect(page.getByRole('treeitem').last()).toContainText('25 B')
  await capture('archive')
})

test('unknown binary files use HexViewer and the information bar stays populated', async () => {
  await dropFile(fixtures.unknown, 'unknown', 'HexViewer')
  await expect(page.locator('.hex-viewer')).toBeVisible()
  await expect(page.locator('.file-info-bar')).toContainText('unknown.bin')
  await awaitNoConsoleErrors()
  await capture('unknown')
})

test('minimal PE and ELF executables open in ExecutableViewer with section details', async () => {
  await dropFile(fixtures.pe, 'executable-pe', 'ExecutableViewer')
  await expect(page.locator('.executable-viewer')).toContainText('x86-64')
  await page.getByRole('tab', { name: /Bölümler/ }).click()
  await expect(page.locator('.executable-viewer')).toContainText('.text')
  await capture('executable-pe')

  await dropFile(fixtures.elf, 'executable-elf', 'ExecutableViewer')
  await expect(page.locator('.executable-viewer')).toContainText('ELF')
  await page.getByRole('tab', { name: /Bölümler/ }).click()
  await expect(page.locator('.executable-viewer')).toContainText('.text')
  await capture('executable-elf')
  await awaitNoConsoleErrors()
})

test('disk image (.iso) opens in DiskImageViewer and shows ISO9660 header info', async () => {
  await dropFile(fixtures.iso, 'disk-image-iso', 'DiskImageViewer')
  await expect(page.locator('.disk-image-viewer')).toContainText('ISO9660')
  await expect(page.locator('.disk-image-viewer')).toContainText('E2E_DISC')
  await capture('disk-image-iso')
  await awaitNoConsoleErrors()
})

test('HexViewer analysis tabs extract strings, plot entropy chart, and compute file hashes', async () => {
  await dropFile(fixtures.analysisBin, 'analysis-hex', 'HexViewer')
  await expect(page.locator('.hex-viewer')).toBeVisible()

  await page.getByRole('tab', { name: 'Strings' }).click()
  await expect(page.locator('.strings-panel')).toContainText('VisibleAnalysisString')
  await capture('analysis-strings')

  await page.getByRole('tab', { name: 'Entropi' }).click()
  const chart = page.locator('.entropy-chart')
  await expect(chart).toBeVisible()
  await expect(chart.locator('polyline')).toHaveAttribute('points', /.+/)
  await expect(page.locator('.entropy-panel')).toContainText('şifreli veya sıkıştırılmış olabilir')
  await capture('analysis-entropy')

  await page.getByRole('tab', { name: 'Bilgi' }).click()
  await expect(page.locator('.analysis-info-panel')).toContainText(/[a-f0-9]{64}/)
  await capture('analysis-info')
  await awaitNoConsoleErrors()
})

test('npm run dev starts Electron cleanly even when ELECTRON_RUN_AS_NODE=1 is set', async () => {
  const devUserDataDir = join(fixtureDirectory, 'dev-user-data')
  await mkdir(devUserDataDir, { recursive: true })
  const isWindows = process.platform === 'win32'
  const devEnv = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: '1',
    TEST_USER_DATA_DIR: devUserDataDir,
    SKIP_SINGLE_INSTANCE_LOCK: '1'
  }
  const child = isWindows
    ? spawn('cmd.exe', ['/d', '/s', '/c', 'npm', 'run', 'dev'], {
        cwd: root,
        env: devEnv
      })
    : spawn('npm', ['run', 'dev'], {
        cwd: root,
        detached: true,
        env: devEnv
      })
  let combinedOutput = ''
  const stripAnsi = (value: string): string =>
    value.replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g'), '')
  child.stdout?.on('data', (chunk: Buffer) => {
    combinedOutput += stripAnsi(chunk.toString('utf8'))
  })
  child.stderr?.on('data', (chunk: Buffer) => {
    combinedOutput += stripAnsi(chunk.toString('utf8'))
  })

  try {
    await expect.poll(() => combinedOutput, { timeout: 25_000 }).toMatch(/http:\/\/localhost:\d+/i)
    await expect.poll(() => combinedOutput, { timeout: 15_000 }).toMatch(/starting electron app/i)
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 2000))
    expect(combinedOutput).not.toContain('bad option')
    expect(child.exitCode).toBeNull()
  } finally {
    if (child.pid) {
      if (isWindows) {
        spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' })
      } else {
        try {
          process.kill(-child.pid, 'SIGTERM')
        } catch {
          child.kill('SIGTERM')
        }
      }
    }
  }
})

test('CadViewer renders DXF geometry on canvas and corrupt DXF falls back to Analiz', async () => {
  await dropFile(fixtures.dxf, 'cad-dxf', 'CadViewer')
  const canvas = page.locator('.cad-canvas')
  await expect(canvas).toBeVisible()
  await expect(page.locator('.cad-layers')).toContainText('WALLS')
  const nonBgPixels = await canvas.evaluate((el: HTMLCanvasElement) => {
    const ctx = el.getContext('2d')
    if (!ctx) return 0
    const data = ctx.getImageData(0, 0, el.width, el.height).data
    let count = 0
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] !== 0x12 || data[i + 1] !== 0x15 || data[i + 2] !== 0x1b) count += 1
    }
    return count
  })
  expect(nonBgPixels).toBeGreaterThan(20)
  await capture('cad-dxf')

  // Bozuk DXF Analiz (HexViewer) görünümüne düşmeli
  await dropFile(fixtures.corruptDxf, 'cad-dxf-corrupt', 'HexViewer')
  await expect(page.locator('.hex-viewer')).toBeVisible()
  await expect(page.locator('.error-message')).toContainText('Analiz')
  await capture('cad-dxf-corrupt-fallback')
  await awaitNoConsoleErrors()
})

test('ScientificViewer renders FITS image canvas, NPY array, and blocks Pickle', async () => {
  await dropFile(fixtures.fits, 'scientific-fits', 'ScientificViewer')
  const fitsCanvas = page.locator('.scientific-canvas')
  await expect(fitsCanvas).toBeVisible()
  await expect(page.locator('.scientific-viewer')).toContainText('SIMPLE')
  const hasGradient = await fitsCanvas.evaluate((el: HTMLCanvasElement) => {
    const ctx = el.getContext('2d')
    if (!ctx) return false
    const data = ctx.getImageData(0, 0, el.width, el.height).data
    const first = data[0]
    for (let i = 4; i < data.length; i += 4) {
      if (data[i] !== first) return true
    }
    return false
  })
  expect(hasGradient).toBe(true)
  await capture('scientific-fits')

  await dropFile(fixtures.npy, 'scientific-npy', 'ScientificViewer')
  await expect(page.locator('.scientific-viewer')).toContainText('<f4')
  await expect(page.locator('.scientific-viewer')).toContainText('1.5, 2.5, 3.5')
  await capture('scientific-npy')

  await dropFile(fixtures.pkl, 'scientific-pickle', 'ScientificViewer')
  await expect(page.locator('.scientific-viewer')).toContainText('güvenlik nedeniyle yüklenmez')
  await capture('scientific-pickle-blocked')
  await awaitNoConsoleErrors()
})

test('Legacy EML and CRT viewers render headers, sandboxed email HTML, and X.509 certificate', async () => {
  await dropFile(fixtures.eml, 'legacy-eml', 'EmailViewer')
  await expect(page.locator('.legacy-viewer')).toContainText('E2E Email Test')
  await expect(page.locator('.legacy-viewer')).toContainText('report.pdf')
  const iframe = page.locator('.legacy-viewer iframe[sandbox=""]')
  await expect(iframe).toBeVisible()
  await expect(
    page.frameLocator('.legacy-viewer iframe[sandbox=""]').locator('body')
  ).toContainText('E2E Email Body')
  await capture('legacy-eml')

  await dropFile(fixtures.crt, 'legacy-crt', 'CertificateViewer')
  await expect(page.locator('.legacy-viewer')).toContainText('e2e.example.local')
  await expect(page.locator('.legacy-viewer')).toContainText('SHA-256 Parmak İzi')
  await capture('legacy-crt')
  await awaitNoConsoleErrors()
})

test('tabs open, deduplicate duplicate paths, switch, and close via button and Ctrl+W', async () => {
  // Önce tüm açık sekmeleri kapat
  while ((await page.locator('.tab-close-btn').count()) > 0) {
    await page.locator('.tab-close-btn').first().click()
  }

  await dropFile(fixtures.txt, 'tabs-first', 'TextViewer')
  await dropFile(fixtures.json, 'tabs-second', 'TextViewer')
  const tabs = page.locator('[role="tab"]')
  await expect(tabs).toHaveCount(2)

  // Aynı dosyayı tekrar açmak yeni sekme eklememeli, var olan sekmeye geçmeli
  await dropFile(fixtures.txt, 'tabs-duplicate', 'TextViewer')
  await expect(tabs).toHaveCount(2)
  await expect(page.locator('.tab-item.active [role="tab"]')).toContainText('sample.txt')

  // Sekme tıklayarak geçiş
  await tabs.nth(1).click()
  await expect(page.locator('.file-info-bar')).toContainText('sample.json')

  // Ctrl+W ile aktif sekmeyi kapat ve sonra kalan sekmeyi X düğmesiyle kapat
  await page.keyboard.press('Control+w')
  await expect(tabs).toHaveCount(1)
  await page.locator('.tab-close-btn').first().click()
  await expect(tabs).toHaveCount(0)
  await expect(page.locator('.welcome-screen')).toBeVisible()
})

test('folder explorer opens directory, filters entries, and opens clicked file in tab', async () => {
  const explorerDir = join(fixtureDirectory, 'explorer-sample')
  await mkdir(explorerDir, { recursive: true })
  await writeFile(join(explorerDir, 'inside-folder.txt'), 'Klasör içindeki dosya metni')
  await writeFile(join(explorerDir, 'ignored-item.log'), 'diğer log içeriği')

  await app.evaluate(({ dialog }, targetDir) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [targetDir] })
  }, explorerDir)

  await page.getByRole('button', { name: 'Klasör Aç' }).first().click()
  const sidebar = page.getByRole('complementary', { name: 'Klasör Gezgini' })
  await expect(sidebar).toBeVisible()
  await sidebar.getByRole('searchbox').fill('inside')
  await expect(sidebar.getByText('inside-folder.txt')).toBeVisible()
  await expect(sidebar.getByText('ignored-item.log')).toHaveCount(0)

  await sidebar.getByText('inside-folder.txt').click()
  await expect(page.getByText('Görüntüleyici: TextViewer', { exact: true })).toBeVisible()
  await expect(page.locator('[role="tab"]').last()).toContainText('inside-folder.txt')

  await sidebar.getByRole('button', { name: 'Klasörü kapat' }).click()
  await expect(sidebar).toHaveCount(0)
})

test('settings switches between light and dark theme, shortcuts open on ?, and recents persist', async () => {
  const getBodyBg = (): Promise<string> =>
    page.evaluate(() => getComputedStyle(document.body).backgroundColor)

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  const darkBg = await getBodyBg()
  await capture('theme-dark')

  await page.getByRole('button', { name: 'Ayarlar' }).click()
  const settingsDialog = page.getByRole('dialog', { name: 'Ayarlar' })
  await expect(settingsDialog).toBeVisible()
  await settingsDialog.getByLabel('Tema').selectOption('light')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  const lightBg = await getBodyBg()
  expect(lightBg).not.toBe(darkBg)
  await settingsDialog.getByRole('button', { name: 'Kapat' }).click()
  await capture('theme-light')

  // Koyu temaya geri dön
  await page.getByRole('button', { name: 'Ayarlar' }).click()
  await page.getByRole('dialog', { name: 'Ayarlar' }).getByLabel('Tema').selectOption('dark')
  await page.getByRole('dialog', { name: 'Ayarlar' }).getByRole('button', { name: 'Kapat' }).click()

  // ? kısayolu penceresini doğrula
  await page.evaluate(() =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true }))
  )
  await expect(page.getByRole('dialog', { name: 'Klavye Kısayolları' })).toBeVisible()
  await page.keyboard.press('Escape')

  // Sekmeleri kapatınca açılış ekranında son açılanlar görünmeli
  while ((await page.locator('.tab-close-btn').count()) > 0) {
    await page.locator('.tab-close-btn').first().click()
  }
  const welcome = page.locator('.welcome-screen')
  await expect(welcome).toBeVisible()
  await expect(welcome.locator('.welcome-recent-list')).toContainText('sample.txt')
})

test('single-instance lock forwards CLI file from second instance into existing window tab', async () => {
  const cliFile = await writeFixture('cli-second-instance.txt', 'Second instance CLI content')
  const electronExe = appRequire('electron') as string
  const env = { ...process.env, NODE_ENV: 'test', TEST_USER_DATA_DIR: userDataDir }
  delete env.ELECTRON_RUN_AS_NODE

  const secondExitCode = await new Promise<number | null>((resolveExit) => {
    const child = spawn(electronExe, [join(root, 'out', 'main', 'index.js'), cliFile], {
      cwd: root,
      env
    })
    child.on('exit', (code) => resolveExit(code))
  })
  expect(secondExitCode).toBe(0)
  await expect(page.locator('[role="tab"]')).toContainText(['cli-second-instance.txt'])
  await expect(page.locator('.file-info-bar')).toContainText('cli-second-instance.txt')
})

test('RTF lightweight extraction opens without LibreOffice component', async () => {
  await dropFile(fixtures.rtf, 'rtf-preview', 'OfficeViewer')
  const frame = page.frameLocator('.office-document-frame')
  await expect(frame.locator('body')).toContainText('E2E RTF önizleme metni')
  await awaitNoConsoleErrors()
})

test('Markdown viewer renders sanitized HTML without scripts and toggles source', async () => {
  await dropFile(fixtures.md, 'markdown-preview', 'MarkdownViewer')
  const preview = page.getByTestId('markdown-preview')
  await expect(preview).toContainText('E2E Markdown Başlık')
  expect(await preview.locator('script').count()).toBe(0)
  await page.getByRole('button', { name: 'Kaynağı göster' }).click()
  await expect(page.getByTestId('markdown-source')).toContainText('# E2E Markdown Başlık')
  await awaitNoConsoleErrors()
})

test('HTML viewer renders inside sandbox without running scripts and toggles source', async () => {
  await dropFile(fixtures.html, 'html-preview', 'HtmlPreviewViewer')
  const iframe = page.getByTestId('html-sandbox-frame')
  await expect(iframe).toBeVisible()
  await expect(iframe).toHaveAttribute('sandbox', '')
  const frame = page.frameLocator('[data-testid="html-sandbox-frame"]')
  await expect(frame.locator('body')).toContainText('E2E HTML Önizleme')
  expect(
    await page.evaluate(
      () => (window as unknown as { __htmlXss?: unknown }).__htmlXss === undefined
    )
  ).toBe(true)
  await page.getByRole('button', { name: 'Kaynağı göster' }).click()
  await expect(page.getByTestId('html-source')).toContainText('E2E HTML Önizleme')
  await awaitNoConsoleErrors()
})

test('Notebook viewer renders Markdown and Code cells for .ipynb files', async () => {
  await dropFile(fixtures.ipynb, 'notebook-preview', 'NotebookViewer')
  await expect(page.locator('.notebook-viewer')).toContainText('Notebook Başlık')
  await expect(page.locator('.notebook-viewer')).toContainText('print("merhaba")')
  await awaitNoConsoleErrors()
})

test('Diff viewer highlights additions, deletions and hunks for .diff files', async () => {
  await dropFile(fixtures.diff, 'diff-preview', 'DiffViewer')
  await expect(page.getByTestId('diff-lines')).toBeVisible()
  await expect(page.locator('.diff-hunk')).toContainText('@@ -1,2 +1,2 @@')
  await expect(page.locator('.diff-del')).toContainText('-oldLine()')
  await expect(page.locator('.diff-add')).toContainText('+newLine()')
  await awaitNoConsoleErrors()
})

test('JSON and XML files support collapsible tree view toggle inside TextViewer', async () => {
  await dropFile(fixtures.treeJson, 'json-tree-toggle', 'TextViewer')
  await expect(page.locator('.file-info-bar')).toContainText('tree-sample.json')
  await page.getByRole('button', { name: 'Ağaç görünümü' }).click()
  await expect(page.getByTestId('structured-tree')).toContainText('OpnexaViewer')

  await dropFile(fixtures.xml, 'xml-tree-toggle', 'TextViewer')
  await expect(page.locator('.file-info-bar')).toContainText('sample.xml')
  await expect(page.locator('.file-info-bar')).toContainText('Görüntüleyici: TextViewer')
  await page.getByRole('button', { name: 'Ağaç görünümü' }).click()
  await expect(page.getByTestId('structured-tree')).toContainText('Türkçe Başlık')
  await awaitNoConsoleErrors()
})

test('EPS file prompts for Ghostscript component and falls back to HexViewer', async () => {
  await dropFile(fixtures.eps, 'eps-ghostscript-prompt', 'PostScriptViewer')
  await expect(page.locator('.postscript-component-prompt')).toContainText('Ghostscript')
  await page.getByRole('button', { name: 'Hex olarak aç', exact: true }).click()
  await expect(page.locator('.file-info-bar')).toContainText('Görüntüleyici: HexViewer')
  await expect(page.locator('.hex-viewer')).toBeVisible()
  await awaitNoConsoleErrors()
})

test('Netpbm (.ppm), MBOX (.mbox) and 1.0 About/Licenses dialog render cleanly', async () => {
  await dropFile(fixtures.ppm, 'netpbm-ppm', 'NetpbmViewer')
  await expect(page.locator('.netpbm-viewer')).toContainText('P6')
  await expect(page.locator('.netpbm-canvas')).toBeVisible()

  await dropFile(fixtures.mbox, 'mbox-archive', 'MboxViewer')
  await expect(page.locator('.legacy-viewer')).toContainText('E2E MBOX İleti')

  await page.getByRole('button', { name: 'Hakkında', exact: true }).click()
  const aboutDialog = page.getByRole('dialog', { name: 'Uygulama Hakkında' })
  await expect(aboutDialog).toBeVisible()
  await expect(aboutDialog).toContainText('Opnexa Viewer')
  await expect(aboutDialog).toContainText('1.0.0')
  await expect(aboutDialog.getByTestId('about-licenses-text')).toContainText('FFmpeg')
  await expect(aboutDialog.getByTestId('about-licenses-text')).toContainText('Ghostscript')
  await aboutDialog.getByRole('button', { name: 'Kapat' }).click()
  await awaitNoConsoleErrors()
})

test('ViewerErrorBoundary catches deliberate crash and falls back cleanly to Analiz (HexViewer)', async () => {
  // Açık sekmeleri kapat ki dragenter mevcut sekmeyi yeniden render etmesin
  while ((await page.locator('.tab-close-btn').count()) > 0) {
    await page.locator('.tab-close-btn').first().click()
  }
  allowCrashConsoleError = true
  try {
    await page.evaluate(() => {
      window.__FORCE_VIEWER_CRASH__ = true
    })
    await dropFile(fixtures.json, 'crash-fallback', 'HexViewer')
    await expect(page.locator('.hex-viewer')).toBeVisible()
    await expect(page.locator('.error-message')).toContainText('Analiz (Hex)')
  } finally {
    allowCrashConsoleError = false
  }
  await awaitNoConsoleErrors()
})

test('30 file open-close cycles keep process memory bounded without runaway leak', async () => {
  while ((await page.locator('.tab-close-btn').count()) > 0) {
    await page.locator('.tab-close-btn').first().click()
  }
  const loopDir = join(fixtureDirectory, 'memory-loop')
  await mkdir(loopDir, { recursive: true })
  const loopPayload = Buffer.alloc(64 * 1024, 0x41)
  const loopFiles: string[] = []
  for (let i = 0; i < 30; i += 1) {
    const target = join(loopDir, `loop-${i}.bin`)
    await writeFile(target, loopPayload)
    loopFiles.push(target)
  }

  await app.evaluate(({ dialog }, targetDir) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [targetDir] })
  }, loopDir)
  await page.getByRole('button', { name: 'Klasör Aç' }).first().click()

  const sidebar = page.getByRole('complementary', { name: 'Klasör Gezgini' })
  await expect(sidebar).toBeVisible()
  const before = await page.evaluate(() => window.api.getMemoryUsage())
  for (let i = 0; i < 30; i += 1) {
    const filename = `loop-${i}.bin`
    await sidebar.getByText(filename, { exact: true }).click()
    await expect(page.locator('.file-info-bar')).toContainText(filename)
    await page.locator('.tab-close-btn').first().click()
  }
  const after = await page.evaluate(() => window.api.getMemoryUsage())
  const rssDeltaMiB = (after.rss - before.rss) / (1024 * 1024)
  const heapDeltaMiB = (after.heapUsed - before.heapUsed) / (1024 * 1024)
  console.log(
    `[Memory E2E 30 cycles] RSS before=${(before.rss / 1048576).toFixed(1)}MiB after=${(after.rss / 1048576).toFixed(1)}MiB delta=${rssDeltaMiB.toFixed(1)}MiB | Heap delta=${heapDeltaMiB.toFixed(1)}MiB`
  )
  expect(rssDeltaMiB).toBeLessThan(150)
  await sidebar.getByRole('button', { name: 'Klasörü kapat' }).click()
})

test('real LibreOffice converts Turkish DOCX and DOC into PDF rendered in PdfViewer with preserved glyphs', async () => {
  test.skip(
    process.env.RUN_REAL_LO_E2E !== '1',
    'Set RUN_REAL_LO_E2E=1 to verify real LibreOffice DOCX/DOC conversion.'
  )
  test.setTimeout(25 * 60 * 1000)

  // Kalıcı bileşen klasörü: test sonrası asla silinmez, varsa Range resume / kurulu soffice.exe yeniden kullanılır
  const persistentComponentsDir =
    process.env.TEST_COMPONENTS_DIR || join(tmpdir(), 'OpnexaViewer-Components')
  const loManager = new ComponentManager(persistentComponentsDir, { platform: 'win32' })
  await loManager.install('libreoffice')
  const sofficePath = await loManager.getSofficePath()
  if (!sofficePath) {
    throw new Error(`LibreOffice kuruldu ancak soffice.exe bulunamadı: ${persistentComponentsDir}`)
  }

  const workDir = await mkdtemp(join(tmpdir(), 'opnexa-real-lo-'))
  const loUserDataDir = join(workDir, 'user-data')
  await mkdir(loUserDataDir, { recursive: true })
  const loCache = new ConversionCache(join(workDir, 'cache'))

  const turkishSample = 'Şeker ğümüş ışık İSTANBUL'
  const turkishDocxPath = join(workDir, 'turkish-real.docx')
  await writeFile(
    turkishDocxPath,
    Buffer.from(
      zipSync(
        {
          '[Content_Types].xml': strToU8(
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
          ),
          '_rels/.rels': strToU8(
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
          ),
          'word/document.xml': strToU8(
            `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${turkishSample}</w:t></w:r></w:p></w:body></w:document>`
          )
        },
        { level: 0 }
      )
    )
  )

  const turkishDocPath = join(workDir, 'turkish-real.doc')
  await writeFile(
    turkishDocPath,
    '{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Arial;}}\\uc1 \\u350?eker \\u287?\\u252?m\\u252?\\u351? \\u305?\\u351?\\u305?k \\u304?STANBUL}',
    'ascii'
  )

  let loApp: ElectronApplication | null = null
  try {
    // 1) Ana süreç LibreOffice dönüştürmesi (makro kapalı, izole profil, zaman aşımı) + PDF metin doğrulaması
    const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
    for (const [label, targetPath] of [
      ['DOCX', turkishDocxPath],
      ['DOC', turkishDocPath]
    ] as const) {
      let convertedPath: string
      try {
        const result = await convertOfficeFile(targetPath, {
          cache: loCache,
          binaryPath: sofficePath
        })
        convertedPath = result.path
      } catch (cause) {
        const rawErr = cause instanceof Error ? cause.message : String(cause)
        throw new Error(`LibreOffice ${label} dönüştürmesi başarısız:\n${rawErr}`, { cause })
      }
      const pdfBytes = await readFile(convertedPath)
      expect(pdfBytes.subarray(0, 5).toString('ascii')).toBe('%PDF-')
      const loadingTask = getDocument({ data: new Uint8Array(pdfBytes), verbosity: 0 })
      const pdfDoc = await loadingTask.promise
      const firstPage = await pdfDoc.getPage(1)
      const textContent = await firstPage.getTextContent()
      const extractedText = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .join('')
      await loadingTask.destroy()
      console.log(
        `[Real LibreOffice ${label}] soffice=${sofficePath} pdfBytes=${pdfBytes.length} extractedText=${JSON.stringify(extractedText)}`
      )
      expect(extractedText).toContain('ş')
      expect(extractedText).toContain('ğ')
      expect(extractedText).toContain('ı')
      expect(extractedText).toContain('İ')
    }

    // 2) Gerçek Electron penceresinde OfficeViewer -> PdfViewer akışını doğrula
    const loEnv: Record<string, string | undefined> = {
      ...process.env,
      NODE_ENV: 'test',
      TEST_COMPONENTS_DIR: persistentComponentsDir,
      TEST_USER_DATA_DIR: loUserDataDir,
      SKIP_SINGLE_INSTANCE_LOCK: '1'
    }
    delete loEnv.ELECTRON_RUN_AS_NODE
    loApp = await electron.launch({
      args: [...electronLaunchGpuArgs, join(root, 'out', 'main', 'index.js')],
      env: loEnv
    })
    const loPage = await loApp.firstWindow()
    await loPage.waitForSelector('.toolbar')

    for (const [tag, targetPath] of [
      ['real-libreoffice-turkish-docx', turkishDocxPath],
      ['real-libreoffice-turkish-doc', turkishDocPath]
    ] as const) {
      await dropFileOn(loPage, targetPath, tag, 'OfficeViewer')
      await expect(loPage.getByLabel(/PDF görüntüleyici$/)).toBeVisible({ timeout: 60_000 })
      await expect(loPage.getByTestId('pdf-page-count')).toContainText('Sayfa 1 /')
      await expect
        .poll(() =>
          loPage
            .getByTestId('pdf-page-canvas')
            .evaluate((canvas: HTMLCanvasElement) => canvas.width)
        )
        .toBeGreaterThan(0)
      await loPage.screenshot({ path: join(screenshots, `${tag}.png`) })
    }
  } finally {
    if (loApp) await loApp.close()
    await rm(workDir, { recursive: true, force: true })
  }
})

test('real FFmpeg LGPL downloads from official BtbN release and converts AVI and FLV', async () => {
  test.skip(
    process.env.RUN_REAL_FFMPEG_E2E !== '1',
    'Set RUN_REAL_FFMPEG_E2E=1 to verify real LGPL FFmpeg download and AVI/FLV conversion.'
  )
  test.setTimeout(15 * 60 * 1000)

  const persistentComponentsDir =
    process.env.TEST_COMPONENTS_DIR || join(tmpdir(), 'OpnexaViewer-Components')
  const sevenZipPath = resolveToolPath('7z', { projectRoot: root })
  const ffmpegManager = new ComponentManager(persistentComponentsDir, {
    platform: process.platform,
    arch: process.arch,
    sevenZipPath
  })
  const installed = await ffmpegManager.install('ffmpeg')
  expect(installed.installed).toBe(true)

  const ffmpegPath = await ffmpegManager.getFfmpegPath()
  const ffprobePath = await ffmpegManager.getFfprobePath()
  if (!ffmpegPath || !ffprobePath) {
    throw new Error(
      `FFmpeg kuruldu ancak çalıştırılabilir dosyalar bulunamadı: ${persistentComponentsDir}`
    )
  }

  const versionOut = await runExecutable(ffmpegPath, ['-version'], { timeoutMs: 15_000 })
  expect(versionOut.stdout).not.toContain('--enable-gpl')

  const workDir = await mkdtemp(join(tmpdir(), 'opnexa-real-ffmpeg-'))
  const ffUserDataDir = join(workDir, 'user-data')
  await mkdir(ffUserDataDir, { recursive: true })
  const aviPath = join(workDir, 'real-sample.avi')
  const flvPath = join(workDir, 'real-sample.flv')
  await writeFile(aviPath, createMinimalAviFixture(128, 96, 8, 8))
  await runExecutable(
    ffmpegPath,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-i',
      aviPath,
      '-c:v',
      'flv1',
      '-f',
      'flv',
      flvPath
    ],
    { timeoutMs: 30_000 }
  )

  let ffApp: ElectronApplication | null = null
  try {
    const ffEnv: Record<string, string | undefined> = {
      ...process.env,
      NODE_ENV: 'test',
      TEST_COMPONENTS_DIR: persistentComponentsDir,
      TEST_USER_DATA_DIR: ffUserDataDir,
      SKIP_SINGLE_INSTANCE_LOCK: '1'
    }
    delete ffEnv.ELECTRON_RUN_AS_NODE
    ffApp = await electron.launch({
      args: [...electronLaunchGpuArgs, join(root, 'out', 'main', 'index.js')],
      env: ffEnv
    })
    const ffPage = await ffApp.firstWindow()
    await ffPage.waitForSelector('.toolbar')

    for (const [tag, targetPath] of [
      ['real-ffmpeg-avi', aviPath],
      ['real-ffmpeg-flv', flvPath]
    ] as const) {
      await dropFileOn(ffPage, targetPath, tag, 'MediaViewer')
      await expect(ffPage.locator('.media-info')).toBeVisible({ timeout: 20_000 })
      const video = ffPage.getByTestId('video-player')
      await expect(ffPage.locator('.media-error')).toContainText(
        'Bu format doğrudan oynatılamıyor, dönüştürme gerekir.'
      )
      await ffPage.getByRole('button', { name: 'Dönüştürerek aç' }).click()
      await expect
        .poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState), {
          timeout: 60_000
        })
        .toBeGreaterThan(0)
      await expect
        .poll(() => video.evaluate((element: HTMLVideoElement) => element.duration))
        .toBeGreaterThan(0)
      await expect(video).toHaveAttribute('src', /^app-file:\/\/.+\/media$/)
      await ffPage.screenshot({ path: join(screenshots, `${tag}.png`) })
    }
  } finally {
    if (ffApp) await ffApp.close()
    await rm(workDir, { recursive: true, force: true })
  }
})

test('renders CHM, DjVu, Blend, STEP 3D, PST and falls back on corrupt formats', async () => {
  // 1) CHM sandboxed HTML viewer
  const chmPath = await writeFixture('sample.chm', createMinimalChmFixture())
  await dropFile(chmPath, 'chm', 'ChmViewer')
  await expect(page.getByText('Türkçe Yardım')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Giriş' })).toBeVisible()
  const chmFrame = page.getByTestId('chm-sandbox-frame')
  await expect(chmFrame).toBeVisible()
  expect(await chmFrame.getAttribute('sandbox')).toBe('')
  await page.getByRole('button', { name: 'Düz metin' }).click()
  await expect(page.getByTestId('chm-plain-text')).toContainText('CHM Merhaba')
  await capture('chm')

  // 2) DjVu lazy WASM canvas render
  const djvuPath = await writeFixture('sample.djvu', createMinimalDjvuFixture())
  await dropFile(djvuPath, 'djvu', 'DjvuViewer')
  const djvuCanvas = page.locator('canvas.djvu-canvas')
  await expect(djvuCanvas).toBeVisible({ timeout: 15_000 })
  await expect
    .poll(() => djvuCanvas.evaluate((c: HTMLCanvasElement) => c.width), { timeout: 15_000 })
    .toBe(8)
  await expect(page.getByText('Sayfa 1 / 1')).toBeVisible()
  await capture('djvu')

  // 3) Blender (.blend) header, thumbnail and ID blocks
  const blendPath = await writeFixture('sample.blend', createMinimalBlendFixture())
  await dropFile(blendPath, 'blend', 'BlendViewer')
  await expect(
    page.getByText('Tam 3B sahne görüntüleme desteklenmez', { exact: false })
  ).toBeVisible()
  await expect(page.getByText('4.02')).toBeVisible()
  await expect(page.getByText('TestCube')).toBeVisible()
  const blendImg = page.getByRole('img', { name: 'sample.blend Blender önizleme' })
  await expect.poll(() => blendImg.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(2)
  await capture('blend')

  // 4) STEP 3D mesh (occt-import-js WASM + Three.js)
  const stepPath = resolve(root, 'test-fixtures', 'sample.step')
  await dropFile(stepPath, 'step-3d', 'CadViewer')
  await expect(page.getByText('3B Ağ Önizlemesi (STEP)')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('Parçalar: 1 · Üçgenler: 12')).toBeVisible({ timeout: 20_000 })
  await capture('step-3d')

  // 5) Outlook PST archive (if sample fixture is present in node_modules)
  const enronPstPath = resolve(root, 'node_modules/pst-extractor/example/testdata/enron.pst')
  if (existsSync(enronPstPath)) {
    await dropFile(enronPstPath, 'pst', 'PstViewer')
    await expect(page.getByText('Klasörler')).toBeVisible({ timeout: 15_000 })
    await capture('pst')
  }

  // 6) Corrupt files automatically fall back to HexViewer
  for (const [name, content] of [
    ['corrupt.chm', Buffer.from('BAD_CHM_HEADER')],
    ['corrupt.djvu', Buffer.from('BAD_DJVU_HEADER')],
    ['corrupt.mdb', Buffer.from('\x00\x01\x00\x00Standard Jet DB\x00broken')],
    ['corrupt.pst', Buffer.from('!BDN_CORRUPT')],
    ['corrupt.blend', Buffer.from('NOT_BLENDER_1234')]
  ] as const) {
    const corruptPath = await writeFixture(name, content)
    await dropFile(corruptPath, `corrupt-${name}`, 'HexViewer')
    await expect(page.locator('.hex-viewer')).toBeVisible()
  }

  await awaitNoConsoleErrors()
})

test('About dialog check-updates button queries mock release server cleanly and Settings explains policy', async () => {
  await page.getByRole('button', { name: 'Ayarlar', exact: true }).click()
  await expect(page.getByTestId('settings-update-policy')).toContainText('Güncelleme denetimi')
  await page.getByRole('button', { name: 'Kapat', exact: true }).click()

  await page.getByRole('button', { name: 'Hakkında', exact: true }).click()
  await page.getByTestId('check-updates-button').click()
  await expect(page.getByTestId('update-check-status')).toContainText('Uygulama güncel (1.0.0).')
  await page.getByRole('button', { name: 'Kapat', exact: true }).click()
  await awaitNoConsoleErrors()
})

test('Universal file converter converts Turkish JSON -> YAML and PNG -> BMP/PDF via ConvertModal and opens result in new tab', async () => {
  const jsonSource = await writeFixture(
    'e2e-convert-source.json',
    JSON.stringify(
      {
        uygulama: 'Opnexa',
        aciklama: 'Türkçe içerik koruma testi',
        ilce: 'Çankaya',
        rakamlar: [1, 2, 3]
      },
      null,
      2
    )
  )
  const yamlOutPath = join(fixtureDirectory, 'e2e-convert-output.yaml')

  await app.evaluate(({ dialog }) => {
    const g = globalThis as {
      __origShowSaveDialog?: typeof dialog.showSaveDialog
      __e2eSaveTarget?: string
    }
    if (!g.__origShowSaveDialog) {
      g.__origShowSaveDialog = dialog.showSaveDialog.bind(dialog)
    }
    dialog.showSaveDialog = (async () => ({
      canceled: false,
      filePath: g.__e2eSaveTarget ?? ''
    })) as typeof dialog.showSaveDialog
  })

  try {
    await dropFile(jsonSource, '45-convert-json-source', 'TextViewer')

    await app.evaluate((_ctx, targetPath) => {
      ;(globalThis as { __e2eSaveTarget?: string }).__e2eSaveTarget = targetPath
    }, yamlOutPath)

    await page.getByTestId('convert-file-btn').click()
    await expect(page.getByTestId('convert-target-search')).toBeVisible()
    await page.getByTestId('convert-target-search').fill('yaml')
    await page.getByTestId('convert-target-yaml').click()
    await page.getByTestId('convert-start-btn').click()

    await expect(page.getByTestId('convert-success-banner')).toBeVisible({ timeout: 15000 })
    const yamlContent = await readFile(yamlOutPath, 'utf8')
    expect(yamlContent).toContain('Opnexa')
    expect(yamlContent).toContain('Türkçe içerik koruma testi')
    expect(yamlContent).toContain('Çankaya')

    await capture('46-convert-modal-success')
    await page.getByTestId('convert-open-new-tab').click()
    await expect(page.locator('.file-info-bar')).toContainText('e2e-convert-output.yaml')

    // İkinci senaryo: PNG resmini kısayol (Ctrl+Shift+S) ile BMP'ye dönüştür
    const png = new PNG({ width: 4, height: 4 })
    png.data.fill(200)
    const pngSource = await writeFixture('e2e-convert-image.png', PNG.sync.write(png))
    const bmpOutPath = join(fixtureDirectory, 'e2e-convert-image.bmp')

    await dropFile(pngSource, '47-convert-png-source', 'ImageViewer')
    await app.evaluate((_ctx, targetPath) => {
      ;(globalThis as { __e2eSaveTarget?: string }).__e2eSaveTarget = targetPath
    }, bmpOutPath)

    await page.keyboard.press('Control+Shift+S')
    await expect(page.getByTestId('convert-target-search')).toBeVisible()
    await page.getByTestId('convert-target-bmp').click()
    await page.getByTestId('convert-start-btn').click()
    await expect(page.getByTestId('convert-success-banner')).toBeVisible({ timeout: 15000 })

    const bmpBytes = await readFile(bmpOutPath)
    expect(bmpBytes.subarray(0, 2).toString('ascii')).toBe('BM')

    // PNG -> PDF dönüşümü
    const pdfOutPath = join(fixtureDirectory, 'e2e-convert-image.pdf')
    await app.evaluate((_ctx, targetPath) => {
      ;(globalThis as { __e2eSaveTarget?: string }).__e2eSaveTarget = targetPath
    }, pdfOutPath)
    await page.getByTestId('convert-target-pdf').click()
    await page.getByTestId('convert-start-btn').click()
    await expect(page.getByTestId('convert-success-banner')).toBeVisible({ timeout: 15000 })
    const pdfBytes = await readFile(pdfOutPath)
    expect(pdfBytes.subarray(0, 5).toString('ascii')).toBe('%PDF-')

    await page.getByRole('button', { name: 'Kapat', exact: true }).click()
  } finally {
    await app.evaluate(({ dialog }) => {
      const g = globalThis as {
        __origShowSaveDialog?: typeof dialog.showSaveDialog
      }
      if (g.__origShowSaveDialog) {
        dialog.showSaveDialog = g.__origShowSaveDialog
        delete g.__origShowSaveDialog
      }
    })
  }

  await awaitNoConsoleErrors()
})

test('Multi-format in-app editors edit, persist atomically to disk, guard unsaved close, and preserve content', async () => {
  // 1) Metin / Monaco + Ctrl+S + Kirli sekme koruması
  const txtPath = await writeFixture('e2e-edit-text.txt', 'Satir Bir')
  await dropFile(txtPath, '48-edit-txt', 'TextViewer')
  await page.getByTestId('toggle-edit-btn').click()
  await page.locator('.monaco-editor .view-lines').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' + Turkce')
  await expect(page.getByTestId('unsaved-changes-badge')).toBeVisible()
  await expect(page.getByTestId('tab-dirty-dot')).toBeVisible()
  await page.keyboard.press('Control+s')
  await expect(page.getByTestId('save-success-status')).toBeVisible({ timeout: 10000 })
  await expect(page.getByTestId('unsaved-changes-badge')).toHaveCount(0)
  const savedTxt = await readFile(txtPath, 'utf8')
  expect(savedTxt).toContain('Satir Bir')
  expect(savedTxt).toContain('Turkce')

  // 2) Markdown bölünmüş düzenleyici + DOMPurify XSS koruması + kaydetmeden kapatma uyarısı
  const mdPath = await writeFixture('e2e-edit-md.md', '# Eski Baslik')
  await dropFile(mdPath, '49-edit-md', 'MarkdownViewer')
  await page.getByTestId('toggle-edit-btn').click()
  await page
    .getByTestId('markdown-editor')
    .fill('# Yeni Baslik\n\nTurkce icerik<script>window.__editXss=1</script>')
  await expect(page.getByTestId('markdown-preview')).toContainText('Yeni Baslik')
  expect(await page.evaluate(() => (window as { __editXss?: number }).__editXss)).toBeUndefined()
  await page.getByTestId('save-file-btn').click()
  await expect(page.getByTestId('save-success-status')).toBeVisible({ timeout: 10000 })
  expect(await readFile(mdPath, 'utf8')).toContain('Yeni Baslik')

  await page.getByTestId('markdown-editor').fill('# Kaydedilmemis Taslak')
  await page.getByRole('button', { name: 'Sekmeyi kapat: e2e-edit-md.md' }).click()
  await expect(page.getByTestId('unsaved-close-modal')).toBeVisible()
  await page.getByTestId('unsaved-discard-btn').click()
  await expect(page.getByTestId('unsaved-close-modal')).toHaveCount(0)
  expect(await readFile(mdPath, 'utf8')).toContain('Yeni Baslik')

  // 3) Hesap tablosu (.xlsx) hücre düzenleme + satır ekleme + kaydetme
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['Ad', 'Puan'],
      ['Ali', 80]
    ]),
    'Notlar'
  )
  const xlsxPath = await writeFixture(
    'e2e-edit-sheet.xlsx',
    XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
  )
  await dropFile(xlsxPath, '50-edit-xlsx', 'OfficeViewer')
  await expect(page.getByTestId('toggle-edit-btn')).toBeVisible({ timeout: 10000 })
  await page.getByTestId('toggle-edit-btn').click()
  await page.getByTestId('sheet-cell-1-0').click()
  await page.getByTestId('sheet-cell-input-1-0').fill('Ayşe Şahin')
  await page.getByTestId('sheet-cell-input-1-0').press('Enter')
  await page.getByTestId('sheet-add-row').click()
  await page.getByTestId('save-file-btn').click()
  await expect(page.getByTestId('save-success-status')).toBeVisible({ timeout: 10000 })
  const savedWb = XLSX.read(await readFile(xlsxPath), { type: 'buffer' })
  const savedRows = XLSX.utils.sheet_to_json<unknown[]>(savedWb.Sheets['Notlar'], { header: 1 })
  expect(savedRows).toHaveLength(3)
  expect(savedRows[1]).toEqual(['Ayşe Şahin', 80])

  // 4) Görsel (.png, 8x4) 90 derece sağa döndürme + boyut değişimini diskten doğrulama
  const pngEdit = new PNG({ width: 8, height: 4 })
  pngEdit.data.fill(255)
  const imgPath = await writeFixture('e2e-edit-img.png', PNG.sync.write(pngEdit))
  await dropFile(imgPath, '51-edit-img', 'ImageViewer')
  await expect
    .poll(() =>
      page
        .getByRole('img', { name: 'e2e-edit-img.png' })
        .evaluate((el: HTMLImageElement) => el.naturalWidth)
    )
    .toBe(8)
  await page.getByTestId('toggle-edit-btn').click()
  await page.getByTestId('image-rotate-right').click()
  await page.getByTestId('save-file-btn').click()
  await expect(page.getByTestId('save-success-status')).toBeVisible({ timeout: 10000 })
  const savedPng = PNG.sync.read(await readFile(imgPath))
  expect(savedPng.width).toBe(4)
  expect(savedPng.height).toBe(8)

  // 5) Jupyter Notebook (.ipynb) hücre düzenleme + kaydetme
  const nbPath = await writeFixture(
    'e2e-edit-nb.ipynb',
    JSON.stringify({
      nbformat: 4,
      nbformat_minor: 5,
      metadata: {},
      cells: [
        { cell_type: 'code', execution_count: 1, metadata: {}, outputs: [], source: ['x = 1'] }
      ]
    })
  )
  await dropFile(nbPath, '52-edit-nb', 'NotebookViewer')
  await page.getByTestId('toggle-edit-btn').click()
  await page.getByTestId('notebook-cell-editor-0').fill('x = 99\nprint("güncel")')
  await page.getByTestId('save-file-btn').click()
  await expect(page.getByTestId('save-success-status')).toBeVisible({ timeout: 10000 })
  const savedNb = JSON.parse(await readFile(nbPath, 'utf8')) as {
    cells: Array<{ source: string[] }>
  }
  expect(savedNb.cells[0].source.join('')).toContain('x = 99')

  // 6) İkili dosya (HexViewer) bayt yamalama
  const hexPath = await writeFixture(
    'e2e-edit-hex.bin',
    Buffer.from([0x00, 0xff, 0x11, 0x00, 0x80])
  )
  await dropFile(hexPath, '53-edit-hex', 'HexViewer')
  await page.getByTestId('toggle-hex-edit-btn').click()
  await page.getByTestId('hex-byte-0').click()
  await page.getByTestId('hex-byte-input').fill('AA')
  await page.getByTestId('hex-byte-input').press('Enter')
  await page.getByTestId('save-hex-btn').click()
  await expect(page.getByTestId('save-success-status')).toBeVisible({ timeout: 10000 })
  expect(Array.from(await readFile(hexPath))).toEqual([0xaa, 0xff, 0x11, 0x00, 0x80])

  await awaitNoConsoleErrors()
})

function createMinimalChmFixture(): Buffer {
  const cword = (value: number): Buffer => {
    const bytes: number[] = []
    let remainder = BigInt(value)
    do {
      bytes.unshift(Number(remainder & 0x7fn) | (bytes.length > 0 ? 0x80 : 0))
      remainder >>= 7n
    } while (remainder > 0n)
    return Buffer.from(bytes)
  }
  const titleBuf = Buffer.from('Türkçe Yardım\0', 'utf8')
  const defaultBuf = Buffer.from('/index.html\0', 'utf8')
  const tocBuf = Buffer.from('/toc.hhc\0', 'utf8')
  const entries = [
    {
      path: '/#SYSTEM',
      data: Buffer.concat([
        Buffer.from([4, 0, 0, 0]),
        Buffer.from([3, 0, titleBuf.length, 0]),
        titleBuf,
        Buffer.from([2, 0, defaultBuf.length, 0]),
        defaultBuf,
        Buffer.from([0, 0, tocBuf.length, 0]),
        tocBuf
      ])
    },
    {
      path: '/index.html',
      data: Buffer.from('<html><body><h1>CHM Merhaba</h1><script>alert(1)</script></body></html>')
    },
    {
      path: '/toc.hhc',
      data: Buffer.from(
        '<ul><li><object type="text/sitemap"><param name="Name" value="Giriş"><param name="Local" value="/index.html"></object></li></ul>'
      )
    }
  ].sort((a, b) => a.path.toLowerCase().localeCompare(b.path.toLowerCase()))

  const blockLen = 4096
  const dirOffset = 0x60n
  const dirLen = BigInt(0x54 + blockLen)
  const dataOffset = dirOffset + dirLen
  const itsf = Buffer.alloc(0x60, 0)
  itsf.write('ITSF', 0)
  itsf.writeInt32LE(3, 4)
  itsf.writeInt32LE(0x60, 8)
  itsf.writeUInt32LE(1033, 0x14)
  itsf.writeBigUInt64LE(dirOffset, 0x48)
  itsf.writeBigUInt64LE(dirLen, 0x50)
  itsf.writeBigUInt64LE(dataOffset, 0x58)
  const itsp = Buffer.alloc(0x54, 0)
  itsp.write('ITSP', 0)
  itsp.writeInt32LE(1, 4)
  itsp.writeInt32LE(0x54, 8)
  itsp.writeUInt32LE(blockLen, 0x10)
  itsp.writeInt32LE(1, 0x18)
  itsp.writeInt32LE(-1, 0x1c)
  itsp.writeInt32LE(0, 0x20)
  itsp.writeUInt32LE(1, 0x28)
  const pmgl = Buffer.alloc(blockLen, 0)
  pmgl.write('PMGL', 0)
  pmgl.writeInt32LE(-1, 0x0c)
  pmgl.writeInt32LE(-1, 0x10)
  let pos = 0x14
  let dataCursor = 0
  const chunks: Buffer[] = []
  for (const entry of entries) {
    const pBuf = Buffer.from(entry.path, 'utf8')
    const rec = Buffer.concat([
      cword(pBuf.length),
      pBuf,
      cword(0),
      cword(dataCursor),
      cword(entry.data.length)
    ])
    rec.copy(pmgl, pos)
    pos += rec.length
    chunks.push(entry.data)
    dataCursor += entry.data.length
  }
  pmgl.writeUInt32LE(blockLen - pos, 0x04)
  return Buffer.concat([itsf, itsp, pmgl, ...chunks])
}

function createMinimalDjvuFixture(): Buffer {
  const u32 = (n: number): Buffer =>
    Buffer.from([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255])
  const u16 = (n: number): Buffer => Buffer.from([(n >>> 8) & 255, n & 255])
  const info = Buffer.concat([
    Buffer.from('INFO'),
    u32(10),
    u16(8),
    u16(8),
    Buffer.from([26, 0, 100, 0, 22, 0])
  ])
  const bg44 = Buffer.concat([Buffer.from('BG44'), u32(4), Buffer.from([0, 1, 0, 0])])
  const body = Buffer.concat([Buffer.from('DJVU'), info, bg44])
  return Buffer.concat([Buffer.from('AT&TFORM'), u32(body.length), body])
}

function createMinimalBlendFixture(): Buffer {
  const block = (code: string, payload: Buffer, addr: number): Buffer => {
    const header = Buffer.alloc(24, 0)
    header.write(code.slice(0, 4), 0, 'ascii')
    header.writeUInt32LE(payload.length, 4)
    header.writeBigUInt64LE(BigInt(addr), 8)
    header.writeUInt32LE(1, 20)
    return Buffer.concat([header, payload])
  }
  const testPayload = Buffer.alloc(8 + 2 * 2 * 4, 200)
  testPayload.writeUInt32LE(2, 0)
  testPayload.writeUInt32LE(2, 4)
  const obPayload = Buffer.alloc(96, 0)
  Buffer.from('OBTestCube\0', 'ascii').copy(obPayload, 40)
  return Buffer.concat([
    Buffer.from('BLENDER-v402', 'ascii'),
    block('TEST', testPayload, 0x1000),
    block('OB\0\0', obPayload, 0x2000),
    block('ENDB', Buffer.alloc(0), 0)
  ])
}

function createMinimalDxfFixture(): string {
  return [
    '0',
    'SECTION',
    '2',
    'TABLES',
    '0',
    'TABLE',
    '2',
    'LAYER',
    '0',
    'LAYER',
    '2',
    'WALLS',
    '70',
    '0',
    '62',
    '7',
    '0',
    'ENDTAB',
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'ENTITIES',
    '0',
    'LINE',
    '8',
    'WALLS',
    '10',
    '0',
    '20',
    '0',
    '30',
    '0',
    '11',
    '100',
    '21',
    '100',
    '31',
    '0',
    '0',
    'CIRCLE',
    '8',
    '0',
    '10',
    '50',
    '20',
    '50',
    '40',
    '30',
    '0',
    'ENDSEC',
    '0',
    'EOF'
  ].join('\n')
}

function createMinimalFitsFixture(): Buffer {
  const cards = [
    'SIMPLE  =                    T / Standard FITS'.padEnd(80, ' '),
    'BITPIX  =                   16 / 16-bit int'.padEnd(80, ' '),
    'NAXIS   =                    2 / 2D'.padEnd(80, ' '),
    'NAXIS1  =                    8 / Width'.padEnd(80, ' '),
    'NAXIS2  =                    8 / Height'.padEnd(80, ' '),
    'END'.padEnd(80, ' ')
  ]
  const hdr = Buffer.from(cards.join('').padEnd(2880, ' '), 'ascii')
  const data = Buffer.alloc(2880, 0)
  for (let i = 0; i < 64; i += 1) data.writeInt16BE(i * 100, i * 2)
  return Buffer.concat([hdr, data])
}

function createMinimalNpyFixture(): Buffer {
  const dict = "{'descr': '<f4', 'fortran_order': False, 'shape': (3,), }"
  const pad = (64 - ((10 + dict.length + 1) % 64)) % 64
  const hdrText = `${dict}${' '.repeat(pad)}\n`
  const hdr = Buffer.alloc(10 + hdrText.length)
  hdr[0] = 0x93
  hdr.write('NUMPY', 1, 'ascii')
  hdr[6] = 1
  hdr[7] = 0
  hdr.writeUInt16LE(hdrText.length, 8)
  hdr.write(hdrText, 10, 'ascii')
  const body = Buffer.alloc(12)
  body.writeFloatLE(1.5, 0)
  body.writeFloatLE(2.5, 4)
  body.writeFloatLE(3.5, 8)
  return Buffer.concat([hdr, body])
}

function createSelfSignedCertDerFixture(): Buffer {
  const derLen = (len: number): Buffer =>
    len < 128
      ? Buffer.from([len])
      : len < 256
        ? Buffer.from([0x81, len])
        : Buffer.from([0x82, len >> 8, len & 0xff])
  const derTlv = (tag: number, content: Buffer): Buffer =>
    Buffer.concat([Buffer.from([tag]), derLen(content.length), content])
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const spki = publicKey.export({ type: 'spki', format: 'der' }) as Buffer
  const algId = Buffer.from([
    0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x0b, 0x05, 0x00
  ])
  const cnVal = derTlv(0x0c, Buffer.from('e2e.example.local', 'utf8'))
  const atv = derTlv(0x30, Buffer.concat([Buffer.from([0x06, 0x03, 0x55, 0x04, 0x03]), cnVal]))
  const name = derTlv(0x30, derTlv(0x31, atv))
  const validity = derTlv(
    0x30,
    Buffer.concat([
      derTlv(0x17, Buffer.from('260101000000Z', 'ascii')),
      derTlv(0x17, Buffer.from('300101000000Z', 'ascii'))
    ])
  )
  const tbs = derTlv(
    0x30,
    Buffer.concat([
      derTlv(0xa0, derTlv(0x02, Buffer.from([2]))),
      derTlv(0x02, Buffer.from([1])),
      algId,
      name,
      validity,
      name,
      spki
    ])
  )
  const signer = createSign('sha256')
  signer.update(tbs)
  const sig = signer.sign(privateKey)
  return derTlv(
    0x30,
    Buffer.concat([tbs, algId, derTlv(0x03, Buffer.concat([Buffer.from([0]), sig]))])
  )
}

function createMinimalPe64Fixture(): Buffer {
  const buf = Buffer.alloc(0x400, 0)
  buf.write('MZ', 0, 'ascii')
  buf.writeUInt32LE(0x80, 0x3c)
  buf.write('PE\0\0', 0x80, 'ascii')
  buf.writeUInt16LE(0x8664, 0x84)
  buf.writeUInt16LE(1, 0x86)
  buf.writeUInt32LE(1_700_000_000, 0x88)
  buf.writeUInt16LE(0xf0, 0x94)
  buf.writeUInt16LE(0x0022, 0x96)
  buf.writeUInt16LE(0x020b, 0x98)
  buf.writeUInt32LE(0x1000, 0x98 + 16)
  buf.writeBigUInt64LE(0x140000000n, 0x98 + 24)
  buf.writeUInt32LE(0x1000, 0x98 + 32)
  buf.writeUInt32LE(0x200, 0x98 + 36)
  buf.writeUInt32LE(0x2000, 0x98 + 56)
  buf.writeUInt32LE(0x200, 0x98 + 60)
  buf.writeUInt16LE(3, 0x98 + 68)
  buf.writeUInt32LE(16, 0x98 + 108)
  buf.write('.text', 0x188, 'ascii')
  buf.writeUInt32LE(0x200, 0x188 + 8)
  buf.writeUInt32LE(0x1000, 0x188 + 12)
  buf.writeUInt32LE(0x200, 0x188 + 16)
  buf.writeUInt32LE(0x200, 0x188 + 20)
  buf.writeUInt32LE(0x60000020, 0x188 + 36)
  return buf
}

function createMinimalElf64Fixture(): Buffer {
  const buf = Buffer.alloc(64 + 16 + 16 + 3 * 64, 0)
  buf.set([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0], 0)
  buf.writeUInt16LE(2, 16)
  buf.writeUInt16LE(62, 18)
  buf.writeUInt32LE(1, 20)
  buf.writeBigUInt64LE(0x401000n, 24)
  const shoff = 64 + 16 + 16
  buf.writeBigUInt64LE(BigInt(shoff), 40)
  buf.writeUInt16LE(64, 52)
  buf.writeUInt16LE(64, 58)
  buf.writeUInt16LE(3, 60)
  buf.writeUInt16LE(2, 62)
  buf.write('\0.text\0.shstrtab\0', 80, 'ascii')
  const s1 = shoff + 64
  buf.writeUInt32LE(1, s1)
  buf.writeUInt32LE(1, s1 + 4)
  buf.writeBigUInt64LE(6n, s1 + 8)
  buf.writeBigUInt64LE(0x401000n, s1 + 16)
  buf.writeBigUInt64LE(64n, s1 + 24)
  buf.writeBigUInt64LE(16n, s1 + 32)
  const s2 = shoff + 128
  buf.writeUInt32LE(7, s2)
  buf.writeUInt32LE(3, s2 + 4)
  buf.writeBigUInt64LE(80n, s2 + 24)
  buf.writeBigUInt64LE(16n, s2 + 32)
  return buf
}

function createIso9660Fixture(label: string): Buffer {
  const buf = Buffer.alloc(0x9000, 0)
  buf[0x8000] = 1
  buf.write('CD001', 0x8001, 'ascii')
  buf[0x8006] = 1
  buf.write(label.padEnd(32, ' '), 0x8028, 'ascii')
  return buf
}

async function awaitNoConsoleErrors(): Promise<void> {
  expect(consoleErrors).toEqual([])
}

async function findLocalFfmpegBinDir(): Promise<string | null> {
  const candidates = [
    join(tmpdir(), 'ffmpeg-lgpl-verify', 'ext-win-shared'),
    join(tmpdir(), 'OpnexaViewer-Components', 'ffmpeg', '8.1.4')
  ]
  const targetExe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
  const search = async (dir: string, depth: number): Promise<string | null> => {
    if (depth < 0 || !existsSync(dir)) return null
    const entries = await readdir(dir, { withFileTypes: true })
    if (entries.some((e) => e.isFile() && e.name.toLowerCase() === targetExe)) {
      const check = spawnSync(join(dir, targetExe), ['-version'], {
        timeout: 5_000,
        stdio: 'ignore'
      })
      if (check.status === 0) return dir
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const found = await search(join(dir, entry.name), depth - 1)
        if (found) return found
      }
    }
    return null
  }
  for (const base of candidates) {
    const found = await search(base, 4)
    if (found) return found
  }
  return null
}

function createMinimalTgaFixture(width = 128, height = 96): Buffer {
  const header = Buffer.alloc(18, 0)
  header[2] = 2
  header.writeUInt16LE(width, 12)
  header.writeUInt16LE(height, 14)
  header[16] = 24
  const pixels = Buffer.alloc(width * height * 3)
  for (let i = 0; i < pixels.length; i += 3) {
    pixels[i] = 128
    pixels[i + 1] = 0
    pixels[i + 2] = 128
  }
  return Buffer.concat([header, pixels])
}

function createMinimalTwoPageTiffFixture(width = 128, height = 96): Buffer {
  const stride = width * height * 3
  const headerSize = 8
  const ifdSize = 2 + 9 * 12 + 4
  const bpsOffset1 = headerSize + ifdSize
  const pxOffset1 = bpsOffset1 + 6
  const ifdOffset2 = pxOffset1 + stride
  const bpsOffset2 = ifdOffset2 + ifdSize
  const pxOffset2 = bpsOffset2 + 6
  const buf = Buffer.alloc(pxOffset2 + stride, 0)
  buf.write('II', 0, 'ascii')
  buf.writeUInt16LE(42, 2)
  buf.writeUInt32LE(headerSize, 4)

  const writeIfd = (
    offset: number,
    bpsOffset: number,
    pxOffset: number,
    nextIfd: number,
    rgb: [number, number, number]
  ): void => {
    buf.writeUInt16LE(9, offset)
    const entries: Array<[number, number, number, number]> = [
      [256, 4, 1, width],
      [257, 4, 1, height],
      [258, 3, 3, bpsOffset],
      [259, 3, 1, 1],
      [262, 3, 1, 2],
      [273, 4, 1, pxOffset],
      [277, 3, 1, 3],
      [278, 4, 1, height],
      [279, 4, 1, stride]
    ]
    entries.forEach(([tag, type, count, value], index) => {
      const entryOffset = offset + 2 + index * 12
      buf.writeUInt16LE(tag, entryOffset)
      buf.writeUInt16LE(type, entryOffset + 2)
      buf.writeUInt32LE(count, entryOffset + 4)
      buf.writeUInt32LE(value, entryOffset + 8)
    })
    buf.writeUInt32LE(nextIfd, offset + 2 + 9 * 12)
    buf.writeUInt16LE(8, bpsOffset)
    buf.writeUInt16LE(8, bpsOffset + 2)
    buf.writeUInt16LE(8, bpsOffset + 4)
    for (let i = 0; i < stride; i += 3) {
      buf[pxOffset + i] = rgb[0]
      buf[pxOffset + i + 1] = rgb[1]
      buf[pxOffset + i + 2] = rgb[2]
    }
  }

  writeIfd(headerSize, bpsOffset1, pxOffset1, ifdOffset2, [255, 0, 0])
  writeIfd(ifdOffset2, bpsOffset2, pxOffset2, 0, [0, 0, 255])
  return buf
}

function createMinimalAviFixture(width = 128, height = 96, frames = 8, fps = 8): Buffer {
  const frameBytes = width * height * 3
  const moviListSize = 4 + frames * (8 + frameBytes)
  const strfSize = 40
  const strhSize = 56
  const strlSize = 4 + (8 + strhSize) + (8 + strfSize)
  const avihSize = 56
  const hdrlSize = 4 + (8 + avihSize) + (8 + strlSize)
  const idx1Size = frames * 16
  const riffSize = 4 + (8 + hdrlSize) + (8 + moviListSize) + (8 + idx1Size)
  const buf = Buffer.alloc(8 + riffSize, 0)
  let pos = 0
  const writeFourCC = (text: string): void => {
    buf.write(text, pos, 'ascii')
    pos += 4
  }
  const writeU32 = (value: number): void => {
    buf.writeUInt32LE(value >>> 0, pos)
    pos += 4
  }
  const writeU16 = (value: number): void => {
    buf.writeUInt16LE(value & 0xffff, pos)
    pos += 2
  }

  writeFourCC('RIFF')
  writeU32(riffSize)
  writeFourCC('AVI ')
  writeFourCC('LIST')
  writeU32(hdrlSize)
  writeFourCC('hdrl')
  writeFourCC('avih')
  writeU32(avihSize)
  writeU32(Math.floor(1_000_000 / fps))
  writeU32(frameBytes * fps)
  writeU32(0)
  writeU32(0x10)
  writeU32(frames)
  writeU32(0)
  writeU32(1)
  writeU32(frameBytes)
  writeU32(width)
  writeU32(height)
  pos += 16

  writeFourCC('LIST')
  writeU32(strlSize)
  writeFourCC('strl')
  writeFourCC('strh')
  writeU32(strhSize)
  writeFourCC('vids')
  writeFourCC('DIB ')
  writeU32(0)
  writeU32(0)
  writeU32(0)
  writeU32(1)
  writeU32(fps)
  writeU32(0)
  writeU32(frames)
  writeU32(frameBytes)
  writeU32(0xffffffff)
  writeU32(0)
  writeU16(0)
  writeU16(0)
  writeU16(width)
  writeU16(height)

  writeFourCC('strf')
  writeU32(strfSize)
  writeU32(40)
  writeU32(width)
  writeU32(height)
  writeU16(1)
  writeU16(24)
  writeU32(0)
  writeU32(frameBytes)
  writeU32(0)
  writeU32(0)
  writeU32(0)
  writeU32(0)

  writeFourCC('LIST')
  writeU32(moviListSize)
  writeFourCC('movi')
  const offsets: number[] = []
  for (let frame = 0; frame < frames; frame += 1) {
    offsets.push(4 + frame * (8 + frameBytes))
    writeFourCC('00db')
    writeU32(frameBytes)
    buf.fill((frame * 32) % 256, pos, pos + frameBytes)
    pos += frameBytes
  }

  writeFourCC('idx1')
  writeU32(idx1Size)
  for (let frame = 0; frame < frames; frame += 1) {
    writeFourCC('00db')
    writeU32(0x10)
    writeU32(offsets[frame])
    writeU32(frameBytes)
  }
  return buf
}
