import type { FileInfo, Viewer } from '../../../shared/types'
import { HexViewer } from './HexViewer'
import { ImageViewer } from './imageViewerPlugin'
import { TextViewer } from './textViewerPlugin'
import { PdfViewer } from './pdfViewerPlugin'
import { MediaViewer } from './mediaViewerPlugin'
import { ArchiveViewer } from './archiveViewerPlugin'
import { FontViewer } from './fontViewerPlugin'
import { EbookViewer } from './ebookViewerPlugin'
import { OfficeViewer } from './officeViewerPlugin'
import { ModelViewer } from './modelViewerPlugin'
import { DatabaseViewer } from './databaseViewerPlugin'
import { GISViewer } from './gisViewerPlugin'
import { ExecutableViewer } from './executableViewerPlugin'
import { DiskImageViewer } from './diskImageViewerPlugin'
import { CadViewer } from './cadViewerPlugin'
import { ScientificViewer } from './scientificViewerPlugin'
import { TorrentViewer } from './torrentViewerPlugin'
import { CalendarContactViewer } from './calendarContactViewerPlugin'
import { EmailViewer } from './emailViewerPlugin'
import { PlistViewer } from './plistViewerPlugin'
import { ShortcutConfigViewer } from './shortcutConfigViewerPlugin'
import { CertificateViewer } from './certificateViewerPlugin'
import { HarViewer } from './harViewerPlugin'
import { JsonlViewer } from './jsonlViewerPlugin'
import { SubtitleViewer } from './subtitleViewerPlugin'
import { PlaylistViewer } from './playlistViewerPlugin'
import { PostScriptViewer } from './postScriptViewerPlugin'
import { SvgViewer } from './svgViewerPlugin'
import { MarkdownViewer } from './markdownViewerPlugin'
import { HtmlPreviewViewer } from './htmlPreviewViewerPlugin'
import { NotebookViewer } from './notebookViewerPlugin'
import { LogViewer } from './logViewerPlugin'
import { DiffViewer } from './diffViewerPlugin'
import { NetpbmViewer } from './netpbmViewerPlugin'
import { MboxViewer } from './mboxViewerPlugin'
import { ChmViewer } from './chmViewerPlugin'
import { DjvuViewer } from './djvuViewerPlugin'
import { PstViewer } from './pstViewerPlugin'
import { BlendViewer } from './blendViewerPlugin'

export interface ViewerRegistry {
  registerViewer(viewer: Viewer): void
  getViewer(file: FileInfo): Viewer | null
}

export function createViewerRegistry(): ViewerRegistry {
  const viewers: Viewer[] = []

  return {
    registerViewer(viewer) {
      if (viewers.some((registered) => registered.id === viewer.id)) {
        throw new Error(`Viewer ID '${viewer.id}' is already registered.`)
      }
      viewers.push(viewer)
    },
    getViewer(file) {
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
  }
}

const defaultRegistry = createViewerRegistry()
export const registerViewer = defaultRegistry.registerViewer
export const getViewer = defaultRegistry.getViewer

registerViewer(ImageViewer)
registerViewer(NetpbmViewer)
registerViewer(PostScriptViewer)
registerViewer(SvgViewer)
registerViewer(GISViewer)
registerViewer(DatabaseViewer)
registerViewer(MarkdownViewer)
registerViewer(HtmlPreviewViewer)
registerViewer(NotebookViewer)
registerViewer(LogViewer)
registerViewer(DiffViewer)
registerViewer(TextViewer)
registerViewer(PdfViewer)
registerViewer(MediaViewer)
registerViewer(FontViewer)
registerViewer(EbookViewer)
registerViewer(OfficeViewer)
registerViewer(ModelViewer)
registerViewer(CadViewer)
registerViewer(ScientificViewer)
registerViewer(ExecutableViewer)
registerViewer(DiskImageViewer)
registerViewer(TorrentViewer)
registerViewer(CalendarContactViewer)
registerViewer(EmailViewer)
registerViewer(MboxViewer)
registerViewer(PstViewer)
registerViewer(ChmViewer)
registerViewer(DjvuViewer)
registerViewer(BlendViewer)
registerViewer(PlistViewer)
registerViewer(ShortcutConfigViewer)
registerViewer(CertificateViewer)
registerViewer(HarViewer)
registerViewer(JsonlViewer)
registerViewer(SubtitleViewer)
registerViewer(PlaylistViewer)
registerViewer(ArchiveViewer)
registerViewer(HexViewer)
