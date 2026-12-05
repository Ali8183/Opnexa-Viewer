import type { FileInfo, Viewer, ViewerContent } from '../../../shared/types'
import { formatHexRows } from '../../../shared/hex'

function renderHexViewer(_file: FileInfo, content: ViewerContent): React.JSX.Element {
  if (!(content instanceof Uint8Array)) {
    return <p role="alert">İçerik hex görünümü için uygun değil.</p>
  }
  const rows = formatHexRows(content)

  return (
    <section className="file-viewer">
      <pre className="hex-viewer" aria-label="Dosyanın onaltılık görünümü">
        <span className="hex-header">Offset | Hex | ASCII</span>
        <span className="hex-data">{rows.length > 0 ? rows.join('\n') : 'Dosya boş.'}</span>
      </pre>
    </section>
  )
}

export const HexViewer: Viewer = {
  id: 'hex',
  displayName: 'HexViewer',
  canHandle: () => 1,
  maxBytes: () => 64 * 1024,
  render: renderHexViewer
}
