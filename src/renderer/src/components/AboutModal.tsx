import { useEffect, useState } from 'react'
import type { AboutInfo, AppLanguage, UpdateCheckResult } from '../../../shared/types'
import { APP_METADATA } from '../../../shared/appMetadata'
import { translations, type TranslationKey } from '../i18n'

export function AboutModal({
  language,
  onClose
}: {
  language: AppLanguage
  onClose: () => void
}): React.JSX.Element {
  const t = (key: TranslationKey, params?: Record<string, string>): string => {
    let text: string = translations[language][key]
    if (params) {
      for (const [paramKey, value] of Object.entries(params)) {
        text = text.replace(`{${paramKey}}`, value)
      }
    }
    return text
  }
  const [about, setAbout] = useState<AboutInfo | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [checkingUpdate, setCheckingUpdate] = useState(false)
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null)
  const [openUrlError, setOpenUrlError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    void window.api
      .getAboutInfo()
      .then((info) => {
        if (active) setAbout(info)
      })
      .catch((cause: unknown) => {
        if (active) {
          setLoadError(
            cause instanceof Error ? cause.message : 'Sürüm ve lisans bilgisi okunamadı.'
          )
        }
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <section
        className="modal-dialog about-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t('about.title')}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="modal-header">
          <h2>{t('about.title')}</h2>
          <button type="button" onClick={onClose}>
            {t('settings.close')}
          </button>
        </header>

        <div className="about-summary">
          <p>
            <strong>{about?.name ?? APP_METADATA.name}</strong> — {t('about.versionLabel')}{' '}
            <code>{about?.version ?? APP_METADATA.version}</code>
          </p>
          <p className="about-desc">{about?.description ?? APP_METADATA.description}</p>
          {about && (
            <p className="about-runtimes">
              Electron v{about.electronVersion} · Chromium v{about.chromiumVersion} · Node v
              {about.nodeVersion}
            </p>
          )}

          <div className="about-update-check">
            <button
              type="button"
              data-testid="check-updates-button"
              disabled={checkingUpdate}
              onClick={() => {
                setCheckingUpdate(true)
                setOpenUrlError(null)
                void window.api
                  .checkForUpdates()
                  .then((result) => setUpdateResult(result))
                  .catch((cause: unknown) =>
                    setUpdateResult({
                      status: 'error',
                      currentVersion: about?.version ?? APP_METADATA.version,
                      message:
                        cause instanceof Error ? cause.message : 'Güncelleme denetimi başarısız.'
                    })
                  )
                  .finally(() => setCheckingUpdate(false))
              }}
            >
              {checkingUpdate ? t('about.checkingUpdates') : t('about.checkUpdates')}
            </button>

            {updateResult && (
              <div className="about-update-status" data-testid="update-check-status" role="status">
                {updateResult.status === 'not-configured' && <p>{updateResult.message}</p>}
                {updateResult.status === 'up-to-date' && (
                  <p>{t('about.upToDate', { version: updateResult.currentVersion })}</p>
                )}
                {updateResult.status === 'no-published-release' && (
                  <p>{t('about.noPublishedRelease', { version: updateResult.currentVersion })}</p>
                )}
                {updateResult.status === 'error' && (
                  <p className="error-message">{updateResult.message}</p>
                )}
                {updateResult.status === 'update-available' && (
                  <div>
                    <p>
                      <strong>
                        {t('about.updateAvailable', { version: updateResult.latestVersion })}
                      </strong>
                    </p>
                    {updateResult.releaseNotes && (
                      <pre className="about-release-notes">{updateResult.releaseNotes}</pre>
                    )}
                    <button
                      type="button"
                      data-testid="open-release-page-button"
                      onClick={() => {
                        void window.api.openReleasePage(updateResult.releaseUrl).catch((err) => {
                          setOpenUrlError(
                            err instanceof Error ? err.message : 'İndirme sayfası açılamadı.'
                          )
                        })
                      }}
                    >
                      {t('about.openDownloadPage')}
                    </button>
                  </div>
                )}
                {openUrlError && <p className="error-message">{openUrlError}</p>}
              </div>
            )}
          </div>
        </div>

        <section className="about-licenses" aria-label={t('about.licensesTitle')}>
          <h3>{t('about.licensesTitle')}</h3>
          {loadError ? (
            <p className="error-message" role="alert">
              {loadError}
            </p>
          ) : (
            <pre className="about-licenses-text" data-testid="about-licenses-text">
              {about ? about.licensesMarkdown : t('loading.reading')}
            </pre>
          )}
        </section>
      </section>
    </div>
  )
}
