import { useEffect, useRef } from 'react'
import type { FileInfo } from '../../../shared/types'
import { monaco } from './monacoSetup'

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

function TextEditor({ file, text }: { file: FileInfo; text: string }): React.JSX.Element {
  const editorElement = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!editorElement.current) return

    const editor = monaco.editor.create(editorElement.current, {
      value: text,
      language: getLanguage(file.extension),
      theme: 'vs-dark',
      readOnly: true,
      lineNumbers: 'on',
      automaticLayout: true,
      minimap: { enabled: false },
      scrollBeyondLastLine: false
    })

    return () => editor.dispose()
  }, [file.extension, text])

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
  text
}: {
  file: FileInfo
  text: string
}): React.JSX.Element {
  return (
    <section className="file-viewer text-viewer">
      {file.size > 5 * 1024 * 1024 && (
        <p className="truncated-warning" role="status">
          Dosya kısaltıldı. İlk 5 MB gösteriliyor.
        </p>
      )}
      <TextEditor file={file} text={text} />
    </section>
  )
}
