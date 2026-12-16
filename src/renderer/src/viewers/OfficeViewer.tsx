import DOMPurify from 'dompurify'
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  FileInfo,
  OfficePreview,
  OptionalComponentStatus,
  SpreadsheetCell,
  SpreadsheetSheet,
  ViewerRenderContext
} from '../../../shared/types'

const LazyPdfViewerView = lazy(() =>
  import('./PdfViewer').then((module) => ({ default: module.PdfViewerView }))
)

function createJobId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`
}

function createSandboxedOfficeHtml(html: string): string {
  const cleanHtml = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['iframe', 'object', 'embed', 'form', 'style'],
    FORBID_ATTR: ['href', 'srcset', 'style']
  })
  const parsed = new DOMParser().parseFromString(cleanHtml, 'text/html')
  for (const image of parsed.querySelectorAll<HTMLImageElement>('img[src]')) {
    if (!/^data:image\/(?:png|jpeg|gif|webp);base64,/i.test(image.src)) {
      image.removeAttribute('src')
    }
  }
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:"><main>${parsed.body.innerHTML}</main>`
}

const EDITABLE_WORKBOOK_EXTS = new Set(['xlsx', 'ods', 'csv', 'tsv'])

function parseEditedCellInput(raw: string): SpreadsheetCell {
  if (raw === '') return null
  if (raw === 'true') return true
  if (raw === 'false') return false
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(raw)) {
    const num = Number(raw)
    if (Number.isFinite(num)) return num
  }
  return raw
}

