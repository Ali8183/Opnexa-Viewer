import { useEffect, useMemo, useState } from 'react'
import type {
  AppLanguage,
  ExportTargetCategory,
  ExportTargetOption,
  FileInfo,
  UniversalConvertResult
} from '../../../shared/types'
import { translations, type TranslationKey } from '../i18n'

function formatBytes(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(2)} MB`
}

export function ConvertModal({
  file,
  language,
  onOpenComponents,
  onOpenConvertedFile,
  onClose
}: {
  file: FileInfo
  language: AppLanguage
  onOpenComponents: () => void
  onOpenConvertedFile: (info: FileInfo) => void
  onClose: () => void
}): React.JSX.Element {
  const t = (key: TranslationKey): string => translations[language][key]

  const [targets, setTargets] = useState<ExportTargetOption[]>([])
  const [loadingTargets, setLoadingTargets] = useState(true)
  const [search, setSearch] = useState('')
  const [selectedFormat, setSelectedFormat] = useState<string>('')
  const [quality, setQuality] = useState<number>(90)
  const [pretty, setPretty] = useState<boolean>(true)
  const [delimiter, setDelimiter] = useState<',' | ';' | '\t'>(',')
  const [converting, setConverting] = useState(false)
  const [progress, setProgress] = useState<{ percent: number; stage?: string } | null>(null)
  const [activeJobId, setActiveJobId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<UniversalConvertResult | null>(null)

  useEffect(() => {
    let active = true
    window.api
      .getExportTargets(file.path)
      .then((list) => {
        if (!active) return
        setTargets(list)
        if (list.length > 0) setSelectedFormat(list[0].targetFormat)
      })
      .catch((cause) => {
        if (!active) return
        setError(cause instanceof Error ? cause.message : 'Hedef formatlar listelenemedi.')
      })
      .finally(() => {
        if (active) setLoadingTargets(false)
      })
    return () => {
      active = false
    }
  }, [file.path])

  const filteredTargets = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return targets
    return targets.filter(
      (item) =>
        item.targetFormat.toLowerCase().includes(q) ||
        item.label.toLowerCase().includes(q) ||
        item.extensions.some((ext) => ext.toLowerCase().includes(q)) ||
        (item.description?.toLowerCase().includes(q) ?? false)
    )
  }, [search, targets])

  const selectedOption = useMemo(
    () =>
      filteredTargets.find((item) => item.targetFormat === selectedFormat) ??
      targets.find((item) => item.targetFormat === selectedFormat) ??
      filteredTargets[0] ??
      null,
    [filteredTargets, selectedFormat, targets]
  )

  const categoryLabel = (category: ExportTargetCategory): string =>
    t(`convert.cat.${category}` as TranslationKey)

  const needsMissingComponent = Boolean(
    selectedOption?.requiresComponent && !selectedOption.componentInstalled
  )

  const handleStartConvert = async (): Promise<void> => {
    if (!selectedOption || converting) return
    setError(null)
    setResult(null)

    try {
      const picked = await window.api.pickExportDestination(file.path, selectedOption.targetFormat)
      if (picked.canceled || !picked.filePath) return

      const jobId = `export-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      setActiveJobId(jobId)
      setConverting(true)
      setProgress({ percent: 0 })

      const unsubscribe = window.api.onExportProgress((update) => {
        if (update.jobId === jobId) {
          setProgress({ percent: update.percent, stage: update.stage })
        }
      })

      try {
        const res = await window.api.exportFile({
          sourcePath: file.path,
          outputPath: picked.filePath,
          targetFormat: selectedOption.targetFormat,
          jobId,
          options: {
            quality,
            pretty,
            delimiter
          }
        })
        setResult(res)
      } finally {
        unsubscribe()
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Dönüştürme başarısız oldu.')
    } finally {
      setConverting(false)
      setActiveJobId(null)
      setProgress(null)
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={converting ? undefined : onClose}>
      <section
        className="modal-dialog convert-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t('convert.title')}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="modal-header">
          <h2>{t('convert.title')}</h2>
          <button type="button" disabled={converting} onClick={onClose}>
            {t('settings.close')}
          </button>
        </header>

        <div className="convert-source-summary">
          <span>
            <strong>{t('convert.sourceLabel')}:</strong> {file.name} ({formatBytes(file.size)})
          </span>
          {file.detectedFormat && <code>{file.detectedFormat}</code>}
        </div>

        <input
          type="search"
          className="convert-search"
          data-testid="convert-target-search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('convert.searchPlaceholder')}
          disabled={converting}
        />

        {loadingTargets ? (
          <p className="convert-status">{t('convert.loadingTargets')}</p>
        ) : filteredTargets.length === 0 ? (
          <p className="convert-status">{t('convert.noTargets')}</p>
        ) : (
          <div className="convert-target-list" role="listbox" aria-label={t('convert.title')}>
            {filteredTargets.map((item) => {
              const isSelected = selectedOption?.targetFormat === item.targetFormat
              return (
                <button
                  key={item.targetFormat}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-testid={`convert-target-${item.targetFormat}`}
                  className={`convert-target-item${isSelected ? ' is-selected' : ''}`}
                  disabled={converting}
                  onClick={() => {
                    setSelectedFormat(item.targetFormat)
                    setResult(null)
                    setError(null)
                  }}
                >
                  <div className="convert-target-main">
                    <strong>{item.label}</strong>
                    {item.description && <span>{item.description}</span>}
                  </div>
                  <div className="convert-target-badges">
                    <span className="convert-badge is-category">
                      {categoryLabel(item.category)}
                    </span>
                    {item.lossless && (
                      <span className="convert-badge is-lossless">{t('convert.lossless')}</span>
                    )}
                    {item.engine === 'builtin' ? (
                      <span className="convert-badge is-builtin">{t('convert.badgeBuiltin')}</span>
                    ) : item.componentInstalled ? (
                      <span className="convert-badge is-installed">
                        {t('convert.badgeInstalled')}
                      </span>
                    ) : (
                      <span className="convert-badge is-missing">
                        {t('convert.badgeNeedsComponent')} ({item.requiresComponent})
                      </span>
                    )}
                  </div>
                </button>
              )
            })}
          </div>
        )}

        {selectedOption && (
          <div className="convert-options-row">
            {['jpg', 'webp', 'avif', 'mp3', 'mp4', 'webm'].includes(
              selectedOption.targetFormat
            ) && (
              <label>
                {t('convert.qualityLabel')}: {quality}%
                <input
                  type="range"
                  min={50}
                  max={100}
                  step={5}
                  value={quality}
                  disabled={converting}
                  onChange={(event) => setQuality(Number(event.target.value))}
                />
              </label>
            )}
            {['json', 'xml'].includes(selectedOption.targetFormat) && (
              <label className="convert-checkbox">
                <input
                  type="checkbox"
                  checked={pretty}
                  disabled={converting}
                  onChange={(event) => setPretty(event.target.checked)}
                />
                {t('convert.prettyLabel')}
              </label>
            )}
            {selectedOption.targetFormat === 'csv' && (
              <label>
                {t('convert.delimiterLabel')}:
                <select
                  value={delimiter}
                  disabled={converting}
                  onChange={(event) => setDelimiter(event.target.value as ',' | ';' | '\t')}
                >
                  <option value=",">Virgül (,)</option>
                  <option value=";">Noktalı virgül (;)</option>
                  <option value={'\t'}>Sekme (Tab)</option>
                </select>
              </label>
            )}
          </div>
        )}

        {needsMissingComponent && (
          <div className="convert-component-warning" role="status">
            <span>{t('convert.installComponentHint')}</span>
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenComponents()
              }}
            >
              {t('convert.openComponentsButton')}
            </button>
          </div>
        )}

        {converting && progress && (
          <div className="convert-progress" role="status">
            <span>
              {t('convert.converting')} {progress.percent}%
              {progress.stage ? ` — ${progress.stage}` : ''}
            </span>
            <progress max={100} value={progress.percent} />
          </div>
        )}

        {error && (
          <p className="error-message" role="alert">
            {error}
          </p>
        )}

        {result && (
          <div className="convert-success" data-testid="convert-success-banner" role="status">
            <div>
              <strong>{t('convert.successTitle')}</strong>
              <p>
                <code>{result.outputPath}</code> ({formatBytes(result.bytesWritten)})
              </p>
              {result.warnings.map((warn, idx) => (
                <p key={idx} className="convert-warn-line">
                  {warn}
                </p>
              ))}
            </div>
            <div className="convert-success-actions">
              <button
                type="button"
                data-testid="convert-open-new-tab"
                onClick={() => {
                  void window.api.getFileInfo(result.outputPath).then((info) => {
                    onOpenConvertedFile(info)
                    onClose()
                  })
                }}
              >
                {t('convert.openNewTab')}
              </button>
              <button type="button" onClick={() => void window.api.showInFolder(result.outputPath)}>
                {t('convert.showInFolder')}
              </button>
            </div>
          </div>
        )}

        <footer className="convert-footer">
          {converting && activeJobId ? (
            <button type="button" onClick={() => void window.api.cancelExport(activeJobId)}>
              {t('convert.cancelButton')}
            </button>
          ) : (
            <button
              type="button"
              className="primary-btn"
              data-testid="convert-start-btn"
              disabled={!selectedOption || loadingTargets || needsMissingComponent}
              onClick={() => void handleStartConvert()}
            >
              {t('convert.startButton')}
            </button>
          )}
        </footer>
      </section>
    </div>
  )
}
