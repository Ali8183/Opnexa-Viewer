import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppStore, DEFAULT_SETTINGS } from './store'

describe('AppStore', () => {
  let root: string
  let store: AppStore

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'app-store-test-'))
    store = new AppStore(root)
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('returns default settings when file is missing or corrupt JSON', async () => {
    expect(await store.getSettings()).toEqual(DEFAULT_SETTINGS)

    await writeFile(join(root, 'settings.json'), '{not-valid-json', 'utf8')
    expect(await store.getSettings()).toEqual(DEFAULT_SETTINGS)
  })

  it('persists settings updates and clamps invalid ranges', async () => {
    const saved = await store.updateSettings({
      theme: 'light',
      language: 'en',
      defaultStringsMinLength: 200,
      textFontSize: 4
    })
    expect(saved).toEqual({
      theme: 'light',
      language: 'en',
      defaultStringsMinLength: 64,
      textFontSize: 10
    })

    const persisted = JSON.parse(await readFile(join(root, 'settings.json'), 'utf8'))
    expect(persisted).toEqual(saved)
  })

  it('maintains deduplicated recents capped at 20 and supports remove/clear', async () => {
    for (let i = 1; i <= 25; i += 1) {
      await store.addRecent(`C:\\files\\doc-${i}.txt`, 'file')
    }
    let recents = await store.getRecents()
    expect(recents).toHaveLength(20)
    expect(recents[0].path).toBe('C:\\files\\doc-25.txt')
    expect(recents.at(-1)?.path).toBe('C:\\files\\doc-6.txt')

    // Var olan dosyayı tekrar ekleyince en üste taşınır
    recents = await store.addRecent('C:\\files\\doc-10.txt', 'file')
    expect(recents).toHaveLength(20)
    expect(recents[0].path).toBe('C:\\files\\doc-10.txt')

    recents = await store.removeRecent('C:\\files\\doc-10.txt')
    expect(recents).toHaveLength(19)

    await store.clearRecents()
    expect(await store.getRecents()).toEqual([])
  })

  it('handles corrupt recents JSON gracefully', async () => {
    await writeFile(join(root, 'recents.json'), 'broken', 'utf8')
    expect(await store.getRecents()).toEqual([])
  })
})
