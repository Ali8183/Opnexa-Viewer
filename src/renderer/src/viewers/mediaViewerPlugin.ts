import { createElement } from 'react'
import type { Viewer } from '../../../shared/types'
import { MediaViewerView } from './MediaViewer'

const mediaExtensions = new Set([
  '3gp',
  'aac',
  'ac3',
  'aiff',
  'amr',
  'avi',
  'flac',
  'flv',
  'm4a',
  'mkv',
  'mov',
  'mp2',
  'mp3',
  'mp4',
  'mpg',
  'mpeg',
  'mts',
  'm2ts',
  'ogg',
  'opus',
  'ts',
  'wav',
  'webm',
  'wma',
  'wmv'
])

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
