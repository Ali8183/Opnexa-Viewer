import { Suspense, createElement, lazy } from 'react'
import type { FileInfo, Viewer, ViewerContent, ViewerRenderContext } from '../../../shared/types'

const LazyTextViewerView = lazy(() =>
  import('./TextViewer').then((module) => ({ default: module.TextViewerView }))
)

const MAX_TEXT_BYTES = 5 * 1024 * 1024
const EXTENSION_SCORE = 60
const CONTENT_SCORE = 50
const MAGIC_TEXT_MIMES = new Set([
  'application/xml',
  'application/json',
  'application/javascript',
  'application/xhtml+xml'
])

const textExtensions = new Set([
  'txt',
  'md',
  'json',
  'xml',
  'html',
  'htm',
  'css',
  'js',
  'jsx',
  'ts',
  'tsx',
  'py',
  'java',
  'c',
  'cc',
  'cpp',
  'h',
  'hpp',
  'cs',
  'go',
  'rs',
  'php',
  'rb',
  'sh',
  'bat',
  'ps1',
  'sql',
  'yaml',
  'yml',
  'toml',
  'ini',
  'csv',
  'log',
  'vue',
  'svelte',
  'swift',
  'kt',
  'lua',
  'r',
  'scala',
  'dart'
])

function renderTextViewer(
  file: FileInfo,
  content: ViewerContent,
  context?: ViewerRenderContext
): React.ReactNode {
  if (!(content instanceof Uint8Array) && typeof content !== 'string') return null
  const text = typeof content === 'string' ? content : new TextDecoder('utf-8').decode(content)
  return createElement(
    Suspense,
    {
      fallback: createElement(
        'p',
        { className: 'file-viewer', role: 'status' },
        'Metin düzenleyici yükleniyor…'
      )
    },
    createElement(LazyTextViewerView, {
      key: file.path,
      file,
      text,
      resolvedTheme: context?.resolvedTheme,
      fontSize: context?.settings?.textFontSize
    })
  )
}

function isTextMagicMime(mimeType: string | undefined): boolean {
  if (!mimeType) return false
  return mimeType.startsWith('text/') || MAGIC_TEXT_MIMES.has(mimeType.toLowerCase())
}

export const TextViewer: Viewer = {
  id: 'text',
  displayName: 'TextViewer',
  canHandle(file) {
    if (file.detectionSource === 'magic' && !isTextMagicMime(file.mimeType)) return 0
    if (file.mimeType?.startsWith('image/')) return 0
    if (file.detectionSource === 'content' && file.detectedFormat === 'text') return CONTENT_SCORE
    if (file.detectionSource === 'magic' && isTextMagicMime(file.mimeType)) return 95
    return textExtensions.has(file.extension.toLowerCase()) ? EXTENSION_SCORE : 0
  },
  maxBytes: () => MAX_TEXT_BYTES,
  render: renderTextViewer
}
