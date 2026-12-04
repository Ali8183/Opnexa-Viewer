import type { FileInfo, Viewer } from '../../../shared/types'
import { HexViewer } from './HexViewer'

const viewers: Viewer[] = [HexViewer]

export function registerViewer(viewer: Viewer): void {
  viewers.push(viewer)
}

export function getViewer(file: FileInfo): Viewer | null {
  let selectedViewer: Viewer | null = null
  let highestScore = 0

  for (const viewer of viewers) {
    const score = viewer.canHandle(file)
    if (score > highestScore) {
      highestScore = score
      selectedViewer = viewer
    }
  }

  return selectedViewer
}
