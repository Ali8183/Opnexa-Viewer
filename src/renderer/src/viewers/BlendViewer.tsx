import type { BlendDocument, FileInfo } from '../../../shared/types'

const COMPRESSION_LABELS: Record<BlendDocument['compression'], string> = {
  none: 'Sıkıştırılmamış',
  gzip: 'Gzip',
  zstd: 'Zstandard'
}

export function BlendViewerView({
  file,
  document
}: {
  file: FileInfo
  document: BlendDocument
}): React.JSX.Element {
  const blockCountEntries = Object.entries(document.blockCounts).sort((a, b) => b[1] - a[1])

  return (
    <section
      className="file-viewer blend-viewer"
      aria-label={`${file.name} Blender dosya görünümü`}
    >
      <p className="truncated-warning" role="status">
        Tam 3B sahne görüntüleme desteklenmez; yalnızca başlık, gömülü küçük resim ve DNA/ID blok
        yapısı gösterilir.
      </p>

      {document.warnings.length > 0 && (
        <p className="truncated-warning" role="status">
          {document.warnings.join(' ')}
        </p>
      )}

      <dl className="analysis-meta-list">
        <div>
          <dt>Biçim</dt>
          <dd>Blender (.blend)</dd>
        </div>
        <div>
          <dt>Blender Sürümü</dt>
          <dd>{document.version}</dd>
        </div>
        <div>
          <dt>İşaretçi Boyutu</dt>
          <dd>{document.pointerSizeBits}-bit</dd>
        </div>
        <div>
          <dt>Bayt Sırası</dt>
          <dd>{document.endianness === 'little' ? 'Little-endian' : 'Big-endian'}</dd>
        </div>
        <div>
          <dt>Sıkıştırma</dt>
          <dd>{COMPRESSION_LABELS[document.compression]}</dd>
        </div>
        <div>
          <dt>SDNA Yapı Sayısı</dt>
          <dd>{document.sdnaStructCount}</dd>
        </div>
        <div>
          <dt>Toplam Dosya Bloğu</dt>
          <dd>{document.totalBlocks}</dd>
        </div>
      </dl>

      {document.thumbnailDataUrl && (
        <div className="cad-thumbnail">
          <h3>Gömülü Küçük Resim (TEST)</h3>
          <img src={document.thumbnailDataUrl} alt={`${file.name} Blender önizleme`} />
        </div>
      )}

      {document.idBlocks.length > 0 && (
        <div className="analysis-table-wrap">
          <h3>ID Veri Blokları ({document.idBlocks.length})</h3>
          <table className="analysis-table">
            <thead>
              <tr>
                <th>Kod</th>
                <th>Ad</th>
                <th>Bellek Adresi</th>
                <th>Öğe</th>
                <th>Boyut</th>
              </tr>
            </thead>
            <tbody>
              {document.idBlocks.map((block, index) => (
                <tr key={`${block.code}-${block.address}-${index}`}>
                  <td>{block.code}</td>
                  <td>{block.name}</td>
                  <td>{block.address}</td>
                  <td>{block.count}</td>
                  <td>{block.size} B</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {blockCountEntries.length > 0 && (
        <div className="analysis-table-wrap">
          <h3>Blok Türü Dağılımı</h3>
          <table className="analysis-table">
            <thead>
              <tr>
                <th>Blok Kodu</th>
                <th>Adet</th>
              </tr>
            </thead>
            <tbody>
              {blockCountEntries.map(([code, count]) => (
                <tr key={code}>
                  <td>{code}</td>
                  <td>{count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
