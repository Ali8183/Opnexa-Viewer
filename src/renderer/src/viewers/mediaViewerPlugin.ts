import { createElement } from 'react'
import type { Viewer } from '../../../shared/types'
import { MediaViewerView } from './MediaViewer'

const mediaExtensions = new Set(['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac', 'mp4', 'webm', 'mkv'])

export const MediaViewer: Viewer = {
  id: 'media',
  displayName: 'MediaViewer',
  canHandle(file) {
    if (file.mimeType?.startsWith('audio/') || file.mimeType?.startsWith('video/')) {
      return file.detectionSource === 'magic' ? 100 : 60
    }
    if (file.detectionSource === 'magic') return 0
    return mediaExtensions.has(file.extension.toLowerCase()) ? 60 : 0
  },
  maxBytes: () => 0,
  render(file) {
    return createElement(MediaViewerView, { file })
  }
}
