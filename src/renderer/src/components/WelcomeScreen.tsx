import type { AppLanguage, RecentEntry } from '../../../shared/types'
import { translations, type TranslationKey } from '../i18n'
import { getFileCategoryIcon } from '../tabs'

export function WelcomeScreen({
  language,
  recents,
  onOpenFiles,
  onOpenFolder,
  onOpenRecent,
  onRemoveRecent,
  onClearRecents
}: {
  language: AppLanguage
  recents: RecentEntry[]
  onOpenFiles: () => void
  onOpenFolder: () => void
  onOpenRecent: (entry: RecentEntry) => void
  onRemoveRecent: (path: string) => void
  onClearRecents: () => void
}): React.JSX.Element {
  const t = (key: TranslationKey): string => translations[language][key]

  return (
    <section className="welcome-screen" aria-label={t('app.title')}>
      <div className="welcome-card">
        <h1>{t('app.title')}</h1>
        <p className="welcome-subtitle">{t('welcome.subtitle')}</p>

        <div className="welcome-actions">
          <button type="button" className="primary-btn" onClick={onOpenFiles}>
            {t('toolbar.openFile')}
          </button>
          <button type="button" onClick={onOpenFolder}>
            {t('toolbar.openFolder')}
          </button>
        </div>

        <section className="welcome-recents" aria-label={t('welcome.recentTitle')}>
          <div className="welcome-recents-header">
            <h2>{t('welcome.recentTitle')}</h2>
            {recents.length > 0 && (
              <button type="button" onClick={onClearRecents}>
                {t('welcome.clearRecents')}
              </button>
            )}
          </div>
          {recents.length === 0 ? (
            <p className="welcome-recent-empty">{t('welcome.recentEmpty')}</p>
          ) : (
            <ul className="welcome-recent-list">
              {recents.map((entry) => {
                const icon =
                  entry.kind === 'folder'
                    ? '📁'
                    : getFileCategoryIcon({
                        path: entry.path,
                        name: entry.name,
                        extension: entry.extension,
                        size: 0
                      })
                return (
                  <li key={`${entry.kind}:${entry.path}`} className="welcome-recent-item">
                    <button
                      type="button"
                      className="welcome-recent-open"
                      onClick={() => onOpenRecent(entry)}
                    >
                      <span aria-hidden="true">{icon}</span>
                      <span className="welcome-recent-name">{entry.name}</span>
                      <span className="welcome-recent-path">{entry.path}</span>
                    </button>
                    <button
                      type="button"
                      className="welcome-recent-remove"
                      aria-label={`${t('welcome.removeRecent')}: ${entry.name}`}
                      onClick={() => onRemoveRecent(entry.path)}
                    >
                      ×
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="welcome-categories">
          <h2>{t('welcome.categoriesTitle')}</h2>
          <p>{t('welcome.categoriesList')}</p>
        </section>
      </div>
    </section>
  )
}
