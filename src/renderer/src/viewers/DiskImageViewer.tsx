import type { DiskImageDocument, FileInfo } from '../../../shared/types'
import { ArchiveViewerView } from './ArchiveViewer'

export function DiskImageViewerView({
  file,
  document
}: {
  file: FileInfo
  document: DiskImageDocument
}): React.JSX.Element {
  if (document.mode === 'listing' && document.listing) {
    return (
      <div className="disk-image-listing">
        <p className="disk-image-badge">Biçim: {document.format} (7-Zip içerik listesi)</p>
        <ArchiveViewerView file={file} listing={document.listing} />
      </div>
    )
  }

  return (
    <section
      className="file-viewer disk-image-viewer"
      aria-label={`${file.name} disk imajı başlık incelemesi`}
    >
      {document.fallbackReason && (
        <p className="truncated-warning" role="status">
          {document.fallbackReason}
        </p>
      )}

      <dl className="analysis-meta-list">
        <div>
          <dt>Tespit Edilen İmaj</dt>
          <dd>{document.format}</dd>
        </div>
        <div>
          <dt>Dosya Sistemi / Konteyner İmzası</dt>
          <dd>
            {document.filesystemSignature
              ? `${document.filesystemSignature.type} (offset 0x${document.filesystemSignature.offset.toString(16)})`
              : 'İmza tespit edilmedi'}
          </dd>
        </div>
        {document.filesystemSignature?.label && (
          <div>
            <dt>Birim Etiketi</dt>
            <dd>{document.filesystemSignature.label}</dd>
          </div>
        )}
        {document.filesystemSignature?.details && (
          <div>
            <dt>Ayrıntı</dt>
            <dd>{document.filesystemSignature.details}</dd>
          </div>
        )}
      </dl>

      {document.partitionTable ? (
        <div className="analysis-table-wrap">
          <h3>
            Bölüm Tablosu: {document.partitionTable.type}
            {document.partitionTable.diskGuid
              ? ` (Disk GUID: ${document.partitionTable.diskGuid})`
              : ''}
          </h3>
          {document.partitionTable.entries.length === 0 ? (
            <p>Kayıtlı bölüm girdisi bulunamadı.</p>
          ) : (
            <table className="analysis-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Tür</th>
                  <th>Ad</th>
                  <th>Önyüklenebilir</th>
                  <th>Başlangıç LBA</th>
                  <th>Sektör</th>
                  <th>Boyut</th>
                </tr>
              </thead>
              <tbody>
                {document.partitionTable.entries.map((entry) => (
                  <tr key={entry.index}>
                    <td>{entry.index}</td>
                    <td>{entry.type}</td>
                    <td>{entry.name ?? '—'}</td>
                    <td>{entry.bootable ? 'Evet' : 'Hayır'}</td>
                    <td>{entry.startLba}</td>
                    <td>{entry.sectorCount.toLocaleString()}</td>
                    <td>{entry.sizeBytes.toLocaleString()} B</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        !document.filesystemSignature && (
          <p>Bilinen MBR/GPT bölüm tablosu veya dosya sistemi imzası bulunamadı.</p>
        )
      )}
    </section>
  )
}
