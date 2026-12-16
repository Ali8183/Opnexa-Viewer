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
  'jsonc',
  'json5',
  'xml',
  'xsd',
  'xsl',
  'xslt',
  'html',
  'htm',
  'css',
  'scss',
  'sass',
  'less',
  'js',
  'mjs',
  'cjs',
  'jsx',
  'ts',
  'mts',
  'cts',
  'tsx',
  'py',
  'pyw',
  'java',
  'c',
  'cc',
  'cpp',
  'h',
  'hh',
  'hpp',
  'cs',
  'fs',
  'go',
  'rs',
  'php',
  'rb',
  'pl',
  'pm',
  'sh',
  'bash',
  'zsh',
  'fish',
  'bat',
  'cmd',
  'ps1',
  'psm1',
  'vbs',
  'awk',
  'sed',
  'vim',
  'sql',
  'yaml',
  'yml',
  'toml',
  'ini',
  'cfg',
  'conf',
  'env',
  'properties',
  'csv',
  'log',
  'vue',
  'svelte',
  'swift',
  'm',
  'mm',
  'kt',
  'kts',
  'lua',
  'r',
  'scala',
  'dart',
  'ex',
  'exs',
  'erl',
  'hrl',
  'hs',
  'clj',
  'cljs',
  'elm',
  'zig',
  'nim',
  'v',
  'sv',
  'vhdl',
  'asm',
  's',
  'graphql',
  'gql',
  'proto',
  'tf',
  'tfvars',
  'hcl',
  'dockerfile',
  'makefile',
  'cmake',
  'gradle',
  'rst',
  'adoc',
  'tex',
  'bib',
  'cue'
])
const textBasenames = new Set(['dockerfile', 'makefile', '.env', '.gitignore', '.gitattributes'])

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
      fontSize: context?.settings?.textFontSize,
      onDirtyChange: context?.onDirtyChange,
      onFileSaved: context?.onFileSaved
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
    if (textExtensions.has(file.extension.toLowerCase())) return EXTENSION_SCORE
    return textBasenames.has(file.name.toLowerCase()) ? EXTENSION_SCORE : 0
  },
  maxBytes: () => MAX_TEXT_BYTES,
  render: renderTextViewer
}
