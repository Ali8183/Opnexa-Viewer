import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatHexRows } from '../../../shared/hex'
import type {
  EntropyAnalysisResult,
  FileAnalysisMeta,
  FileHashesResult,
  FileInfo,
  SaveFileResult,
  StringsExtractionResult,
  ViewerContent
} from '../../../shared/types'

type AnalysisTab = 'hex' | 'strings' | 'entropy' | 'info'

const HEX_CHUNK_BYTES = 64 * 1024
const STRINGS_PAGE_SIZE = 200

function parseOffsetInput(raw: string): number | null {
  const trimmed = raw.trim().toLowerCase()
  if (!trimmed) return null
  const value = trimmed.startsWith('0x')
    ? Number.parseInt(trimmed.slice(2), 16)
    : /^\d+$/.test(trimmed)
      ? Number.parseInt(trimmed, 10)
      : Number.NaN
  if (!Number.isSafeInteger(value) || value < 0) return null
  return value
}

export function HexAnalysisView({
  file,
  initialBytes,
  defaultMinLength = 5,
  onDirtyChange,
  onFileSaved
}: {
  file: FileInfo
  initialBytes: Uint8Array
  defaultMinLength?: number
  onDirtyChange?: (dirty: boolean) => void
  onFileSaved?: (result: SaveFileResult, updatedContent?: ViewerContent) => void
}): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<AnalysisTab>('hex')

  // Hex pencere ve bayt yamalama durumu
  const [chunkOffset, setChunkOffset] = useState(0)
  const [chunkBytes, setChunkBytes] = useState<Uint8Array>(initialBytes)
  const [hexLoading, setHexLoading] = useState(false)
  const [hexMessage, setHexMessage] = useState<string | null>(null)
  const [offsetInput, setOffsetInput] = useState('0x0')
  const [searchQuery, setSearchQuery] = useState('')
  const [searchMode, setSearchMode] = useState<'text' | 'hex'>('text')
  const [lastMatchOffset, setLastMatchOffset] = useState<number | null>(null)
  const [hexEditing, setHexEditing] = useState(false)
  const [patches, setPatches] = useState<Record<number, number>>({})
  const [editingOffset, setEditingOffset] = useState<number | null>(null)
  const [byteDraft, setByteDraft] = useState('')
  const [hexEditPage, setHexEditPage] = useState(0)
  const [hexSaving, setHexSaving] = useState(false)
  const [hexSavedFeedback, setHexSavedFeedback] = useState(false)
  const offsetInputRef = useRef<HTMLInputElement>(null)

  // Strings durumu
  const [minLength, setMinLength] = useState(defaultMinLength)
  const [stringsFilter, setStringsFilter] = useState('')
  const [encodingFilter, setEncodingFilter] = useState<'ALL' | 'ASCII' | 'UTF-16LE'>('ALL')
  const [stringsResult, setStringsResult] = useState<StringsExtractionResult | null>(null)
  const [stringsLoading, setStringsLoading] = useState(false)
  const [stringsError, setStringsError] = useState<string | null>(null)
  const [stringsPage, setStringsPage] = useState(0)

  // Entropi durumu
  const [entropyResult, setEntropyResult] = useState<EntropyAnalysisResult | null>(null)
  const [entropyLoading, setEntropyLoading] = useState(false)
  const [entropyError, setEntropyError] = useState<string | null>(null)

  // Bilgi & Hash durumu
  const [metaInfo, setMetaInfo] = useState<FileAnalysisMeta | null>(null)
  const [hashes, setHashes] = useState<FileHashesResult | null>(null)
  const [hashProgress, setHashProgress] = useState(0)
  const [infoLoading, setInfoLoading] = useState(false)
  const [infoError, setInfoError] = useState<string | null>(null)
  const activeHashCleanupRef = useRef<(() => void) | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      activeHashCleanupRef.current?.()
    }
  }, [])

  const loadChunk = useCallback(
    async (targetOffset: number): Promise<void> => {
      const clamped = Math.max(0, Math.min(targetOffset, Math.max(0, file.size - 1)))
      if (clamped === 0 && initialBytes.length > 0 && file.size <= HEX_CHUNK_BYTES) {
        setChunkOffset(0)
        setChunkBytes(initialBytes)
        setOffsetInput('0x0')
        setHexMessage(null)
        return
      }
      if (typeof window.api?.readFileChunk !== 'function') return
      setHexLoading(true)
      setHexMessage(null)
      try {
        const chunk = await window.api.readFileChunk(file.path, clamped, HEX_CHUNK_BYTES)
        if (!mountedRef.current) return
        setChunkOffset(chunk.offset)
        setChunkBytes(chunk.bytes)
        setOffsetInput(`0x${chunk.offset.toString(16)}`)
      } catch (error) {
        if (!mountedRef.current) return
        setHexMessage(error instanceof Error ? error.message : 'Parça okunamadı.')
      } finally {
        if (mountedRef.current) setHexLoading(false)
      }
    },
    [file.path, file.size, initialBytes]
  )

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'g') {
        event.preventDefault()
        setActiveTab('hex')
        requestAnimationFrame(() => {
          offsetInputRef.current?.focus()
          offsetInputRef.current?.select()
        })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const loadStrings = useCallback(
    async (requestedMinLength: number): Promise<void> => {
      if (typeof window.api?.extractStrings !== 'function') return
      setStringsLoading(true)
      setStringsError(null)
      try {
        const result = await window.api.extractStrings(file.path, requestedMinLength)
        if (!mountedRef.current) return
        setStringsResult(result)
        setStringsPage(0)
      } catch (error) {
        if (!mountedRef.current) return
        setStringsError(error instanceof Error ? error.message : 'Metin dizeleri çıkarılamadı.')
      } finally {
        if (mountedRef.current) setStringsLoading(false)
      }
    },
    [file.path]
  )

  const loadEntropy = useCallback(async (): Promise<void> => {
    if (typeof window.api?.analyzeEntropy !== 'function') return
    setEntropyLoading(true)
    setEntropyError(null)
    try {
      const result = await window.api.analyzeEntropy(file.path)
      if (!mountedRef.current) return
      setEntropyResult(result)
    } catch (error) {
      if (!mountedRef.current) return
      setEntropyError(error instanceof Error ? error.message : 'Entropi hesaplanamadı.')
    } finally {
      if (mountedRef.current) setEntropyLoading(false)
    }
  }, [file.path])

  const loadInfo = useCallback(async (): Promise<void> => {
    if (typeof window.api?.getFileAnalysisInfo !== 'function') return
    activeHashCleanupRef.current?.()
    let cancelled = false
    const jobId = `hash-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    setInfoLoading(true)
    setInfoError(null)
    setHashProgress(0)

    const unsubscribe =
      typeof window.api?.onHashProgress === 'function'
        ? window.api.onHashProgress((update) => {
            if (update.jobId === jobId && !cancelled && mountedRef.current) {
              setHashProgress(update.percent)
            }
          })
        : () => undefined

    activeHashCleanupRef.current = () => {
      cancelled = true
      unsubscribe()
      if (typeof window.api?.cancelHashComputation === 'function') {
        void window.api.cancelHashComputation(jobId)
      }
    }

    try {
      const [meta, hashResult] = await Promise.all([
        window.api.getFileAnalysisInfo(file.path),
        window.api.computeFileHashes(file.path, jobId)
      ])
      if (cancelled || !mountedRef.current) return
      setMetaInfo(meta)
      setHashes(hashResult)
      setHashProgress(100)
    } catch (error) {
      if (cancelled || !mountedRef.current) return
      setInfoError(error instanceof Error ? error.message : 'Dosya bilgisi hesaplanamadı.')
    } finally {
      unsubscribe()
      if (!cancelled && mountedRef.current) setInfoLoading(false)
    }
  }, [file.path])

  const selectTab = (nextTab: AnalysisTab): void => {
    setActiveTab(nextTab)
    if (nextTab === 'strings' && !stringsResult && !stringsLoading && !stringsError) {
      void loadStrings(minLength)
    } else if (nextTab === 'entropy' && !entropyResult && !entropyLoading && !entropyError) {
      void loadEntropy()
    } else if (nextTab === 'info' && (!metaInfo || !hashes) && !infoLoading && !infoError) {
      void loadInfo()
    }
  }

  const patchEntries = useMemo(
    () =>
      Object.entries(patches)
        .map(([offsetStr, value]) => ({ offset: Number(offsetStr), value }))
        .sort((a, b) => a.offset - b.offset),
    [patches]
  )
  const hexDirty = patchEntries.length > 0
  const canEditHex =
    file.size > 0 && typeof window !== 'undefined' && Boolean(window.api?.patchBinaryFile)

  useEffect(() => {
    onDirtyChange?.(hexDirty)
  }, [hexDirty, onDirtyChange])

  const commitByteInput = useCallback((): void => {
    if (editingOffset === null) return
    const clean = byteDraft.trim().toUpperCase()
    if (/^[0-9A-F]{1,2}$/.test(clean)) {
      const nextByte = Number.parseInt(clean, 16)
      const rel = editingOffset - chunkOffset
      const original = rel >= 0 && rel < chunkBytes.length ? chunkBytes[rel] : undefined
      setPatches((prev) => {
        const next = { ...prev }
        if (original !== undefined && nextByte === original) {
          delete next[editingOffset]
        } else {
          next[editingOffset] = nextByte
        }
        return next
      })
      setHexSavedFeedback(false)
    }
    setEditingOffset(null)
    setByteDraft('')
  }, [byteDraft, chunkBytes, chunkOffset, editingOffset])

  const performHexSave = useCallback(
    async (targetPath?: string): Promise<void> => {
      if (hexSaving || patchEntries.length === 0) return
      setHexSaving(true)
      setHexMessage(null)
      setHexSavedFeedback(false)
      try {
        const destination = targetPath ?? file.path
        const result = await window.api.patchBinaryFile(file.path, destination, patchEntries)
        if (destination === file.path) {
          const nextChunk = new Uint8Array(chunkBytes)
          for (const patch of patchEntries) {
            const rel = patch.offset - chunkOffset
            if (rel >= 0 && rel < nextChunk.length) nextChunk[rel] = patch.value
          }
          setChunkBytes(nextChunk)
          setPatches({})
          setHexSavedFeedback(true)
          onDirtyChange?.(false)
          onFileSaved?.(result, chunkOffset === 0 ? nextChunk : undefined)
        } else {
          onFileSaved?.(result)
        }
      } catch (error) {
        setHexMessage(error instanceof Error ? error.message : 'Byte yaması kaydedilemedi.')
      } finally {
        setHexSaving(false)
      }
    },
    [chunkBytes, chunkOffset, file.path, hexSaving, onDirtyChange, onFileSaved, patchEntries]
  )

  const handleHexSaveAs = useCallback(async (): Promise<void> => {
    const picked = await window.api.pickSaveAsPath(file.path, file.extension)
    if (picked.canceled || !picked.filePath) return
    await performHexSave(picked.filePath)
  }, [file.extension, file.path, performHexSave])

  useEffect(() => {
    const onSaveEvent = (event: Event): void => {
      const detail = (event as CustomEvent<{ path?: string }>).detail
      if (detail?.path === file.path && hexDirty && canEditHex) {
        void performHexSave()
      }
    }
    window.addEventListener('opnexa:save-active', onSaveEvent)
    return () => window.removeEventListener('opnexa:save-active', onSaveEvent)
  }, [canEditHex, file.path, hexDirty, performHexSave])

  const rows = useMemo(
    () => formatHexRows(chunkBytes, HEX_CHUNK_BYTES, chunkOffset),
    [chunkBytes, chunkOffset]
  )

  const handleGoToOffset = (event: React.FormEvent): void => {
    event.preventDefault()
    const parsed = parseOffsetInput(offsetInput)
    if (parsed === null) {
      setHexMessage('Geçerli bir onaltılık (0x...) veya ondalık offset girin.')
      return
    }
    const aligned = Math.floor(parsed / 16) * 16
    void loadChunk(aligned)
  }

  const handleSearch = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    if (!searchQuery.trim() || typeof window.api?.searchFile !== 'function') return
    setHexLoading(true)
    setHexMessage(null)
    try {
      const startFrom = lastMatchOffset !== null ? lastMatchOffset + 1 : chunkOffset
      let match = await window.api.searchFile(file.path, searchQuery, searchMode, startFrom)
      if (!match.found && startFrom > 0) {
        match = await window.api.searchFile(file.path, searchQuery, searchMode, 0)
      }
      if (!match.found || match.offset === null) {
        setLastMatchOffset(null)
        setHexMessage('Aranan değer dosyada bulunamadı.')
        return
      }
      setLastMatchOffset(match.offset)
      setHexMessage(`Eşleşme bulundu: 0x${match.offset.toString(16)} (${match.offset})`)
      const windowStart = Math.floor(match.offset / 16) * 16
      await loadChunk(windowStart)
    } catch (error) {
      setHexMessage(error instanceof Error ? error.message : 'Arama başarısız oldu.')
    } finally {
      setHexLoading(false)
    }
  }

  const filteredStrings = useMemo(() => {
    if (!stringsResult) return []
    const q = stringsFilter.trim().toLocaleLowerCase()
    return stringsResult.strings.filter((item) => {
      if (encodingFilter !== 'ALL' && item.encoding !== encodingFilter) return false
      if (!q) return true
      return item.value.toLocaleLowerCase().includes(q)
    })
  }, [stringsResult, stringsFilter, encodingFilter])

  const totalStringPages = Math.max(1, Math.ceil(filteredStrings.length / STRINGS_PAGE_SIZE))
  const currentStringsPage = Math.min(stringsPage, totalStringPages - 1)
  const visibleStrings = filteredStrings.slice(
    currentStringsPage * STRINGS_PAGE_SIZE,
    (currentStringsPage + 1) * STRINGS_PAGE_SIZE
  )

  const entropySvg = useMemo(() => {
    if (!entropyResult || entropyResult.blocks.length === 0) return null
    const width = 760
    const height = 220
    const padLeft = 36
    const padRight = 14
    const padTop = 14
    const padBottom = 24
    const plotW = width - padLeft - padRight
    const plotH = height - padTop - padBottom
    const blocks = entropyResult.blocks
    const stepX = blocks.length > 1 ? plotW / (blocks.length - 1) : plotW

    const points = blocks
      .map((block, index) => {
        const x = padLeft + (blocks.length > 1 ? index * stepX : plotW / 2)
        const y = padTop + plotH - (Math.min(8, Math.max(0, block.entropy)) / 8) * plotH
        return `${x.toFixed(1)},${y.toFixed(1)}`
      })
      .join(' ')

    const thresholdY = padTop + plotH - (7.5 / 8) * plotH
    const barW = Math.max(2, plotW / blocks.length)

    return { width, height, padLeft, padTop, plotW, plotH, points, thresholdY, barW }
  }, [entropyResult])

  return (
    <section className="file-viewer analysis-viewer" aria-label={`${file.name} dosya analizi`}>
      <div className="viewer-tabs" role="tablist" aria-label="Dosya analizi sekmeleri">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'hex'}
          className={activeTab === 'hex' ? 'tab-active' : undefined}
          onClick={() => selectTab('hex')}
        >
          Hex
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'strings'}
          className={activeTab === 'strings' ? 'tab-active' : undefined}
          onClick={() => selectTab('strings')}
        >
          Strings
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'entropy'}
          className={activeTab === 'entropy' ? 'tab-active' : undefined}
          onClick={() => selectTab('entropy')}
        >
          Entropi
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'info'}
          className={activeTab === 'info' ? 'tab-active' : undefined}
          onClick={() => selectTab('info')}
        >
          Bilgi
        </button>
      </div>

      {activeTab === 'hex' && (
        <div className="hex-panel">
          <div className="analysis-toolbar">
            <form className="analysis-inline-form" onSubmit={handleGoToOffset}>
              <label htmlFor="hex-offset-input">Offset (Ctrl+G)</label>
              <input
                id="hex-offset-input"
                ref={offsetInputRef}
                type="text"
                value={offsetInput}
                onChange={(event) => setOffsetInput(event.target.value)}
                placeholder="0x0 veya bayt"
              />
              <button type="submit" disabled={hexLoading}>
                Git
              </button>
            </form>

            <form className="analysis-inline-form" onSubmit={(event) => void handleSearch(event)}>
              <select
                aria-label="Arama türü"
                value={searchMode}
                onChange={(event) => {
                  setSearchMode(event.target.value === 'hex' ? 'hex' : 'text')
                  setLastMatchOffset(null)
                }}
              >
                <option value="text">Metin</option>
                <option value="hex">Hex</option>
              </select>
              <input
                type="search"
                aria-label="Hex içinde ara"
                value={searchQuery}
                onChange={(event) => {
                  setSearchQuery(event.target.value)
                  setLastMatchOffset(null)
                }}
                placeholder={searchMode === 'hex' ? 'Örn: 4D 5A 90' : 'Metin ara'}
              />
              <button type="submit" disabled={hexLoading}>
                Ara
              </button>
            </form>

            <div className="analysis-pagination">
              <button
                type="button"
                disabled={hexLoading || chunkOffset <= 0}
                onClick={() => void loadChunk(Math.max(0, chunkOffset - HEX_CHUNK_BYTES))}
              >
                Önceki 64 KB
              </button>
              <span>
                0x{chunkOffset.toString(16)} – 0x{(chunkOffset + chunkBytes.length).toString(16)} /{' '}
                {file.size.toLocaleString()} B
              </span>
              <button
                type="button"
                disabled={hexLoading || chunkOffset + HEX_CHUNK_BYTES >= file.size}
                onClick={() => void loadChunk(chunkOffset + HEX_CHUNK_BYTES)}
              >
                Sonraki 64 KB
              </button>
            </div>

            {canEditHex && (
              <div className="analysis-pagination">
                <button
                  type="button"
                  data-testid="toggle-hex-edit-btn"
                  aria-pressed={hexEditing}
                  onClick={() => {
                    setHexEditing((prev) => !prev)
                    setEditingOffset(null)
                    setHexEditPage(0)
                    setHexSavedFeedback(false)
                  }}
                >
                  {hexEditing ? 'Salt Okunur' : 'Bayt Düzenle'}
                </button>
                {hexEditing && (
                  <>
                    <button
                      type="button"
                      className="primary-btn"
                      data-testid="save-hex-btn"
                      disabled={!hexDirty || hexSaving}
                      onClick={() => void performHexSave()}
                    >
                      {hexSaving ? 'Kaydediliyor…' : `Kaydet (${patchEntries.length})`}
                    </button>
                    <button
                      type="button"
                      data-testid="save-hex-as-btn"
                      disabled={!hexDirty || hexSaving}
                      onClick={() => void handleHexSaveAs()}
                    >
                      Farklı Kaydet
                    </button>
                    <button
                      type="button"
                      data-testid="revert-hex-btn"
                      disabled={!hexDirty || hexSaving}
                      onClick={() => {
                        setPatches({})
                        setEditingOffset(null)
                        setHexSavedFeedback(false)
                        onDirtyChange?.(false)
                      }}
                    >
                      Sıfırla
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {hexSavedFeedback && (
            <p
              className="editor-status-text is-saved"
              data-testid="save-success-status"
              role="status"
            >
              Byte değişiklikleri kaydedildi
            </p>
          )}
          {hexMessage && (
            <p className="analysis-status" role="status">
              {hexMessage}
            </p>
          )}

          {hexEditing ? (
            <div
              className="hex-viewer"
              data-testid="hex-edit-grid"
              aria-label="Düzenlenebilir onaltılık görünüm"
            >
              <div className="analysis-pagination" style={{ marginBottom: 8 }}>
                <button
                  type="button"
                  disabled={hexEditPage <= 0}
                  onClick={() => setHexEditPage((p) => Math.max(0, p - 1))}
                >
                  Önceki 1 KB
                </button>
                <span>
                  Görünüm: {hexEditPage + 1} / {Math.max(1, Math.ceil(chunkBytes.length / 1024))}
                </span>
                <button
                  type="button"
                  disabled={(hexEditPage + 1) * 1024 >= chunkBytes.length}
                  onClick={() => setHexEditPage((p) => p + 1)}
                >
                  Sonraki 1 KB
                </button>
              </div>
              {(() => {
                const startRel = hexEditPage * 1024
                const endRel = Math.min(chunkBytes.length, startRel + 1024)
                const rowItems: React.JSX.Element[] = []
                for (let rowRel = startRel; rowRel < endRel; rowRel += 16) {
                  const rowEnd = Math.min(endRel, rowRel + 16)
                  const absRow = chunkOffset + rowRel
                  const ascii = Array.from({ length: rowEnd - rowRel }, (_, idx) => {
                    const abs = absRow + idx
                    const b = patches[abs] ?? chunkBytes[rowRel + idx]
                    return b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : '.'
                  }).join('')
                  rowItems.push(
                    <div key={absRow} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <span>{absRow.toString(16).padStart(8, '0')}</span>
                      <span style={{ display: 'inline-flex', gap: 4, flexWrap: 'wrap' }}>
                        {Array.from({ length: rowEnd - rowRel }, (_, idx) => {
                          const abs = absRow + idx
                          const val = patches[abs] ?? chunkBytes[rowRel + idx]
                          const patched = patches[abs] !== undefined
                          if (editingOffset === abs) {
                            return (
                              <input
                                key={abs}
                                type="text"
                                autoFocus
                                maxLength={2}
                                className="hex-cell-input"
                                data-testid="hex-byte-input"
                                value={byteDraft}
                                onChange={(e) => setByteDraft(e.target.value)}
                                onBlur={commitByteInput}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitByteInput()
                                  if (e.key === 'Escape') {
                                    setEditingOffset(null)
                                    setByteDraft('')
                                  }
                                }}
                              />
                            )
                          }
                          return (
                            <button
                              key={abs}
                              type="button"
                              className={`hex-cell is-editable${patched ? ' is-patched' : ''}`}
                              data-testid={`hex-byte-${abs}`}
                              onClick={() => {
                                setEditingOffset(abs)
                                setByteDraft(val.toString(16).padStart(2, '0').toUpperCase())
                              }}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                padding: '0 2px',
                                font: 'inherit'
                              }}
                            >
                              {val.toString(16).padStart(2, '0').toUpperCase()}
                            </button>
                          )
                        })}
                      </span>
                      <span>|{ascii}|</span>
                    </div>
                  )
                }
                return rowItems
              })()}
            </div>
          ) : (
            <pre className="hex-viewer" aria-label="Dosyanın onaltılık görünümü">
              <span className="hex-header">Offset | Hex | ASCII</span>
              <span className="hex-data">{rows.length > 0 ? rows.join('\n') : 'Dosya boş.'}</span>
            </pre>
          )}
        </div>
      )}

      {activeTab === 'strings' && (
        <div className="strings-panel">
          <div className="analysis-toolbar">
            <label>
              En az uzunluk
              <input
                type="number"
                min={2}
                max={256}
                value={minLength}
                onChange={(event) => {
                  const next = Math.min(256, Math.max(2, Number(event.target.value) || 5))
                  setMinLength(next)
                }}
              />
            </label>
            <button
              type="button"
              disabled={stringsLoading}
              onClick={() => void loadStrings(minLength)}
            >
              Yenile
            </button>
            <label>
              Kodlama
              <select
                value={encodingFilter}
                onChange={(event) => {
                  setEncodingFilter(event.target.value as 'ALL' | 'ASCII' | 'UTF-16LE')
                  setStringsPage(0)
                }}
              >
                <option value="ALL">Tümü</option>
                <option value="ASCII">ASCII</option>
                <option value="UTF-16LE">UTF-16LE</option>
              </select>
            </label>
            <label>
              Süz
              <input
                type="search"
                value={stringsFilter}
                onChange={(event) => {
                  setStringsFilter(event.target.value)
                  setStringsPage(0)
                }}
                placeholder="Metin içinde ara"
              />
            </label>
          </div>

          {stringsLoading && <p role="status">Metin dizeleri çıkarılıyor…</p>}
          {stringsError && (
            <p className="error-message" role="alert">
              {stringsError}
            </p>
          )}
          {stringsResult?.truncated && (
            <p className="truncated-warning" role="status">
              50.000 dize sınırına ulaşıldı; kalan metinler gösterilmedi.
            </p>
          )}

          {stringsResult && !stringsLoading && (
            <>
              <div className="analysis-pagination">
                <span>{filteredStrings.length.toLocaleString()} sonuç</span>
                <button
                  type="button"
                  disabled={currentStringsPage === 0}
                  onClick={() => setStringsPage((p) => Math.max(0, p - 1))}
                >
                  Önceki
                </button>
                <span>
                  Sayfa {currentStringsPage + 1} / {totalStringPages}
                </span>
                <button
                  type="button"
                  disabled={currentStringsPage + 1 >= totalStringPages}
                  onClick={() => setStringsPage((p) => Math.min(totalStringPages - 1, p + 1))}
                >
                  Sonraki
                </button>
              </div>
              <div className="analysis-table-wrap">
                <table className="analysis-table">
                  <thead>
                    <tr>
                      <th>Offset</th>
                      <th>Kodlama</th>
                      <th>Metin</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleStrings.map((item, index) => (
                      <tr key={`${item.offset}-${item.encoding}-${index}`}>
                        <td>
                          <button
                            type="button"
                            className="offset-link"
                            onClick={() => {
                              setActiveTab('hex')
                              void loadChunk(Math.floor(item.offset / 16) * 16)
                            }}
                          >
                            0x{item.offset.toString(16).padStart(8, '0')}
                          </button>
                        </td>
                        <td>{item.encoding}</td>
                        <td className="string-value-cell">{item.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === 'entropy' && (
        <div className="entropy-panel">
          {entropyLoading && <p role="status">Entropi hesaplanıyor…</p>}
          {entropyError && (
            <p className="error-message" role="alert">
              {entropyError}
            </p>
          )}
          {entropyResult && (
            <>
              <div className="entropy-summary">
                <span>Genel Entropi: {entropyResult.overallEntropy.toFixed(2)} / 8.00</span>
                <span>Blok Sayısı: {entropyResult.blocks.length}</span>
                <span>Yüksek Entropi (&gt;7.5): {entropyResult.highEntropyBlockCount} blok</span>
              </div>
              {entropyResult.highEntropyBlockCount > 0 && (
                <p className="truncated-warning" role="status">
                  Yüksek entropili (&gt;7.5) bölgeler tespit edildi: şifreli veya sıkıştırılmış
                  olabilir.
                </p>
              )}
              {entropySvg ? (
                <svg
                  className="entropy-chart"
                  viewBox={`0 0 ${entropySvg.width} ${entropySvg.height}`}
                  role="img"
                  aria-label="Dosya Shannon entropisi çizgi grafiği"
                >
                  <rect
                    x={entropySvg.padLeft}
                    y={entropySvg.padTop}
                    width={entropySvg.plotW}
                    height={entropySvg.plotH}
                    className="entropy-chart-bg"
                  />
                  {entropyResult.blocks.map((block, index) => {
                    if (!block.highEntropy) return null
                    const x =
                      entropySvg.padLeft +
                      (entropyResult.blocks.length > 1
                        ? (index / (entropyResult.blocks.length - 1)) * entropySvg.plotW -
                          entropySvg.barW / 2
                        : 0)
                    return (
                      <rect
                        key={block.offset}
                        x={Math.max(entropySvg.padLeft, x)}
                        y={entropySvg.padTop}
                        width={entropySvg.barW}
                        height={entropySvg.plotH}
                        className="entropy-high-zone"
                      />
                    )
                  })}
                  <line
                    x1={entropySvg.padLeft}
                    y1={entropySvg.thresholdY}
                    x2={entropySvg.padLeft + entropySvg.plotW}
                    y2={entropySvg.thresholdY}
                    className="entropy-threshold-line"
                  />
                  <polyline fill="none" points={entropySvg.points} className="entropy-line" />
                  <text x={4} y={entropySvg.padTop + 10} className="entropy-axis-label">
                    8.0
                  </text>
                  <text x={4} y={entropySvg.thresholdY + 4} className="entropy-axis-label">
                    7.5
                  </text>
                  <text
                    x={4}
                    y={entropySvg.padTop + entropySvg.plotH}
                    className="entropy-axis-label"
                  >
                    0.0
                  </text>
                  <text
                    x={entropySvg.padLeft}
                    y={entropySvg.height - 6}
                    className="entropy-axis-label"
                  >
                    0x0
                  </text>
                  <text
                    x={entropySvg.padLeft + entropySvg.plotW - 72}
                    y={entropySvg.height - 6}
                    className="entropy-axis-label"
                  >
                    {entropyResult.totalSize.toLocaleString()} B
                  </text>
                </svg>
              ) : (
                <p>Boş dosya için entropi grafiği çizilemedi.</p>
              )}
            </>
          )}
        </div>
      )}

      {activeTab === 'info' && (
        <div className="analysis-info-panel">
          {infoLoading && (
            <div className="analysis-status" role="status">
              Hash özeti hesaplanıyor… {hashProgress}%
              <progress max={100} value={hashProgress} />
            </div>
          )}
          {infoError && (
            <p className="error-message" role="alert">
              {infoError}
            </p>
          )}
          <dl className="analysis-meta-list">
            <div>
              <dt>Tespit Edilen Biçim</dt>
              <dd>
                {file.detectedFormat ?? 'unknown'} ({file.detectionSource ?? 'unknown'})
              </dd>
            </div>
            <div>
              <dt>MIME Türü</dt>
              <dd>{file.mimeType ?? 'unknown'}</dd>
            </div>
            <div>
              <dt>Magic Bytes (İlk 16 bayt)</dt>
              <dd className="mono-cell">{metaInfo?.magicBytesHex || '—'}</dd>
            </div>
            <div>
              <dt>Boyut</dt>
              <dd>{(metaInfo?.size ?? file.size).toLocaleString()} bayt</dd>
            </div>
            <div>
              <dt>Oluşturulma Tarihi</dt>
              <dd>{metaInfo?.createdAt ? new Date(metaInfo.createdAt).toLocaleString() : '—'}</dd>
            </div>
            <div>
              <dt>Değiştirilme Tarihi</dt>
              <dd>{metaInfo?.modifiedAt ? new Date(metaInfo.modifiedAt).toLocaleString() : '—'}</dd>
            </div>
            <div>
              <dt>MD5</dt>
              <dd className="mono-cell copyable-cell">
                <span>{hashes?.md5 ?? 'Hesaplanıyor…'}</span>
                {hashes?.md5 && (
                  <button
                    type="button"
                    className="copy-btn"
                    onClick={() => void navigator.clipboard?.writeText(hashes.md5)}
                  >
                    Kopyala
                  </button>
                )}
              </dd>
            </div>
            <div>
              <dt>SHA-1</dt>
              <dd className="mono-cell copyable-cell">
                <span>{hashes?.sha1 ?? 'Hesaplanıyor…'}</span>
                {hashes?.sha1 && (
                  <button
                    type="button"
                    className="copy-btn"
                    onClick={() => void navigator.clipboard?.writeText(hashes.sha1)}
                  >
                    Kopyala
                  </button>
                )}
              </dd>
            </div>
            <div>
              <dt>SHA-256</dt>
              <dd className="mono-cell copyable-cell">
                <span>{hashes?.sha256 ?? 'Hesaplanıyor…'}</span>
                {hashes?.sha256 && (
                  <button
                    type="button"
                    className="copy-btn"
                    onClick={() => void navigator.clipboard?.writeText(hashes.sha256)}
                  >
                    Kopyala
                  </button>
                )}
              </dd>
            </div>
          </dl>
        </div>
      )}
    </section>
  )
}
