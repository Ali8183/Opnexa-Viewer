// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FileInfo } from '../../../shared/types'
import { TextViewer } from './textViewerPlugin'

const monacoMock = vi.hoisted(() => ({
  create: vi.fn(),
  dispose: vi.fn()
}))

vi.mock('./monacoSetup', () => ({
  monaco: {
    editor: {
      create: monacoMock.create
    }
  }
}))

const textFile: FileInfo = {
  path: '/test/source.ts',
  name: 'source.ts',
  extension: 'ts',
  size: 20,
  mimeType: 'text/plain',
  detectedFormat: 'text',
  detectionSource: 'content'
}

describe('TextViewer', () => {
  beforeEach(() => {
    monacoMock.create.mockReset()
    monacoMock.dispose.mockReset()
    monacoMock.create.mockReturnValue({ dispose: monacoMock.dispose })
  })

  afterEach(() => cleanup())

  it('renders the editor in read-only TypeScript mode', async () => {
    render(<>{TextViewer.render(textFile, 'const value = 1')}</>)

    expect(await screen.findByTestId('monaco-editor')).toBeTruthy()
    expect(monacoMock.create).toHaveBeenCalledWith(
      expect.any(HTMLDivElement),
      expect.objectContaining({
        language: 'typescript',
        readOnly: true,
        lineNumbers: 'on',
        theme: 'vs-dark'
      })
    )
  })

  it('shows a truncation notice for files larger than 5 MB', async () => {
    render(<>{TextViewer.render({ ...textFile, size: 6 * 1024 * 1024 }, 'truncated text')}</>)
    expect(await screen.findByText('Dosya kısaltıldı. İlk 5 MB gösteriliyor.')).toBeTruthy()
  })
})
