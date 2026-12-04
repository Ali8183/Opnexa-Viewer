import type { ReactNode } from 'react'

export interface FileInfo {
  path: string
  name: string
  extension: string
  size: number
  mimeType?: string
  detectedFormat?: string
  detectionSource?: 'magic' | 'extension' | 'content' | 'unknown'
}

export interface Viewer {
  id: string
  displayName: string
  canHandle(file: FileInfo): number
  maxBytes(file: FileInfo): number
  render(file: FileInfo, content: Uint8Array | string): ReactNode
}
