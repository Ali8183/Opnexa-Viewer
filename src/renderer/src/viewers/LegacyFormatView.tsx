import DOMPurify from 'dompurify'
import type { FileInfo, LegacyDocument } from '../../../shared/types'

function buildSandboxedEmailHtml(rawHtml: string): string {
  const cleanHtml = DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: [
      'script',
      'style',
      'iframe',
      'object',
      'embed',
      'form',
      'input',
      'link',
      'meta',
      'base'
    ],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'style'],
    ALLOW_DATA_ATTR: false
  })
  const parsed = new DOMParser().parseFromString(cleanHtml, 'text/html')
  for (const image of parsed.querySelectorAll<HTMLImageElement>('img[src]')) {
    if (!/^data:image\/(?:png|jpeg|gif|webp);base64,/i.test(image.src)) {
      image.removeAttribute('src')
    }
  }
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><style>body{font-family:system-ui,sans-serif;padding:16px;color:#1b1f24;background:#fff;margin:0;word-break:break-word;}img{max-width:100%;}</style></head><body>${parsed.body.innerHTML}</body></html>`
}

export function LegacyFormatView({
  file,
  document
}: {
  file: FileInfo
  document: LegacyDocument
}): React.JSX.Element {
  if (document.subKind === 'email') {
    return (
      <section className="file-viewer legacy-viewer" aria-label={`${file.name} e-posta görünümü`}>
        <h2>{document.title}</h2>
        {document.warnings.length > 0 && (
          <ul className="truncated-warning" role="status">
            {document.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        )}
        <dl className="analysis-meta-list">
          {document.headers.map((item, idx) => (
            <div key={`${item.key}-${idx}`}>
              <dt>{item.key}</dt>
              <dd>{item.value}</dd>
            </div>
          ))}
        </dl>

        {document.attachments.length > 0 && (
          <div className="analysis-table-wrap">
            <h3>Ekler ({document.attachments.length})</h3>
            <table className="analysis-table">
              <thead>
                <tr>
                  <th>Dosya Adı</th>
                  <th>MIME</th>
                  <th>Boyut</th>
                </tr>
              </thead>
              <tbody>
                {document.attachments.map((att, idx) => (
                  <tr key={`${att.filename}-${idx}`}>
                    <td>{att.filename}</td>
                    <td>{att.mimeType}</td>
                    <td>{att.size.toLocaleString()} B</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {document.htmlBody && (
          <div className="email-html-wrap">
            <h3>HTML Gövde (Korumalı Kutu)</h3>
            <iframe
              className="ebook-chapter-frame"
              title={`${file.name} e-posta içeriği`}
              sandbox=""
              srcDoc={buildSandboxedEmailHtml(document.htmlBody)}
            />
          </div>
        )}

        {document.textBody && (
          <div className="email-text-wrap">
            <h3>Düz Metin Gövde</h3>
            <pre className="hex-viewer">{document.textBody}</pre>
          </div>
        )}
      </section>
    )
  }

  return (
    <section
      className="file-viewer legacy-viewer"
      aria-label={`${file.name} ${document.subKind} görünümü`}
    >
      <h2>{document.title}</h2>
      {document.warnings.length > 0 && (
        <ul className="truncated-warning" role="status">
          {document.warnings.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ul>
      )}
      {document.summary.length > 0 && (
        <dl className="analysis-meta-list">
          {document.summary.map((item, idx) => (
            <div key={`${item.key}-${idx}`}>
              <dt>{item.key}</dt>
              <dd>{item.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {document.table && (
        <div className="analysis-table-wrap">
          {document.table.truncated && (
            <p className="truncated-warning" role="status">
              Tablo ilk 2.000 satırla sınırlandırıldı.
            </p>
          )}
          <table className="analysis-table">
            <thead>
              <tr>
                {document.table.columns.map((col, idx) => (
                  <th key={`${col}-${idx}`}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {document.table.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="mono-cell">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {document.rawJson && <pre className="hex-viewer">{document.rawJson}</pre>}
    </section>
  )
}