function SpreadsheetPreview({
  file,
  sheets: initialSheets,
  truncated,
  context
}: {
  file: FileInfo
  sheets: SpreadsheetSheet[]
  truncated: boolean
  context?: ViewerRenderContext
}): React.JSX.Element {
  const [savedSheets, setSavedSheets] = useState<SpreadsheetSheet[]>(initialSheets)
  const [sheets, setSheets] = useState<SpreadsheetSheet[]>(initialSheets)
  const [selectedSheet, setSelectedSheet] = useState(initialSheets[0]?.name ?? '')
  const [scrollPosition, setScrollPosition] = useState({
    sheet: initialSheets[0]?.name ?? '',
    top: 0
  })
  const [editing, setEditing] = useState(false)
  const [activeCell, setActiveCell] = useState<{ row: number; col: number } | null>(null)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savedFeedback, setSavedFeedback] = useState(false)

  const ext = file.extension.toLowerCase()
  const canEdit =
    !truncated &&
    EDITABLE_WORKBOOK_EXTS.has(ext) &&
    typeof window !== 'undefined' &&
    Boolean(window.api?.saveWorkbookFile)

  const scrollTop = scrollPosition.sheet === selectedSheet ? scrollPosition.top : 0
  const sheet = sheets.find((item) => item.name === selectedSheet) ?? sheets[0]
  const rowHeight = 28
  const viewportHeight = 560
  const firstRow = Math.max(0, Math.floor(scrollTop / rowHeight) - 2)
  const visibleCount = Math.ceil(viewportHeight / rowHeight) + 4
  const visibleRows = sheet?.rows.slice(firstRow, firstRow + visibleCount) ?? []
  const columnCount = Math.max(1, ...visibleRows.map((row) => row.length))
  const bottomRows = Math.max(0, (sheet?.rows.length ?? 0) - firstRow - visibleRows.length)

  const mutateActiveSheet = (updater: (rows: SpreadsheetCell[][]) => SpreadsheetCell[][]): void => {
    if (!sheet) return
    setSheets((prev) =>
      prev.map((item) => (item.name === sheet.name ? { ...item, rows: updater(item.rows) } : item))
    )
    setDirty(true)
    setSavedFeedback(false)
    context?.onDirtyChange?.(true)
  }

  const performSave = useCallback(
    async (targetPath?: string): Promise<void> => {
      if (saving || !EDITABLE_WORKBOOK_EXTS.has(ext)) return
      setSaving(true)
      setSaveError(null)
      setSavedFeedback(false)
      try {
        const destination = targetPath ?? file.path
        const targetExtRaw = destination.split('.').pop()?.toLowerCase() ?? ext
        const targetFormat = EDITABLE_WORKBOOK_EXTS.has(targetExtRaw)
          ? (targetExtRaw as 'xlsx' | 'ods' | 'csv' | 'tsv')
          : (ext as 'xlsx' | 'ods' | 'csv' | 'tsv')
        const result = await window.api.saveWorkbookFile(destination, sheets, targetFormat)
        if (destination === file.path) {
          setSavedSheets(sheets)
          setDirty(false)
          setSavedFeedback(true)
          context?.onDirtyChange?.(false)
        }
        context?.onFileSaved?.(result)
      } catch (cause) {
        setSaveError(cause instanceof Error ? cause.message : 'Tablo kaydedilemedi.')
      } finally {
        setSaving(false)
      }
    },
    [context, ext, file.path, saving, sheets]
  )

  const handleSaveAs = useCallback(async (): Promise<void> => {
    const picked = await window.api.pickSaveAsPath(file.path, ext)
    if (picked.canceled || !picked.filePath) return
    await performSave(picked.filePath)
  }, [ext, file.path, performSave])

  const handleRevert = useCallback((): void => {
    setSheets(savedSheets)
    setActiveCell(null)
    setDirty(false)
    setSaveError(null)
    setSavedFeedback(false)
    context?.onDirtyChange?.(false)
  }, [context, savedSheets])

  useEffect(() => {
    const onSaveEvent = (event: Event): void => {
      const detail = (event as CustomEvent<{ path?: string }>).detail
      if (detail?.path === file.path && dirty && canEdit) {
        void performSave()
      }
    }
    window.addEventListener('opnexa:save-active', onSaveEvent)
    return () => window.removeEventListener('opnexa:save-active', onSaveEvent)
  }, [canEdit, dirty, file.path, performSave])

  return (
    <section className="file-viewer office-workbook" aria-label="Tablo önizlemesi">
      {truncated && (
        <p role="status" className="office-truncated">
          Büyük tablo kısaltıldı (en fazla 100.000 satır ve 1.000.000 hücre).
        </p>
      )}
      {canEdit && (
        <div className="rich-viewer-toolbar">
          <button
            type="button"
            data-testid="toggle-edit-btn"
            aria-pressed={editing}
            onClick={() => {
              setEditing((prev) => !prev)
              setActiveCell(null)
              setSavedFeedback(false)
            }}
          >
            {editing ? 'Salt Okunur' : 'Düzenle'}
          </button>
          {editing && (
            <>
              <button
                type="button"
                data-testid="sheet-add-row"
                onClick={() =>
                  mutateActiveSheet((rows) => [
                    ...rows,
                    Array.from({ length: Math.max(1, rows[0]?.length ?? 1) }, () => '')
                  ])
                }
              >
                + Satır
              </button>
              <button
                type="button"
                data-testid="sheet-add-col"
                onClick={() =>
                  mutateActiveSheet((rows) =>
                    rows.length === 0 ? [['Sütun 1']] : rows.map((row) => [...row, ''])
                  )
                }
              >
                + Sütun
              </button>
              <button
                type="button"
                disabled={!sheet || sheet.rows.length <= 1}
                onClick={() => mutateActiveSheet((rows) => rows.slice(0, -1))}
              >
                Son Satırı Sil
              </button>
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
          {savedFeedback && (
            <span className="editor-status-text is-saved" data-testid="save-success-status">
              Kaydedildi
            </span>
          )}
          {saveError && (
            <span className="editor-status-text is-invalid" role="alert">
              {saveError}
            </span>
          )}
        </div>
      )}
      <div className="office-sheet-tabs" role="tablist" aria-label="Sayfalar">
        {sheets.map((item) => (
          <button
            type="button"
            role="tab"
            aria-selected={selectedSheet === item.name}
            key={item.name}
            onClick={() => {
              setSelectedSheet(item.name)
              setActiveCell(null)
            }}
          >
            {item.name}
          </button>
        ))}
      </div>
      {sheet ? (
        <div
          className="office-sheet-viewport"
          onScroll={(event) =>
            setScrollPosition({ sheet: selectedSheet, top: event.currentTarget.scrollTop })
          }
          style={{ height: viewportHeight }}
          role="region"
          aria-label={`${sheet.name} tablosu`}
        >
          <table aria-rowcount={sheet.rows.length}>
            <tbody>
              {firstRow > 0 && (
                <tr aria-hidden="true">
                  <td colSpan={columnCount} style={{ height: firstRow * rowHeight, padding: 0 }} />
                </tr>
              )}
              {visibleRows.map((row, index) => {
                const rowIndex = firstRow + index
                return (
                  <tr key={rowIndex} style={{ height: rowHeight }}>
                    <th scope="row">{rowIndex + 1}</th>
                    {row.map((cell, cellIndex) => {
                      const isCellActive =
                        editing && activeCell?.row === rowIndex && activeCell?.col === cellIndex
                      return (
                        <td
                          key={cellIndex}
                          className={editing ? 'is-editable-cell' : undefined}
                          data-testid={editing ? `sheet-cell-${rowIndex}-${cellIndex}` : undefined}
                          onClick={
                            editing
                              ? () => setActiveCell({ row: rowIndex, col: cellIndex })
                              : undefined
                          }
                        >
                          {isCellActive ? (
                            <input
                              type="text"
                              autoFocus
                              className="editor-cell-input"
                              data-testid={`sheet-cell-input-${rowIndex}-${cellIndex}`}
                              value={formatCell(cell)}
                              onChange={(event) => {
                                const parsedVal = parseEditedCellInput(event.target.value)
                                mutateActiveSheet((allRows) =>
                                  allRows.map((r, rIdx) =>
                                    rIdx === rowIndex
                                      ? r.map((c, cIdx) => (cIdx === cellIndex ? parsedVal : c))
                                      : r
                                  )
                                )
                              }}
                              onBlur={() => setActiveCell(null)}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter' || event.key === 'Escape') {
                                  setActiveCell(null)
                                }
                              }}
                            />
                          ) : (
                            formatCell(cell)
                          )}
                        </td>
                      )
                    })}
                  </tr>
                )
              })}
              {bottomRows > 0 && (
                <tr aria-hidden="true">
                  <td
                    colSpan={columnCount}
                    style={{ height: bottomRows * rowHeight, padding: 0 }}
                  />
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <p>Tabloda gösterilebilir sayfa bulunamadı.</p>
      )}
    </section>
  )
}

