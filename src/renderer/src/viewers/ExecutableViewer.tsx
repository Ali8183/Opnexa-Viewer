import { useState } from 'react'
import type { ExecutableDocument, FileInfo } from '../../../shared/types'

type ExecutableTab = 'overview' | 'sections' | 'imports' | 'exports' | 'resources'

export function ExecutableViewerView({
  file,
  document
}: {
  file: FileInfo
  document: ExecutableDocument
}): React.JSX.Element {
  const [tab, setTab] = useState<ExecutableTab>('overview')
  const [filter, setFilter] = useState('')
  const normalizedFilter = filter.trim().toLocaleLowerCase()

  const filteredImports = document.imports.filter(
    (item) =>
      !normalizedFilter ||
      item.library.toLocaleLowerCase().includes(normalizedFilter) ||
      item.symbol.toLocaleLowerCase().includes(normalizedFilter)
  )
  const filteredExports = document.exports.filter(
    (item) => !normalizedFilter || item.name.toLocaleLowerCase().includes(normalizedFilter)
  )

  return (
    <section
      className="file-viewer executable-viewer"
      aria-label={`${file.name} çalıştırılabilir dosya görünümü`}
    >
      <div className="viewer-tabs" role="tablist" aria-label="Çalıştırılabilir dosya sekmeleri">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'overview'}
          className={tab === 'overview' ? 'tab-active' : undefined}
          onClick={() => setTab('overview')}
        >
          Özet
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'sections'}
          className={tab === 'sections' ? 'tab-active' : undefined}
          onClick={() => setTab('sections')}
        >
          Bölümler ({document.sections.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'imports'}
          className={tab === 'imports' ? 'tab-active' : undefined}
          onClick={() => setTab('imports')}
        >
          İçe Aktarımlar ({document.imports.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'exports'}
          className={tab === 'exports' ? 'tab-active' : undefined}
          onClick={() => setTab('exports')}
        >
          Dışa Aktarımlar ({document.exports.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'resources'}
          className={tab === 'resources' ? 'tab-active' : undefined}
          onClick={() => setTab('resources')}
        >
          Kaynaklar ({document.resources.length})
        </button>
      </div>

      {document.warnings.length > 0 && (
        <ul className="truncated-warning" role="status">
          {document.warnings.map((warning, index) => (
            <li key={index}>{warning}</li>
          ))}
        </ul>
      )}

      {tab === 'overview' && (
        <div className="executable-overview">
          <dl className="analysis-meta-list">
            <div>
              <dt>Biçim</dt>
              <dd>{document.format}</dd>
            </div>
            <div>
              <dt>Mimari</dt>
              <dd>{document.architecture}</dd>
            </div>
            <div>
              <dt>Alt Sistem / Tür</dt>
              <dd>{document.subsystem}</dd>
            </div>
            <div>
              <dt>Derleme Zamanı</dt>
              <dd>
                {document.compileTime ? new Date(document.compileTime).toLocaleString() : '—'}
              </dd>
            </div>
            <div>
              <dt>Giriş Noktası</dt>
              <dd>{document.entryPoint ?? '—'}</dd>
            </div>
            <div>
              <dt>.NET Assembly</dt>
              <dd>{document.isDotNet ? 'Evet (CLR başlığı mevcut)' : 'Hayır'}</dd>
            </div>
            <div>
              <dt>Dijital İmza</dt>
              <dd>
                {document.hasDigitalSignature
                  ? (document.signatureDetails ?? 'Mevcut (doğrulama yapılmaz)')
                  : 'Yok'}
              </dd>
            </div>
            <div>
              <dt>Paketleyici İpuçları</dt>
              <dd>
                {document.packerHints.length > 0
                  ? document.packerHints.join('; ')
                  : 'Tespit edilmedi'}
              </dd>
            </div>
          </dl>
        </div>
      )}

      {tab === 'sections' && (
        <div className="analysis-table-wrap">
          {document.sections.length === 0 ? (
            <p>Bölüm bilgisi bulunamadı.</p>
          ) : (
            <table className="analysis-table">
              <thead>
                <tr>
                  <th>Ad</th>
                  <th>Sanal Adres</th>
                  <th>Sanal Boyut</th>
                  <th>Ham Boyut</th>
                  <th>Entropi</th>
                  <th>Bayraklar</th>
                </tr>
              </thead>
              <tbody>
                {document.sections.map((section, index) => (
                  <tr key={`${section.name}-${index}`}>
                    <td>{section.name}</td>
                    <td>{section.virtualAddress}</td>
                    <td>{section.virtualSize.toLocaleString()} B</td>
                    <td>{section.rawSize.toLocaleString()} B</td>
                    <td className={section.entropy > 7.5 ? 'high-entropy-cell' : undefined}>
                      {section.entropy.toFixed(2)}
                    </td>
                    <td>{section.flags.join(', ') || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {(tab === 'imports' || tab === 'exports') && (
        <div className="analysis-toolbar">
          <label>
            Süz
            <input
              type="search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Sembol veya kütüphane ara"
            />
          </label>
        </div>
      )}

      {tab === 'imports' && (
        <div className="analysis-table-wrap">
          {document.importsTruncated && (
            <p className="truncated-warning" role="status">
              İçe aktarım listesi ilk 1.000 girişle sınırlandırıldı.
            </p>
          )}
          {filteredImports.length === 0 ? (
            <p>Eşleşen içe aktarım girişi yok.</p>
          ) : (
            <table className="analysis-table">
              <thead>
                <tr>
                  <th>Kütüphane / Modül</th>
                  <th>Sembol</th>
                </tr>
              </thead>
              <tbody>
                {filteredImports.map((item, index) => (
                  <tr key={`${item.library}-${item.symbol}-${index}`}>
                    <td>{item.library}</td>
                    <td>{item.symbol}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'exports' && (
        <div className="analysis-table-wrap">
          {document.exportsTruncated && (
            <p className="truncated-warning" role="status">
              Dışa aktarım listesi ilk 1.000 girişle sınırlandırıldı.
            </p>
          )}
          {filteredExports.length === 0 ? (
            <p>Eşleşen dışa aktarım girişi yok.</p>
          ) : (
            <table className="analysis-table">
              <thead>
                <tr>
                  <th>Ad</th>
                  <th>Ordinal</th>
                  <th>Adres</th>
                </tr>
              </thead>
              <tbody>
                {filteredExports.map((item, index) => (
                  <tr key={`${item.name}-${index}`}>
                    <td>{item.name}</td>
                    <td>{item.ordinal ?? '—'}</td>
                    <td>{item.address ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'resources' && (
        <div className="analysis-table-wrap">
          {document.resourcesTruncated && (
            <p className="truncated-warning" role="status">
              Kaynak listesi ilk 500 girişle sınırlandırıldı.
            </p>
          )}
          {document.resources.length === 0 ? (
            <p>Kaynak girdisi bulunamadı.</p>
          ) : (
            <table className="analysis-table">
              <thead>
                <tr>
                  <th>Tür</th>
                  <th>Ad / Kimlik</th>
                  <th>Dil</th>
                  <th>Boyut</th>
                </tr>
              </thead>
              <tbody>
                {document.resources.map((res, index) => (
                  <tr key={`${res.type}-${res.name}-${index}`}>
                    <td>{res.type}</td>
                    <td>{res.name}</td>
                    <td>{res.language}</td>
                    <td>{res.size.toLocaleString()} B</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  )
}
