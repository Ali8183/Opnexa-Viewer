import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MediaRegistry } from './mediaRegistry'

describe('media protocol authorization', () => {
  it('only resolves registered opaque tokens', () => {
    const registry = new MediaRegistry()
    const { token, path } = registry.authorize(resolve('media', 'clip.mp4'))

    expect(registry.resolveRequest(`app-file://${token}/media`)).toBe(path)
  })

  it.each([
    'app-file://unknown/media',
    'app-file://token/../secret',
    'app-file://token/media/../../secret',
    'app-file://token/media?path=C:\\secret',
    'file:///C:/secret'
  ])('rejects unauthorized protocol URL %s', (url) => {
    expect(new MediaRegistry().resolveRequest(url)).toBeNull()
  })

  it('rejects relative file paths when authorizing', () => {
    expect(() => new MediaRegistry().authorize('relative\\clip.mp4')).toThrow(
      'Medya dosya yolu mutlak olmalıdır.'
    )
  })
})
