import { createElement } from 'react'
import type {
  FileInfo,
  GISDocument,
  Viewer,
  ViewerContent,
  ViewerRenderContext
} from '../../../shared/types'
import { GISViewerView } from './GISViewer'

const gisExtensions = new Set(['geojson', 'topojson', 'kml', 'kmz', 'gpx', 'shp'])

export const GISViewer: Viewer = {
  id: 'gis',
  displayName: 'GISViewer',
  canHandle(file) {
    if (file.shapefileArchive) return 95
    if (file.geoJsonFeatureCollection) return 80
    if (file.detectionSource === 'magic' && file.extension.toLowerCase() === 'shp') return 100
    return gisExtensions.has(file.extension.toLowerCase()) ? 60 : 0
  },
  maxBytes: () => 0,
  async loadContent(file): Promise<ViewerContent> {
    return window.api.openGIS(file.path)
  },
  render(_file: FileInfo, content: ViewerContent, context?: ViewerRenderContext) {
    if (!isGISDocument(content)) return null
    return createElement(GISViewerView, {
      document: content,
      onOpenAsText: context?.openAsText
    })
  }
}

function isGISDocument(content: ViewerContent): content is GISDocument {
  return (
    typeof content === 'object' && content !== null && 'kind' in content && content.kind === 'gis'
  )
}