function formatCell(value: SpreadsheetCell): string {
  return value === null ? '' : String(value)
}

function PresentationPreview({
  slides,
  truncated
}: {
  slides: Array<{ number: number; text: string[]; notes: string[] }>
  truncated: boolean
}): React.JSX.Element {
  return (
    <section className="file-viewer office-presentation" aria-label="Slayt metinleri">
      {truncated && <p role="status">Sunum 1.000 slayt sınırında kısaltıldı.</p>}
      {slides.length === 0 && <p>Sunumda gösterilebilir slayt bulunamadı.</p>}
      {slides.map((slide) => (
        <article className="office-slide" key={slide.number}>
          <h2>Slayt {slide.number}</h2>
          {slide.text.map((line, index) => (
            <p key={index}>{line}</p>
          ))}
          {slide.notes.length > 0 && (
            <details open>
              <summary>Konuşmacı notları</summary>
              {slide.notes.map((line, index) => (
                <p key={index}>{line}</p>
              ))}
            </details>
          )}
        </article>
      ))}
    </section>
  )
}

function OfficeDocumentPreview({
  file,
  html
}: {
  file: FileInfo
  html: string
}): React.JSX.Element {
  const sandboxedHtml = useMemo(() => createSandboxedOfficeHtml(html), [html])
  return (
    <section className="file-viewer office-document" aria-label={`${file.name} belge önizlemesi`}>
      <iframe
        className="office-document-frame"
        title={`${file.name} belge içeriği`}
        sandbox=""
        srcDoc={sandboxedHtml}
      />
    </section>
  )
}

