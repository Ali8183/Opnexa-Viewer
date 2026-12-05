import { describe, expect, it } from 'vitest'
import { parseExifToolOutput } from './metadata'

describe('parseExifToolOutput', () => {
  it('groups file, EXIF, GPS, audio, and video tags', () => {
    const groups = parseExifToolOutput(
      JSON.stringify([
        {
          SourceFile: 'foto & deneme.tiff',
          'File:FileType': 'TIFF',
          'IFD0:Make': 'E2E Camera',
          'GPS:GPSLatitude': 41.1,
          'Audio:Codec': 'AAC',
          'QuickTime:Duration': 1.25
        }
      ])
    )

    expect(groups).toEqual([
      { name: 'Dosya', items: [{ key: 'FileType', value: 'TIFF' }] },
      { name: 'EXIF', items: [{ key: 'Make', value: 'E2E Camera' }] },
      { name: 'GPS', items: [{ key: 'GPSLatitude', value: '41.1' }] },
      { name: 'Ses', items: [{ key: 'Codec', value: 'AAC' }] },
      { name: 'Video', items: [{ key: 'Duration', value: '1.25' }] }
    ])
  })

  it('reports invalid ExifTool output explicitly', () => {
    expect(() => parseExifToolOutput('{invalid')).toThrow('ExifTool geçerli JSON')
    expect(() => parseExifToolOutput('[]')).toThrow('metadata çıktısı geçersiz')
  })
})
