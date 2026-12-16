import { describe, expect, it } from 'vitest'
import type { FileInfo } from '../../shared/types'
import {
  closeTab,
  cycleActiveTab,
  evictInactiveTabContents,
  openOrFocusTab,
  reorderTab,
  setTabDirty,
  type TabsState
} from './tabs'

function makeFile(name: string): FileInfo {
  return {
    path: `C:\\test\\${name}`,
    name,
    extension: name.split('.').pop() ?? '',
    size: 128
  }
}

describe('tabs state helpers', () => {
  it('opens new tabs and focuses existing tab instead of duplicating same file path', () => {
    let state: TabsState = { tabs: [], activeTabId: null }
    state = openOrFocusTab(state, makeFile('a.txt'), 1)
    state = openOrFocusTab(state, makeFile('b.txt'), 2)
    expect(state.tabs).toHaveLength(2)
    expect(state.activeTabId).toBe('C:\\test\\b.txt')

    // Aynı dosya tekrar açılınca sekme sayısı artmamalı, mevcut sekmeye dönmeli
    state = openOrFocusTab(state, makeFile('a.txt'), 3)
    expect(state.tabs).toHaveLength(2)
    expect(state.activeTabId).toBe('C:\\test\\a.txt')
  })

  it('closes tabs and switches active tab to neighbor, cycles, and reorders', () => {
    let state: TabsState = { tabs: [], activeTabId: null }
    state = openOrFocusTab(state, makeFile('1.txt'), 1)
    state = openOrFocusTab(state, makeFile('2.txt'), 2)
    state = openOrFocusTab(state, makeFile('3.txt'), 3)

    state = reorderTab(state, 'C:\\test\\3.txt', 'C:\\test\\1.txt')
    expect(state.tabs.map((t) => t.file.name)).toEqual(['3.txt', '1.txt', '2.txt'])

    state = cycleActiveTab(state, 1, 4)
    expect(state.activeTabId).toBe('C:\\test\\1.txt')

    state = closeTab(state, 'C:\\test\\1.txt')
    expect(state.tabs.map((t) => t.file.name)).toEqual(['3.txt', '2.txt'])
    expect(state.activeTabId).toBe('C:\\test\\2.txt')
  })

  it('evicts stale or large background tab contents while keeping active tab content', () => {
    let state: TabsState = { tabs: [], activeTabId: null }
    state = openOrFocusTab(state, makeFile('a.bin'), 1)
    state.tabs[0].content = new Uint8Array(5 * 1024 * 1024)
    state = openOrFocusTab(state, makeFile('b.txt'), 2)
    state.tabs[1].content = 'small b'
    state = openOrFocusTab(state, makeFile('c.txt'), 3)
    state.tabs[2].content = 'small c'
    state = openOrFocusTab(state, makeFile('d.txt'), 4)
    state.tabs[3].content = 'active d'

    const evicted = evictInactiveTabContents(state)
    expect(evicted.tabs.find((t) => t.file.name === 'a.bin')?.content).toBeNull()
    expect(evicted.tabs.find((t) => t.file.name === 'b.txt')?.content).toBe('small b')
    expect(evicted.tabs.find((t) => t.file.name === 'c.txt')?.content).toBe('small c')
    expect(evicted.tabs.find((t) => t.file.name === 'd.txt')?.content).toBe('active d')
  })

  it('never evicts dirty background tabs that have unsaved changes', () => {
    let state: TabsState = { tabs: [], activeTabId: null }
    state = openOrFocusTab(state, makeFile('dirty.bin'), 1)
    state.tabs[0].content = new Uint8Array(5 * 1024 * 1024)
    state = setTabDirty(state, 'C:\\test\\dirty.bin', true)
    state = openOrFocusTab(state, makeFile('other.txt'), 2)
    state.tabs[1].content = 'active'

    const evicted = evictInactiveTabContents(state)
    expect(evicted.tabs.find((t) => t.file.name === 'dirty.bin')?.content).not.toBeNull()
  })
})
