import { describe, expect, it } from 'vitest'
import { translations } from './i18n'

describe('i18n translation dictionaries', () => {
  it('has identical keys between tr and en with non-empty values', () => {
    const trKeys = Object.keys(translations.tr).sort()
    const enKeys = Object.keys(translations.en).sort()
    expect(trKeys).toEqual(enKeys)
    for (const key of trKeys) {
      expect(translations.tr[key as keyof typeof translations.tr].trim().length).toBeGreaterThan(0)
      expect(translations.en[key as keyof typeof translations.en].trim().length).toBeGreaterThan(0)
    }
  })
})