function ComponentRequired({
  file,
  component,
  context,
  onInstalled
}: {
  file: FileInfo
  component: Extract<OfficePreview, { kind: 'requires-component' }>['component']
  context?: ViewerRenderContext
  onInstalled: () => Promise<void>
}): React.JSX.Element {
  const [downloading, setDownloading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const downloadJobId = useRef<string | null>(null)
  const sizeMb = Math.ceil(component.sizeBytes / (1024 * 1024))

  useEffect(
    () => () => {
      if (downloadJobId.current) void window.api.cancelComponentInstall(downloadJobId.current)
    },
    []
  )

  const startDownload = async (): Promise<void> => {
    const jobId = createJobId('component')
    downloadJobId.current = jobId
    const unsubscribe = window.api.onComponentProgress((update) => {
      if (update.jobId === jobId) setProgress(update.percent)
    })
    setDownloading(true)
    setProgress(0)
    setError(null)
    try {
      const status: OptionalComponentStatus = await window.api.installComponent(component.id, jobId)
      if (!status.installed) throw new Error('LibreOffice kurulumu tamamlanmadı.')
      downloadJobId.current = null
      await onInstalled()
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Bileşen indirilirken bilinmeyen bir hata oluştu.'
      )
    } finally {
      unsubscribe()
      setDownloading(false)
      downloadJobId.current = null
    }
  }

  const cancelDownload = (): void => {
    if (downloadJobId.current) void window.api.cancelComponentInstall(downloadJobId.current)
  }

  return (
    <section className="file-viewer office-component-prompt" aria-label="LibreOffice bileşeni">
      {component.configured ? (
        <>
          <p>
            Bu dosya için {component.name} bileşeni gerekli (~{sizeMb} MB). İndirilsin mi?
          </p>
          {downloading && (
            <div className="office-download-progress" role="status">
              <progress max={100} value={progress} />
              <span>{progress}%</span>
              <button type="button" onClick={cancelDownload}>
                İptal
              </button>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="office-prompt-actions">
            <button type="button" onClick={() => void startDownload()} disabled={downloading}>
              İndir
            </button>
            <button type="button" onClick={() => context?.openAsHex?.()}>
              Hex olarak aç
            </button>
          </div>
          {file.size === 0 && <p>Boş Office dosyaları dönüştürülemez.</p>}
        </>
      ) : (
        <>
          <p>{component.name} bileşeni bu platform için yapılandırılmadı.</p>
          <div className="office-prompt-actions">
            <button type="button" onClick={() => context?.openAsHex?.()}>
              Hex olarak aç
            </button>
          </div>
        </>
      )}
    </section>
  )
}

export function OfficeViewerView({
  file,
  context
}: {
  file: FileInfo
  context?: ViewerRenderContext
}): React.JSX.Element {
  const [preview, setPreview] = useState<OfficePreview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [conversionProgress, setConversionProgress] = useState(0)
  const conversionJobId = useRef<string | null>(null)

  const loadOffice = useCallback(async (): Promise<void> => {
    const jobId = createJobId('office')
    conversionJobId.current = jobId
    setLoading(true)
    setError(null)
    setConversionProgress(0)
    try {
      setPreview(await window.api.openOffice(file.path, jobId))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Office dosyası açılamadı.')
    } finally {
      setLoading(false)
      conversionJobId.current = null
    }
  }, [file.path])

  useEffect(() => {
    let active = true
    const jobId = createJobId('office')
    conversionJobId.current = jobId
    const unsubscribe = window.api.onConversionProgress((update) => {
      if (update.jobId === conversionJobId.current) setConversionProgress(update.percent)
    })
    void window.api
      .openOffice(file.path, jobId)
      .then((result) => {
        if (active) setPreview(result)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Office dosyası açılamadı.')
      })
      .finally(() => {
        if (!active) return
        setLoading(false)
        conversionJobId.current = null
      })
    return () => {
      active = false
      unsubscribe()
      if (conversionJobId.current === jobId) {
        conversionJobId.current = null
        void window.api.cancelConversion(jobId)
      }
    }
  }, [file.path])

  if (loading) {
    return (
      <p className="file-viewer" role="status">
        Office dosyası hazırlanıyor… {conversionProgress > 0 ? `${conversionProgress}%` : ''}
      </p>
    )
  }
  if (error) {
    return (
      <section className="file-viewer" role="alert">
        <p>{error}</p>
        <button type="button" onClick={() => context?.openAsHex?.()}>
          Hex olarak aç
        </button>
      </section>
    )
  }
  if (!preview) return <p className="file-viewer">Office önizlemesi alınamadı.</p>

  if (preview.kind === 'requires-component') {
    return (
      <ComponentRequired
        key={file.path}
        file={file}
        component={preview.component}
        context={context}
        onInstalled={loadOffice}
      />
    )
  }
  if (preview.kind === 'pdf') {
    return (
      <Suspense
        fallback={
          <p className="file-viewer" role="status">
            PDF görüntüleyici yükleniyor…
          </p>
        }
      >
        <LazyPdfViewerView file={file} content={preview.content} />
      </Suspense>
    )
  }
  if (preview.kind === 'docx') return <OfficeDocumentPreview file={file} html={preview.html} />
  if (preview.kind === 'workbook') {
    return (
      <SpreadsheetPreview
        file={file}
        sheets={preview.sheets}
        truncated={preview.truncated}
        context={context}
      />
    )
  }
  return <PresentationPreview slides={preview.slides} truncated={preview.truncated} />
}
