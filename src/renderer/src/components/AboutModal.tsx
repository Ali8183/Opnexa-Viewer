import { useEffect, useState } from 'react'
import type { AboutInfo, AppLanguage } from '../../../shared/types'
import { APP_METADATA } from '../../../shared/appMetadata'
import { translations, type TranslationKey } from '../i18n'

export function AboutModal({
  language,
  onClose
}: {
  language: AppLanguage
  onClose: () => void
}): React.JSX.Element {
  const t = (key: TranslationKey): string => translations[language][key]
  const [about, setAbout] = useState<AboutInfo | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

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
