import type { AppLanguage } from '../../../shared/types'
import { translations, type TranslationKey } from '../i18n'

const shortcutItems: Array<{ keys: string; labelKey: TranslationKey }> = [
  { keys: 'Ctrl+O', labelKey: 'shortcuts.open' },
  { keys: 'Ctrl+W', labelKey: 'shortcuts.closeTab' },
  { keys: 'Ctrl+Tab', labelKey: 'shortcuts.nextTab' },
  { keys: 'Ctrl+Shift+Tab', labelKey: 'shortcuts.prevTab' },
  { keys: 'Ctrl+G', labelKey: 'shortcuts.gotoOffset' },
  { keys: 'Ctrl+F', labelKey: 'shortcuts.find' },
  { keys: 'Ctrl+S', labelKey: 'shortcuts.save' },
  { keys: 'Ctrl+Shift+S', labelKey: 'shortcuts.convert' },
  { keys: 'Ctrl+,', labelKey: 'shortcuts.settings' },
  { keys: '?', labelKey: 'shortcuts.help' }
]

export function ShortcutsModal({
  language,
  onClose
}: {
  language: AppLanguage
  onClose: () => void
}): React.JSX.Element {
  const t = (key: TranslationKey): string => translations[language][key]

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <section
        className="modal-dialog shortcuts-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={t('shortcuts.title')}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="modal-header">
          <h2>{t('shortcuts.title')}</h2>
          <button type="button" onClick={onClose}>
            {t('settings.close')}
          </button>
        </header>
        <ul className="shortcuts-list">
          {shortcutItems.map((item) => (
            <li key={item.keys}>
              <kbd>{item.keys}</kbd>
              <span>{t(item.labelKey)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
