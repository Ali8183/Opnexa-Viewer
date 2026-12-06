import { useEffect, useRef, useState } from 'react'
import type { FileInfo } from '../../../shared/types'
import { monaco } from './monacoSetup'
import { StructuredTreeView } from './StructuredTreeView'

const languageByExtension: Record<string, string> = {
  bat: 'bat',
  c: 'c',
  cc: 'cpp',
  cpp: 'cpp',
  cs: 'csharp',
  css: 'css',
  csv: 'plaintext',
  go: 'go',
  h: 'c',
  hpp: 'cpp',
  htm: 'html',
  html: 'html',
  ini: 'ini',
  java: 'java',
  js: 'javascript',
  json: 'json',
  jsx: 'javascript',
  log: 'plaintext',
  md: 'markdown',
  php: 'php',
  ps1: 'powershell',
  py: 'python',
  rb: 'ruby',
  rs: 'rust',
  sh: 'shell',
  sql: 'sql',
  svg: 'xml',
  toml: 'ini',
  ts: 'typescript',
  tsx: 'typescript',
  txt: 'plaintext',
  xml: 'xml',
  yaml: 'yaml',
  yml: 'yaml'
}

function getLanguage(extension: string): string {
  return languageByExtension[extension.toLowerCase()] ?? 'plaintext'
}

function TextEditor({
  file,
  text,
  theme = 'vs-dark',
  fontSize = 14
}: {
  file: FileInfo
  text: string
  theme?: 'vs-dark' | 'vs'
  fontSize?: number
}): React.JSX.Element {
  const editorElement = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!editorElement.current) return

    const editor = monaco.editor.create(editorElement.current, {
      value: text,
      language: getLanguage(file.extension),
      theme,
      fontSize,
      readOnly: true,
      lineNumbers: 'on',
      automaticLayout: true,
      minimap: { enabled: false },
      scrollBeyondLastLine: false
    })

    return () => editor.dispose()
  }, [file.extension, fontSize, text, theme])

  return (
    <div
      className="text-editor"
      ref={editorElement}
      data-testid="monaco-editor"
      aria-label={`Salt okunur ${getLanguage(file.extension)} metin görünümü`}
    />
  )
}

export function TextViewerView({
  file,
  text,
  resolvedTheme,
  fontSize
}: {
  file: FileInfo
  text: string
  resolvedTheme?: 'dark' | 'light'
  fontSize?: number
}): React.JSX.Element {
  const monacoTheme = resolvedTheme === 'light' ? 'vs' : 'vs-dark'
  const ext = file.extension.toLowerCase()
  const treeFormat = ext === 'json' || ext === 'xml' ? ext : null
  const [viewMode, setViewMode] = useState<'source' | 'tree'>('source')

  return (
    <section className="file-viewer text-viewer">
      {file.size > 5 * 1024 * 1024 && (
        <p className="truncated-warning" role="status">
          Dosya kısaltıldı. İlk 5 MB gösteriliyor.
        </p>
      )}
      {treeFormat && (
        <div className="rich-viewer-toolbar">
          <button
            type="button"
            aria-pressed={viewMode === 'source'}
            onClick={() => setViewMode('source')}
          >
            Kaynak
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'tree'}
            onClick={() => setViewMode('tree')}
          >
            Ağaç görünümü
          </button>
        </div>
      )}
      {treeFormat && viewMode === 'tree' ? (
        <StructuredTreeView text={text} format={treeFormat} />
      ) : (
        <TextEditor file={file} text={text} theme={monacoTheme} fontSize={fontSize} />
      )}
    </section>
  )
}
