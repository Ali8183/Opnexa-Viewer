import { describe, expect, it } from 'vitest'
import type { FileInfo } from '../../../shared/types'
import { getModelLoader, ModelViewer } from './modelViewerPlugin'

function makeFileInfo(values: Partial<FileInfo>): FileInfo {
  return {
    path: '/test/model',
    name: 'model',
    extension: '',
    size: 12,
    ...values
  }
}

describe('ModelViewer plugin selection', () => {
  it.each([
    ['gltf', 'gltf'],
    ['glb', 'gltf'],
    ['obj', 'obj'],
    ['stl', 'stl'],
    ['ply', 'ply'],
    ['fbx', 'fbx'],
    ['dae', 'collada'],
    ['3mf', '3mf'],
    ['3ds', '3ds']
  ])('selects the registered %s loader', (extension, loader) => {
    const file = makeFileInfo({ extension, detectionSource: 'extension' })
    expect(getModelLoader(file)).toBe(loader)
    expect(ModelViewer.canHandle(file)).toBe(60)
  })

  it('gives recognized binary signatures the magic-byte score', () => {
    expect(
      ModelViewer.canHandle(
        makeFileInfo({ extension: 'bin', detectedFormat: 'glb', detectionSource: 'magic' })
      )
    ).toBe(100)
  })

  it('does not claim unrelated files', () => {
    const file = makeFileInfo({
      extension: 'txt',
      detectedFormat: 'text',
      detectionSource: 'content'
    })
    expect(getModelLoader(file)).toBeNull()
    expect(ModelViewer.canHandle(file)).toBe(0)
  })
})
