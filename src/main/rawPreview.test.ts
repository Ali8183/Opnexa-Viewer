import { describe, expect, it } from 'vitest'
import { selectRawPreviewTag } from './rawPreview'

describe('RAW embedded preview selection', () => {
  it('prefers PreviewImage, then JpgFromRaw, then ThumbnailImage', () => {
    expect(
      selectRawPreviewTag({
        PreviewImage: 'Binary data 300 bytes',
        JpgFromRaw: 'Binary data 200 bytes',
        ThumbnailImage: 'Binary data 100 bytes'
      })
    ).toBe('PreviewImage')
    expect(selectRawPreviewTag({ JpgFromRaw: 'Binary data 200 bytes' })).toBe('JpgFromRaw')
    expect(selectRawPreviewTag({ ThumbnailImage: 'Binary data 100 bytes' })).toBe('ThumbnailImage')
    expect(selectRawPreviewTag({})).toBeNull()
  })
})
