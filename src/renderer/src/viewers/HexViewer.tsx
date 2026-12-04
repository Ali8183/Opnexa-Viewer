import type { FileInfo, Viewer } from '../../../shared/types'

function formatRows(content: Uint8Array): string[] {
  const rows: string[] = []

  for (let offset = 0; offset < content.length; offset += 16) {
    const bytes = content.slice(offset, offset + 16)
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(' ')
    const ascii = Array.from(bytes, (byte) =>
      byte >= 32 && byte <= 126 ? String.fromCharCode(byte) : '.'
    ).join('')

    rows.push(`${offset.toString(16).padStart(8, '0')} | ${hex.padEnd(47, ' ')} | ${ascii}`)
  }

  return rows
}

function renderHexViewer(file: FileInfo, content: Uint8Array): React.JSX.Element {
  const rows = formatRows(content)

  return (
    <section className="file-viewer">
      <header className="file-header">
        <div>
          <h1>{file.name}</h1>
          <p>
            {file.size.toLocaleString()} bayt · İlk {content.length.toLocaleString()} bayt
            gösteriliyor
          </p>
        </div>
      </header>
      <pre className="hex-viewer" aria-label="Dosyanın onaltılık görünümü">
        <span className="hex-header">Offset | Hex | ASCII</span>
        {rows.length > 0 ? rows.join('\n') : 'Dosya boş.'}
      </pre>
    </section>
  )
}

export const HexViewer: Viewer = {
  id: 'hex',
  canHandle: () => 1,
  render: renderHexViewer
}
