// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FileInfo } from '../../../shared/types'
import { ImageViewer } from './imageViewerPlugin'

const originalCreateDescriptor = Object.getOwnPropertyDescriptor(URL, 'createObjectURL')
const originalRevokeDescriptor = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL')

const imageFile: FileInfo = {
  path: '/test/image.png',
  name: 'image.png',
  extension: 'png',
  size: 4,
  mimeType: 'image/png',
  detectedFormat: 'png',
  detectionSource: 'magic'
}

describe('ImageViewer', () => {
  beforeEach(() => {
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:test-image')
    })
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn()
    })
  })

  afterEach(() => {
    cleanup()
    if (originalCreateDescriptor) {
      Object.defineProperty(URL, 'createObjectURL', originalCreateDescriptor)
    } else {
      Reflect.deleteProperty(URL, 'createObjectURL')
    }
    if (originalRevokeDescriptor) {
      Object.defineProperty(URL, 'revokeObjectURL', originalRevokeDescriptor)
    } else {
      Reflect.deleteProperty(URL, 'revokeObjectURL')
    }
  })

  it('renders an image, zoom controls, and fit button without errors', () => {
    render(<>{ImageViewer.render(imageFile, Uint8Array.from([1, 2, 3, 4]))}</>)

    expect(screen.getByRole('img', { name: 'image.png' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sığdır' })).toBeTruthy()
    expect(screen.getByText('100%')).toBeTruthy()
  })
})
