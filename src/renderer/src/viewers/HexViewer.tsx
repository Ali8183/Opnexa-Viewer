import type { FileInfo, Viewer } from '../../../shared/types'

export function formatHexRows(content: Uint8Array, maxBytes = 64 * 1024): string[] {
  const rows: string[] = []
  const visibleContent = content.subarray(0, maxBytes)

  for (let offset = 0; offset < visibleContent.length; offset += 16) {
    const bytes = visibleContent.slice(offset, offset + 16)
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(' ')
    const ascii = Array.from(bytes, (byte) =>
      byte >= 32 && byte <= 126 ? String.fromCharCode(byte) : '.'
    ).join('')

    rows.push(`${offset.toString(16).padStart(8, '0')} | ${hex.padEnd(47, ' ')} | ${ascii}`)
  }

  return rows
}

function formatFileSize(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function renderHexViewer(file: FileInfo, content: Uint8Array): React.JSX.Element {
  const rows = formatHexRows(content)

  return (
    <section className="file-viewer">
      <header className="file-info-bar">
        <strong>{file.name}</strong>
        <span>{formatFileSize(file.size)}</span>
        <span>Format: {file.detectedFormat ?? 'unknown'}</span>
        <span>MIME: {file.mimeType ?? 'unknown'}</span>
      </header>
      <pre className="hex-viewer" aria-label="Dosyanın onaltılık görünümü">
        <span className="hex-header">Offset | Hex | ASCII</span>
        <span className="hex-data">{rows.length > 0 ? rows.join('\n') : 'Dosya boş.'}</span>
      </pre>
    </section>
  )
}

export const HexViewer: Viewer = {
  id: 'hex',
  canHandle: () => 1,
  render: renderHexViewer
}
