import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron as electron, expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { strToU8, zipSync } from 'fflate'
import { PNG } from 'pngjs'
import { runExecutable } from '../src/main/tools/run'

const root = resolve('.')
const screenshots = join(root, 'e2e-screenshots')
const appRequire = createRequire(join(root, 'package.json'))
let fixtures: Record<string, string>
let fixtureDirectory: string
let app: ElectronApplication
let page: Page
const consoleErrors: string[] = []

test.beforeAll(async () => {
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
  paths.unknown = await writeFixture(
    'unknown.bin',
    Buffer.from([0x00, 0xff, 0x80, 0x02, 0xfe, 0x00, 0x91, 0xc3])
  )
  paths.wav = await writeFixture('sample.wav', createWaveFile())
  const ffmpegPath = appRequire('ffmpeg-static') as string
  const exifToolPath = appRequire('exiftool-vendored.exe') as string
  paths.avi = join(fixtureDirectory, 'örnek boşluk &; tırnak.avi')
  await runExecutable(
    ffmpegPath,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'testsrc=size=320x240:rate=15',
      '-t',
      '1',
      '-c:v',
      'mpeg4',
      '-an',
      paths.avi
    ],
    { timeoutMs: 30_000 }
  )
  paths.tiff = await writeFixture('metadata sample.tiff', Buffer.alloc(0))
  await runExecutable(
    ffmpegPath,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=128x96:rate=1',
      '-frames:v',
      '1',
      '-c:v',
      'tiff',
      paths.tiff
    ],
    { timeoutMs: 30_000 }
  )
  await runExecutable(
    exifToolPath,
    ['-overwrite_original', '-Make=E2E Camera', '-Model=E2E Metadata Test', paths.tiff],
    { timeoutMs: 30_000 }
  )
  app = await electron.launch({
    args: [join(root, 'out', 'main', 'index.js')],
    env: { ...process.env, NODE_ENV: 'test' }
  })
  page = await app.firstWindow()
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', (error) => consoleErrors.push(error.message))
  await page.waitForSelector('.toolbar')

  fixtures = paths
})

test.afterAll(async () => {
  if (app) await app.close()
  if (fixtureDirectory) await rm(fixtureDirectory, { recursive: true, force: true })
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

async function dropFile(path: string, screenshotName: string, viewer: string): Promise<void> {
  await page.evaluate(() => {
    document.querySelector('#e2e-drop-source')?.remove()
    const input = document.createElement('input')
    input.id = 'e2e-drop-source'
    input.type = 'file'
    input.style.position = 'fixed'
    input.style.opacity = '0'
    document.body.append(input)
  })
  await page.locator('#e2e-drop-source').setInputFiles(path)
  await page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>('#e2e-drop-source')
    const rootElement = document.querySelector('main.app')
    if (!input?.files?.[0] || !rootElement) throw new Error('E2E file drop target missing')
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(input.files[0])
    rootElement.dispatchEvent(
      new DragEvent('dragenter', { bubbles: true, cancelable: true, dataTransfer })
    )
  })
  await expect(page.getByText('Dosyayı bırakın')).toBeVisible()
  await page.screenshot({ path: join(screenshots, `${screenshotName}-drag.png`) })
  await page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>('#e2e-drop-source')
    const rootElement = document.querySelector('main.app')
    if (!input?.files?.[0] || !rootElement) throw new Error('E2E file drop target missing')
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(input.files[0])
    rootElement.dispatchEvent(
      new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer })
    )
  })
  await expect(page.getByText(`Görüntüleyici: ${viewer}`, { exact: true })).toBeVisible()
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

test('audio loads and unsupported AVI playback offers the conversion fallback', async () => {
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
  await expect(page.locator('.media-error')).toContainText(
    'Bu format doğrudan oynatılamıyor, dönüştürme gerekir.'
  )
  await capture('video')

  await dropFile(fixtures.txt, 'hex-toggle', 'TextViewer')
  await page.getByRole('button', { name: 'Hex olarak aç' }).click()
  await expect(page.getByText('Görüntüleyici: HexViewer', { exact: true })).toBeVisible()
  await expect(page.locator('.hex-viewer')).toBeVisible()
  await capture('hex-toggle')
})

test('FFmpeg converts an AVI with shell metacharacters into a playable MP4', async () => {
  await dropFile(fixtures.avi, 'converted-avi', 'MediaViewer')
  const video = page.getByTestId('video-player')
  await expect(page.locator('.media-error')).toContainText(
    'Bu format doğrudan oynatılamıyor, dönüştürme gerekir.'
  )
  await page.getByRole('button', { name: 'Dönüştürerek aç' }).click()
  await expect
    .poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState))
    .toBeGreaterThan(0)
  await expect
    .poll(() => video.evaluate((element: HTMLVideoElement) => element.duration))
    .toBeGreaterThan(0)
  await expect(video).toHaveAttribute('src', /^app-file:\/\/.+\/media$/)
  await capture('converted-avi')
})

test('TIFF conversion opens in ImageViewer and metadata loads in the details panel', async () => {
  await dropFile(fixtures.tiff, 'tiff', 'ImageViewer')
  await expect(page.getByText(/FFmpeg ile PNG’ye dönüştürmeyi/)).toBeVisible()
  await page.getByRole('button', { name: 'PNG’ye dönüştür' }).click()
  const image = page.locator('.image-viewport img')
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBe(128)
  await capture('converted-tiff')

  await page.getByRole('button', { name: 'Dosya Hakkında', exact: true }).click()
  const metadataPanel = page.getByRole('complementary', { name: 'Dosya Hakkında' })
  await expect(metadataPanel.getByText('E2E Camera')).toBeVisible()
  await expect(metadataPanel.getByText('E2E Metadata Test')).toBeVisible()
  await metadataPanel.getByRole('searchbox').fill('E2E Camera')
  await expect(metadataPanel.getByText('E2E Camera')).toBeVisible()
  await capture('tiff-metadata')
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

async function awaitNoConsoleErrors(): Promise<void> {
  expect(consoleErrors).toEqual([])
}
