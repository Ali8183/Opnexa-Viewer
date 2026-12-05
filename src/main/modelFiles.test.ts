import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { readModelAsset, readModelFile, validateModelAssetName } from './modelFiles'

describe('model file access', () => {
  let directory = ''

  afterEach(async () => {
    if (directory) await rm(directory, { recursive: true, force: true })
    directory = ''
  })

  it('reads a model and same-directory references while reporting read progress', async () => {
    directory = await mkdtemp(join(tmpdir(), 'model-files-'))
    const modelPath = join(directory, 'scene.obj')
    await writeFile(modelPath, 'v 0 0 0')
    await writeFile(join(directory, 'scene.mtl'), 'newmtl basic')

    const progress: number[] = []
    await expect(readModelFile(modelPath, (percent) => progress.push(percent))).resolves.toEqual(
      new TextEncoder().encode('v 0 0 0')
    )
    await expect(readModelAsset(modelPath, 'scene.mtl')).resolves.toEqual(
      new TextEncoder().encode('newmtl basic')
    )
    expect(progress.at(-1)).toBe(100)
  })

  it('reads same-directory resources with Unicode and shell metacharacters in their names', async () => {
    directory = await mkdtemp(join(tmpdir(), 'model-files-'))
    const modelPath = join(directory, 'scene.obj')
    const resourceName = 'doku &; ğüşiöç.png'
    await writeFile(modelPath, 'v 0 0 0')
    await writeFile(join(directory, resourceName), 'texture bytes')
    await expect(readModelAsset(modelPath, resourceName)).resolves.toEqual(
      new TextEncoder().encode('texture bytes')
    )
  })

  it.each([
    '../outside.bin',
    '..\\outside.bin',
    'folder/texture.png',
    'C:\\outside.bin',
    'bad".png',
    ''
  ])('rejects path traversal or non-sibling resource name %s', (assetName) => {
    expect(() => validateModelAssetName(assetName)).toThrow()
  })

  it('rejects a symlink that resolves outside the selected model directory', async ({ skip }) => {
    directory = await mkdtemp(join(tmpdir(), 'model-files-'))
    const nested = join(directory, 'models')
    const external = join(directory, 'external')
    await mkdir(nested)
    await mkdir(external)
    const modelPath = join(nested, 'scene.obj')
    await writeFile(modelPath, 'v 0 0 0')
    await writeFile(join(external, 'texture.png'), 'not an image')

    const { symlink } = await import('node:fs/promises')
    try {
      await symlink(join(external, 'texture.png'), join(nested, 'texture.png'))
    } catch (error) {
      if (
        process.platform === 'win32' &&
        error instanceof Error &&
        'code' in error &&
        error.code === 'EPERM'
      ) {
        skip()
      }
      throw error
    }
    await expect(readModelAsset(modelPath, 'texture.png')).rejects.toThrow(/aynı klasör/)
  })
})
