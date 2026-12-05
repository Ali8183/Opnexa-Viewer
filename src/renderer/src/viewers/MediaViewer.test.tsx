// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { FileInfo } from '../../../shared/types'
import { MediaViewerView } from './MediaViewer'

const audioFile: FileInfo = {
  path: '/test/unsupported.mp3',
  name: 'unsupported.mp3',
  extension: 'mp3',
  size: 12,
  mimeType: 'audio/mpeg',
  detectedFormat: 'mp3',
  detectionSource: 'magic',
  mediaUrl: 'app-file://test-token/media'
}

describe('MediaViewerView', () => {
  afterEach(() => cleanup())

  it('renders audio controls and reports an unsupported codec', () => {
    render(<MediaViewerView file={audioFile} />)

    const audio = screen.getByTestId('audio-player')
    expect(audio.getAttribute('src')).toBe(audioFile.mediaUrl)

    fireEvent.error(audio)
    expect(screen.getByRole('alert').textContent).toBe(
      'Bu format doğrudan oynatılamıyor, dönüştürme gerekir.'
    )
  })
})
