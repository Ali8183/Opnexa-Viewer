import { describe, expect, it } from 'vitest'
import { verifyImageMagickArchive } from './fetch-tools'

describe('ImageMagick download verification', () => {
  it('accepts a matching SHA-256 and rejects a modified archive', () => {
    const archive = Buffer.from('abc')
    const sha256 = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    expect(() => verifyImageMagickArchive(archive, sha256)).not.toThrow()
    expect(() => verifyImageMagickArchive(archive, '0'.repeat(64))).toThrow(
      'SHA-256 doğrulaması başarısız'
    )
  })
})
