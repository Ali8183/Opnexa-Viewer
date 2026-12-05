import { describe, expect, it } from 'vitest'
import { DatabaseViewer } from './databaseViewerPlugin'
import type { FileInfo } from '../../../shared/types'

describe('DatabaseViewer selection', () => {
  it.each(['db', 'sqlite', 'sqlite3', 'parquet'])('selects .%s files by extension', (extension) => {
    expect(DatabaseViewer.canHandle(makeFile(extension))).toBe(60)
  })

  it('prefers SQLite magic bytes and ignores unrelated formats', () => {
    expect(
      DatabaseViewer.canHandle({
        ...makeFile('bin'),
        detectedFormat: 'sqlite',
        detectionSource: 'magic'
      })
    ).toBe(100)
    expect(DatabaseViewer.canHandle(makeFile('txt'))).toBe(0)
  })
})

function makeFile(extension: string): FileInfo {
  return {
    path: '/test/database',
    name: 'database',
    extension,
    size: 10,
    detectedFormat: 'unknown',
    detectionSource: 'extension'
  }
}
