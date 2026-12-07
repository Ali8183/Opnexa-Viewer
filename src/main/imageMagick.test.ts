import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  convertImageMagickFile,
  buildImageMagickConvertArgs,
  getImagePageCount,
  getImageMagickEnvironment
} from './imageMagick'
import { ToolUnavailableError, resolveToolPath, type ToolRuntime } from './tools/registry'
import { runExecutable } from './tools/run'
import { ConversionCache } from './convert/cache'

const runtime: ToolRuntime = {
  projectRoot: resolve('.'),
  platform: 'win32',
  arch: 'x64'
}
const hasLocalMagick = process.platform === 'win32' && Boolean(resolveToolPath('magick', runtime))

describe('ImageMagick integration', () => {
  let directory: string

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'imagemagick-policy-'))
  })

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true })
  })

  it('passes page selection and output paths as discrete arguments', () => {
    const filename = 'C:\\Users\\example\\özel & ; "tiff".tif'
    const args = buildImageMagickConvertArgs(filename, 'C:\\cache\\page.png', 2)
    expect(args).toContain(`${filename}[2]`)
    expect(args.at(-1)).toBe('C:\\cache\\page.png')
    expect(() => buildImageMagickConvertArgs(filename, 'output.png', 100)).toThrow('sayfa numarası')
  })

  it('blocks dangerous coders and indirect file reads in the packaged policy', async () => {
    const policy = await readFile(resolve('resources/imagemagick-policy/policy.xml'), 'utf8')
    for (const coder of ['MVG', 'MSL', 'URL', 'HTTPS', 'EPHEMERAL', 'TEXT', 'LABEL']) {
      expect(policy).toContain(`pattern="${coder}"`)
    }
    expect(policy).toContain('domain="path" rights="none" pattern="@*"')
    expect(policy).toContain('domain="delegate" rights="none" pattern="*"')
  })

  it('throws ToolUnavailableError when ImageMagick component is absent and keeps policy env when installed', async () => {
    expect(() =>
      getImageMagickEnvironment({
        isPackaged: true,
        resourcesPath: join(directory, 'resources'),
        componentMagickPath: null,
        platform: 'win32',
        arch: 'x64'
      })
    ).toThrow(ToolUnavailableError)

    const componentDir = join(directory, 'components', 'imagemagick', '7.1.2-36')
    const componentBinary = join(componentDir, 'magick.exe')
    await mkdir(componentDir, { recursive: true })
    await writeFile(componentBinary, 'fake magick')
    const packagedResources = join(directory, 'resources')

    const envResult = getImageMagickEnvironment({
      isPackaged: true,
      resourcesPath: packagedResources,
      componentMagickPath: componentBinary,
      platform: 'win32',
      arch: 'x64'
    })
    expect(envResult.binaryPath).toBe(componentBinary)
    expect(envResult.env.MAGICK_CONFIGURE_PATH).toBe(
      `${join(packagedResources, 'imagemagick-policy')}${delimiter}${componentDir}`
    )
  })

  it.skipIf(!hasLocalMagick)(
    'counts and converts multiple TIFF pages independently into cache files',
    async () => {
      const binaryPath = resolveToolPath('magick', runtime)
      if (!binaryPath) throw new Error('ImageMagick Windows x64 fixture is unavailable.')
      const { env } = getImageMagickEnvironment(runtime)
      const first = join(directory, 'first.png')
      const second = join(directory, 'second.png')
      const tiff = join(directory, 'multiple.tiff')
      await runExecutable(binaryPath, ['-size', '16x12', 'xc:red', first], { env })
      await runExecutable(binaryPath, ['-size', '16x12', 'xc:blue', second], { env })
      await runExecutable(binaryPath, [first, second, tiff], { env })

      expect(await getImagePageCount(tiff, runtime)).toBe(2)
      const converted = await convertImageMagickFile(tiff, 1, {
        cache: new ConversionCache(join(directory, 'cache')),
        runtime
      })
      expect(converted.pageCount).toBe(2)
      expect(converted.pageIndex).toBe(1)
      expect((await readFile(converted.path)).subarray(0, 8)).toEqual(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
      )
    },
    30_000
  )

  it.skipIf(!hasLocalMagick)(
    'rejects MVG files that attempt to load a remote URL',
    async () => {
      const binaryPath = resolveToolPath('magick', runtime)
      if (!binaryPath) throw new Error('ImageMagick Windows x64 fixture is unavailable.')
      const inputPath = join(directory, 'unsafe.mvg')
      await writeFile(
        inputPath,
        'push graphic-context\nviewbox 0 0 1 1\nimage over 0,0 1,1 "https://example.com/image.png"\npop graphic-context\n'
      )
      const { env } = getImageMagickEnvironment(runtime)
      await expect(
        runExecutable(binaryPath, ['identify', inputPath], {
          env,
          timeoutMs: 15_000,
          maxOutputBytes: 64 * 1024
        })
      ).rejects.toThrow()

      await expect(
        runExecutable(binaryPath, ['identify', 'https://example.com/image.png'], {
          env,
          timeoutMs: 15_000,
          maxOutputBytes: 64 * 1024
        })
      ).rejects.toThrow(/not authorized.*HTTPS/i)

      await expect(
        runExecutable(binaryPath, ['label:policy-probe', 'null:'], {
          env,
          timeoutMs: 15_000,
          maxOutputBytes: 64 * 1024
        })
      ).rejects.toThrow(/not authorized.*LABEL/i)
    },
    30_000
  )

  it.skipIf(!hasLocalMagick)(
    'decodes the open-licensed HEIC test fixture via ImageMagick into a real PNG preview',
    async () => {
      const heicFixturePath = resolve('test-fixtures/sample.heic')
      const converted = await convertImageMagickFile(heicFixturePath, 0, {
        cache: new ConversionCache(join(directory, 'cache-heic')),
        runtime
      })
      const pngBytes = await readFile(converted.path)
      expect(converted.pageCount).toBeGreaterThanOrEqual(1)
      expect(converted.pageIndex).toBe(0)
      expect(pngBytes.length).toBeGreaterThan(1000)
      expect(pngBytes.subarray(0, 8)).toEqual(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
      )
    },
    30_000
  )
})
