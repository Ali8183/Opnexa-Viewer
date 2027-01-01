import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FileInfo, SaveFileResult, ViewerContent } from '../../../shared/types'
import { monaco } from './monacoSetup'
import { StructuredTreeView } from './StructuredTreeView'

const languageByExtension: Record<string, string> = {
  adoc: 'markdown',
  asm: 'plaintext',
  awk: 'shell',
  bash: 'shell',
  bat: 'bat',
  c: 'c',
  cc: 'cpp',
  cfg: 'ini',
  cjs: 'javascript',
  clj: 'clojure',
  cljs: 'clojure',
  cmake: 'plaintext',
  cmd: 'bat',
  conf: 'ini',
  cpp: 'cpp',
  cs: 'csharp',
  css: 'css',
  csv: 'plaintext',
  cts: 'typescript',
  cue: 'plaintext',
  dockerfile: 'dockerfile',
  env: 'ini',
  erl: 'plaintext',
  ex: 'elixir',
  exs: 'elixir',
  fish: 'shell',
  fs: 'fsharp',
  go: 'go',
  gql: 'graphql',
  gradle: 'groovy',
  graphql: 'graphql',
  h: 'c',
  hcl: 'hcl',
  hh: 'cpp',
  hpp: 'cpp',
  htm: 'html',
  html: 'html',
  ini: 'ini',
  java: 'java',
  js: 'javascript',
  json: 'json',
  json5: 'json',
  jsonc: 'json',
  jsx: 'javascript',
  kt: 'kotlin',
  kts: 'kotlin',
  less: 'less',
  log: 'plaintext',
  lua: 'lua',
  m: 'objective-c',
  makefile: 'plaintext',
  md: 'markdown',
  mjs: 'javascript',
  mm: 'objective-c',
  mts: 'typescript',
  php: 'php',
  pl: 'perl',
  pm: 'perl',
  properties: 'ini',
  proto: 'protobuf',
  ps1: 'powershell',
  psm1: 'powershell',
  py: 'python',
  pyw: 'python',
  rb: 'ruby',
  rs: 'rust',
  rst: 'restructuredtext',
  sass: 'scss',
  scss: 'scss',
  sh: 'shell',
  sql: 'sql',
  sv: 'systemverilog',
  svg: 'xml',
  tf: 'hcl',
  tfvars: 'hcl',
  toml: 'ini',
  ts: 'typescript',
  tsx: 'typescript',
  txt: 'plaintext',
  v: 'systemverilog',
  vbs: 'vb',
  vhdl: 'plaintext',
  xml: 'xml',
  xsd: 'xml',
  xsl: 'xml',
  xslt: 'xml',
  yaml: 'yaml',
  yml: 'yaml',
  zsh: 'shell'
}

function getLanguage(extension: string): string {
  return languageByExtension[extension.toLowerCase()] ?? 'plaintext'
}

function TextEditor({
  file,
  value,
  readOnly,
  resetCounter,
  onChange,
  onRegisterGetter,
  theme = 'vs-dark',
  fontSize = 14
}: {
  file: FileInfo
  value: string
  readOnly: boolean
  resetCounter: number
  onChange: (nextValue: string) => void
  onRegisterGetter?: (getter: (() => string) | null) => void
  theme?: 'vs-dark' | 'vs'
  fontSize?: number
}): React.JSX.Element {
  const editorElement = useRef<HTMLDivElement>(null)
  const editorInstanceRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null)
  const onChangeRef = useRef(onChange)
  const valueRef = useRef(value)

  useEffect(() => {
    onChangeRef.current = onChange
    valueRef.current = value
  })

  useEffect(() => {
    if (!editorElement.current) return

    const editor = monaco.editor.create(editorElement.current, {
      value: valueRef.current,
      language: getLanguage(file.extension),
      theme,
      fontSize,
      readOnly,
      lineNumbers: 'on',
      automaticLayout: true,
      minimap: { enabled: false },
      scrollBeyondLastLine: false
    })
    editorInstanceRef.current = editor
    onRegisterGetter?.(() => editor.getValue())

    const subscription = editor.onDidChangeModelContent(() => {
      onChangeRef.current(editor.getValue())
    })

    return () => {
      onRegisterGetter?.(null)
      subscription.dispose()
      editor.dispose()
      editorInstanceRef.current = null
    }
    // Salt düzenleyici yalnızca dosya veya görünüm ayarları değişince yeniden oluşturulur
  }, [file.extension, file.path, fontSize, theme]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    editorInstanceRef.current?.updateOptions({ readOnly })
  }, [readOnly])

  useEffect(() => {
    const editor = editorInstanceRef.current
    if (!editor || resetCounter === 0) return
    if (editor.getValue() !== valueRef.current) {
      editor.setValue(valueRef.current)
    }
  }, [resetCounter])

  return (
    <div
      className="text-editor"
      ref={editorElement}
      data-testid="monaco-editor"
      aria-label={
        readOnly
          ? `Salt okunur ${getLanguage(file.extension)} metin görünümü`
          : `Düzenlenebilir ${getLanguage(file.extension)} metin görünümü`
      }
    />
  )
}

function validateStructuredSyntax(ext: string, source: string): string | null {
  if (ext === 'json') {
    try {
      JSON.parse(source)
      return null
    } catch (cause) {
      return cause instanceof Error ? cause.message : 'Geçersiz JSON'
    }
  }
  if (ext === 'xml') {
    const doc = new DOMParser().parseFromString(source, 'application/xml')
    const err = doc.querySelector('parsererror')
    return err ? err.textContent?.trim() || 'Geçersiz XML' : null
  }
  return null
}

