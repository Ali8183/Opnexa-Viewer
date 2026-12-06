import { createElement } from 'react'
import type { ExecutableDocument, FileInfo, Viewer, ViewerContent } from '../../../shared/types'
import { ExecutableViewerView } from './ExecutableViewer'

const executableExtensions = new Set([
  'exe',
  'dll',
  'sys',
  'ocx',
  'scr',
  'elf',
  'so',
  'o',
  'dylib',
  'wasm',
  'class',
  'jar',
  'war',
  'apk',
  'dex'
])

const executableMagicFormats = new Set(['exe', 'pe', 'elf', 'macho', 'wasm', 'class', 'dex'])

export const ExecutableViewer: Viewer = {
  id: 'executable',
  displayName: 'ExecutableViewer',
  canHandle(file: FileInfo) {
    const extension = file.extension.toLowerCase()
    if (file.detectionSource === 'magic') {
      if (file.detectedFormat && executableMagicFormats.has(file.detectedFormat)) return 95
      if (
        file.detectedFormat === 'zip' &&
        (extension === 'jar' || extension === 'war' || extension === 'apk')
      ) {
        return 95
      }
    }
    return executableExtensions.has(extension) ? 60 : 0
  },
  maxBytes: () => 0,
  async loadContent(file): Promise<ViewerContent> {
    return window.api.openExecutable(file.path)
  },
  render(file: FileInfo, content: ViewerContent) {
    if (!isExecutableDocument(content)) return null
    return createElement(ExecutableViewerView, {
      key: `${file.path}:${file.size}`,
      file,
      document: content
    })
  }
}

function isExecutableDocument(content: ViewerContent): content is ExecutableDocument {
  return (
    typeof content === 'object' &&
    content !== null &&
    'kind' in content &&
    content.kind === 'executable'
  )
}
