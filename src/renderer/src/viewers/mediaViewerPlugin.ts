import { createElement } from 'react'
import type { Viewer } from '../../../shared/types'
import { MediaViewerView } from './MediaViewer'

const mediaExtensions = new Set([
  '3g2',
  '3gp',
  'aac',
  'ac3',
  'aif',
  'aiff',
  'amr',
  'asf',
  'avi',
  'flac',
  'flv',
  'm4a',
  'm4v',
  'mkv',
  'mov',
  'mp2',
  'mp3',
  'mp4',
  'mpg',
  'mpeg',
  'mts',
  'm2ts',
  'oga',
  'ogg',
  'ogv',
  'opus',
  'ts',
  'vob',
  'wav',
  'webm',
  'wma',
  'wmv'
])

const playlistMimeTypes = new Set([
  'audio/x-mpegurl',
  'application/vnd.apple.mpegurl',
  'audio/x-scpls'
])

export const MediaViewer: Viewer = {
  id: 'media',
  displayName: 'MediaViewer',
  canHandle(file) {
    const ext = file.extension.toLowerCase()
    const mime = file.mimeType?.toLowerCase() ?? ''
    if (playlistMimeTypes.has(mime)) return 0
    if (ext === 'mts' && file.detectionSource === 'content' && file.detectedFormat === 'text') {
      return 0
    }
    if (mime.startsWith('audio/') || mime.startsWith('video/')) {
      return file.detectionSource === 'magic' ? 100 : 60
    }
    if (file.detectionSource === 'magic') return 0
    return mediaExtensions.has(ext) ? 60 : 0
  },
  maxBytes: () => 0,
  render(file, _content, context) {
    return createElement(MediaViewerView, { file, context })
  }
}
