import { describe, expect, it } from 'vitest'
import type { FileInfo } from '../../../shared/types'
import { PdfViewer } from './pdfViewerPlugin'

describe('PdfViewer scoring', () => {
  it('scores matching PDF magic bytes above extension-only matches', () => {
    const magic: FileInfo = {
      path: '/test/image.pdf',
      name: 'image.pdf',
      extension: 'pdf',
      size: 10,
      mimeType: 'application/pdf',
      detectedFormat: 'pdf',
      detectionSource: 'magic'
    }
    const extensionOnly = { ...magic, detectionSource: 'extension' as const }

    expect(PdfViewer.canHandle(magic)).toBeGreaterThanOrEqual(90)
    expect(PdfViewer.canHandle(extensionOnly)).toBe(60)
  })
})