export function TextViewerView({
  file,
  text,
  resolvedTheme,
  fontSize,
  onDirtyChange,
  onFileSaved
}: {
  file: FileInfo
  text: string
  resolvedTheme?: 'dark' | 'light'
  fontSize?: number
  onDirtyChange?: (dirty: boolean) => void
  onFileSaved?: (result: SaveFileResult, updatedContent?: ViewerContent) => void
}): React.JSX.Element {
  const monacoTheme = resolvedTheme === 'light' ? 'vs' : 'vs-dark'
  const ext = file.extension.toLowerCase()
  const treeFormat = ext === 'json' || ext === 'xml' ? ext : null
  const isTruncated = file.size > 5 * 1024 * 1024
  const [viewMode, setViewMode] = useState<'source' | 'tree'>('source')
  const [editing, setEditing] = useState(false)
  const [savedText, setSavedText] = useState(text)
  const [draftText, setDraftText] = useState(text)
  const [resetCounter, setResetCounter] = useState(0)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savedFeedback, setSavedFeedback] = useState(false)
  const getLatestValueRef = useRef<(() => string) | null>(null)

  const handleRegisterGetter = useCallback((getter: (() => string) | null): void => {
    getLatestValueRef.current = getter
  }, [])

  const dirty = draftText !== savedText
  const syntaxError = useMemo(
    () =>
      editing && (ext === 'json' || ext === 'xml')
        ? validateStructuredSyntax(ext, draftText)
        : null,
    [draftText, editing, ext]
  )

  useEffect(() => {
    onDirtyChange?.(dirty)
  }, [dirty, onDirtyChange])

  const performSave = useCallback(
    async (targetPath?: string): Promise<void> => {
      if (saving) return
      setSaving(true)
      setSaveError(null)
      setSavedFeedback(false)
      try {
        const destination = targetPath ?? file.path
        const contentToSave = getLatestValueRef.current?.() ?? draftText
        const result = await window.api.saveTextFile(destination, contentToSave)
        if (destination === file.path) {
          setSavedText(contentToSave)
          setDraftText(contentToSave)
          setSavedFeedback(true)
          onDirtyChange?.(false)
        }
        onFileSaved?.(result, destination === file.path ? contentToSave : undefined)
      } catch (cause) {
        setSaveError(cause instanceof Error ? cause.message : 'Dosya kaydedilemedi.')
      } finally {
        setSaving(false)
      }
    },
    [draftText, file.path, onDirtyChange, onFileSaved, saving]
  )

  const handleSaveAs = useCallback(async (): Promise<void> => {
    const picked = await window.api.pickSaveAsPath(file.path, file.extension)
    if (picked.canceled || !picked.filePath) return
    await performSave(picked.filePath)
  }, [file.extension, file.path, performSave])

  const handleRevert = useCallback((): void => {
    setDraftText(savedText)
    setResetCounter((c) => c + 1)
    setSaveError(null)
    setSavedFeedback(false)
    onDirtyChange?.(false)
  }, [onDirtyChange, savedText])

  useEffect(() => {
    const onSaveEvent = (event: Event): void => {
      const detail = (event as CustomEvent<{ path?: string }>).detail
      if (detail?.path === file.path && dirty && !isTruncated) {
        void performSave()
      }
    }
    window.addEventListener('opnexa:save-active', onSaveEvent)
    return () => window.removeEventListener('opnexa:save-active', onSaveEvent)
  }, [dirty, file.path, isTruncated, performSave])

  return (
    <section className="file-viewer text-viewer">
      {isTruncated && (
        <p className="truncated-warning" role="status">
          Dosya kısaltıldı. İlk 5 MB gösteriliyor.
        </p>
      )}
      <div className="rich-viewer-toolbar">
        {treeFormat && (
          <>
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
          </>
        )}
        {!isTruncated && (
          <>
            <button
              type="button"
              data-testid="toggle-edit-btn"
              aria-pressed={editing}
              onClick={() => {
                setViewMode('source')
                setEditing((prev) => !prev)
                setSavedFeedback(false)
              }}
            >
              {editing ? 'Salt Okunur' : 'Düzenle'}
            </button>
            {editing && (
              <>
                <button
                  type="button"
                  className="primary-btn"
                  data-testid="save-file-btn"
                  disabled={!dirty || saving}
                  onClick={() => void performSave()}
                >
                  {saving ? 'Kaydediliyor…' : 'Kaydet'}
                </button>
                <button
                  type="button"
                  data-testid="save-as-btn"
                  disabled={saving}
                  onClick={() => void handleSaveAs()}
                >
                  Farklı Kaydet
                </button>
                <button
                  type="button"
                  data-testid="revert-file-btn"
                  disabled={!dirty || saving}
                  onClick={handleRevert}
                >
                  Geri Al
                </button>
              </>
            )}
          </>
        )}
        {syntaxError && (
          <span className="editor-status-text is-invalid" role="status">
            Sözdizimi: {syntaxError}
          </span>
        )}
        {savedFeedback && (
          <span
            className="editor-status-text is-saved"
            data-testid="save-success-status"
            role="status"
          >
            Kaydedildi
          </span>
        )}
        {saveError && (
          <span className="editor-status-text is-invalid" role="alert">
            {saveError}
          </span>
        )}
      </div>
      {treeFormat && viewMode === 'tree' ? (
        <StructuredTreeView text={draftText} format={treeFormat} />
      ) : (
        <TextEditor
          file={file}
          value={draftText}
          readOnly={!editing || isTruncated}
          resetCounter={resetCounter}
          onChange={(nextValue) => {
            setDraftText(nextValue)
            setSavedFeedback(false)
          }}
          onRegisterGetter={handleRegisterGetter}
          theme={monacoTheme}
          fontSize={fontSize}
        />
      )}
    </section>
  )
}
