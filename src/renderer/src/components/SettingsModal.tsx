import type { AppLanguage, AppSettings, ThemeMode } from '../../../shared/types'
import { translations, type TranslationKey } from '../i18n'

export function SettingsModal({
  settings,
  onUpdateSettings,
  onClearRecents,
  onOpenComponents,
  onClose
}: {
  settings: AppSettings
  onUpdateSettings: (patch: Partial<AppSettings>) => void
  onClearRecents: () => void
  onOpenComponents: () => void
  onClose: () => void
}): React.JSX.Element {
  const t = (key: TranslationKey): string => translations[settings.language][key]

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <section
        className="modal-dialog settings-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t('settings.title')}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="modal-header">
          <h2>{t('settings.title')}</h2>
          <button type="button" onClick={onClose}>
            {t('settings.close')}
          </button>
        </header>

        <div className="settings-grid">
          <label className="settings-field">
            <span>{t('settings.theme')}</span>
            <select
              value={settings.theme}
              aria-label={t('settings.theme')}
              onChange={(event) => onUpdateSettings({ theme: event.target.value as ThemeMode })}
            >
              <option value="dark">{t('settings.themeDark')}</option>
              <option value="light">{t('settings.themeLight')}</option>
              <option value="system">{t('settings.themeSystem')}</option>
            </select>
          </label>

          <label className="settings-field">
            <span>{t('settings.language')}</span>
            <select
              value={settings.language}
              aria-label={t('settings.language')}
              onChange={(event) =>
                onUpdateSettings({ language: event.target.value as AppLanguage })
              }
            >
              <option value="tr">{t('settings.langTr')}</option>
              <option value="en">{t('settings.langEn')}</option>
            </select>
          </label>

          <label className="settings-field">
            <span>{t('settings.stringsMinLength')}</span>
            <input
              type="number"
              min={2}
              max={64}
              value={settings.defaultStringsMinLength}
              aria-label={t('settings.stringsMinLength')}
              onChange={(event) =>
                onUpdateSettings({
                  defaultStringsMinLength: Number.parseInt(event.target.value, 10) || 5
                })
              }
            />
          </label>

          <label className="settings-field">
            <span>{t('settings.textFontSize')}</span>
            <input
              type="number"
              min={10}
              max={32}
              value={settings.textFontSize}
              aria-label={t('settings.textFontSize')}
              onChange={(event) =>
                onUpdateSettings({
                  textFontSize: Number.parseInt(event.target.value, 10) || 14
                })
              }
            />
          </label>
        </div>

        <div className="settings-policy-note" data-testid="settings-update-policy">
          <strong>{t('settings.updatePolicyTitle')}: </strong>
          <span>{t('settings.updatePolicyBody')}</span>
        </div>

        <footer className="settings-actions">
          <button type="button" onClick={onClearRecents}>
            {t('settings.clearRecents')}
          </button>
          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenComponents()
            }}
          >
            {t('settings.openComponents')}
          </button>
        </footer>
      </section>
    </div>
  )
}
