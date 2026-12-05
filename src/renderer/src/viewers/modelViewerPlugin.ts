import { createElement } from 'react'
import type { FileInfo, Viewer, ViewerContent, ViewerLoadContext } from '../../../shared/types'
import { ModelViewerView } from './ModelViewer'

export type ModelLoaderId = 'gltf' | 'obj' | 'stl' | 'ply' | 'fbx' | 'collada' | '3mf' | '3ds'

const loaderByExtension: Record<string, ModelLoaderId> = {
  gltf: 'gltf',
  glb: 'gltf',
  obj: 'obj',
  stl: 'stl',
  ply: 'ply',
  fbx: 'fbx',
  dae: 'collada',
  '3mf': '3mf',
  '3ds': '3ds'
}

const magicFormatToLoader: Record<string, ModelLoaderId> = {
  glb: 'gltf',
  fbx: 'fbx',
  ply: 'ply'
}

export function getModelLoader(file: FileInfo): ModelLoaderId | null {
  if (file.detectionSource === 'magic' && file.detectedFormat) {
    const magicLoader = magicFormatToLoader[file.detectedFormat.toLowerCase()]
    if (magicLoader) return magicLoader
  }
  return loaderByExtension[file.extension.toLowerCase()] ?? null
}

export const ModelViewer: Viewer = {
  id: 'model',
  displayName: 'ModelViewer',
  canHandle(file) {
    const loader = getModelLoader(file)
    if (!loader) return 0
    return file.detectionSource === 'magic' &&
      magicFormatToLoader[file.detectedFormat?.toLowerCase() ?? '']
      ? 100
      : 60
  },
  maxBytes: () => 0,
  async loadContent(file: FileInfo, context?: ViewerLoadContext): Promise<ViewerContent> {
    const jobId = `model-${crypto.randomUUID()}`
    const unsubscribe = window.api.onModelReadProgress((progress) => {
      if (progress.jobId === jobId) context?.onProgress?.(progress.percent)
    })
    try {
      return await window.api.readModelFile(file.path, jobId)
    } finally {
      unsubscribe()
    }
  },
  render(file, content, context) {
    if (!(content instanceof Uint8Array)) return null
    return createElement(ModelViewerView, { file, content, context })
  }
}
