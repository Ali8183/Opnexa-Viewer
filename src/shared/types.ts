import type { ReactNode } from 'react'

export interface FileInfo {
  path: string
  name: string
  extension: string
  size: number
  mimeType?: string
  detectedFormat?: string
}

export interface Viewer {
  id: string
  canHandle(file: FileInfo): number
  render(file: FileInfo, content: Uint8Array): ReactNode
}
