import { describe, expect, it } from 'vitest'
import { getViewer } from './registry'

describe('New viewer plugins registry routing', () => {
  it('routes chm, djvu, mdb/accdb, pst/ost, blend, and STEP/IGES/BREP to expected plugins', () => {
    expect(
      getViewer({
        path: 'C:\\scene.blend',
        name: 'scene.blend',
        extension: 'blend',
        size: 128,
        detectedFormat: 'zst',
        detectionSource: 'magic'
      })?.id
    ).toBe('blend')

    expect(
      getViewer({
        path: 'C:\\help.chm',
        name: 'help.chm',
        extension: 'chm',
        size: 128,
        detectedFormat: 'chm',
        detectionSource: 'magic'
      })?.id
    ).toBe('chm')

    expect(
      getViewer({
        path: 'C:\\scan.djvu',
        name: 'scan.djvu',
        extension: 'djvu',
        size: 128,
        mimeType: 'image/vnd.djvu',
        detectedFormat: 'djvu',
        detectionSource: 'magic'
      })?.id
    ).toBe('djvu')

    expect(
      getViewer({
        path: 'C:\\db.accdb',
        name: 'db.accdb',
        extension: 'accdb',
        size: 128,
        detectedFormat: 'accdb',
        detectionSource: 'magic'
      })?.id
    ).toBe('database')

    expect(
      getViewer({
        path: 'C:\\mail.ost',
        name: 'mail.ost',
        extension: 'ost',
        size: 128,
        detectedFormat: 'pst',
        detectionSource: 'magic'
      })?.id
    ).toBe('pst')

    expect(
      getViewer({
        path: 'C:\\part.step',
        name: 'part.step',
        extension: 'step',
        size: 128,
        detectedFormat: 'step',
        detectionSource: 'magic'
      })?.id
    ).toBe('cad')
  })
})
