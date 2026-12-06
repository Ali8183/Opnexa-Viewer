import { useEffect, useMemo, useState } from 'react'
import type {
  FileInfo,
  PstDocument,
  PstFolderNode,
  PstMessageDetail,
  PstMessageSummary
} from '../../../shared/types'
import { buildSandboxedHtmlPreview } from './richTextUtils'

function FolderTree({
  nodes,
  selectedFolderId,
  onSelect
}: {
  nodes: PstFolderNode[]
  selectedFolderId: string | null
  onSelect: (id: string) => void
}): React.JSX.Element {
  return (
    <ul className="ebook-toc-list">
      {nodes.map((node) => (
        <li key={node.id}>
          <button
            type="button"
            className={node.id === selectedFolderId ? 'active' : undefined}
            onClick={() => onSelect(node.id)}
          >
            {node.name} ({node.emailCount})
          </button>
          {node.children.length > 0 && (
            <FolderTree
              nodes={node.children}
              selectedFolderId={selectedFolderId}
              onSelect={onSelect}
            />
          )}
        </li>
      ))}
    </ul>
  )
}

export function PstViewerView({
  file,
  document
}: {
  file: FileInfo
  document: PstDocument
}): React.JSX.Element {
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(document.initialFolderId)
  const [messages, setMessages] = useState<PstMessageSummary[]>(document.initialMessages)
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(
    document.initialMessages[0]?.id ?? null
  )
  const [loadedDetail, setLoadedDetail] = useState<{
    id: string
    detail: PstMessageDetail | null
    error: string | null
  } | null>(null)
  const [loadingFolder, setLoadingFolder] = useState(false)
  const [folderError, setFolderError] = useState<string | null>(null)
  const [showPlainText, setShowPlainText] = useState(false)

  const handleSelectFolder = (folderId: string): void => {
    setSelectedFolderId(folderId)
    setLoadingFolder(true)
    setFolderError(null)
    window.api
      .readPstFolder(file.path, folderId)
      .then((nextMessages) => {
        setMessages(nextMessages)
        setSelectedMessageId(nextMessages[0]?.id ?? null)
        setLoadingFolder(false)
      })
      .catch((cause: unknown) => {
        setFolderError(cause instanceof Error ? cause.message : 'Klasör iletileri okunamadı.')
        setLoadingFolder(false)
      })
  }

  useEffect(() => {
    if (!selectedMessageId) return
    let active = true
    window.api
      .readPstMessage(file.path, selectedMessageId)
      .then((loaded) => {
        if (!active) return
        setLoadedDetail({ id: selectedMessageId, detail: loaded, error: null })
      })
      .catch((cause: unknown) => {
        if (!active) return
        setLoadedDetail({
          id: selectedMessageId,
          detail: null,
          error: cause instanceof Error ? cause.message : 'İleti okunamadı.'
        })
      })
    return () => {
      active = false
    }
  }, [file.path, selectedMessageId])

  const loadingMessage = Boolean(selectedMessageId) && loadedDetail?.id !== selectedMessageId
  const detail = loadedDetail?.id === selectedMessageId ? loadedDetail.detail : null
  const error = folderError ?? (loadedDetail?.id === selectedMessageId ? loadedDetail.error : null)

  const srcDoc = useMemo(
    () => (detail?.bodyHtml ? buildSandboxedHtmlPreview(detail.bodyHtml) : ''),
    [detail]
  )

  return (
    <section
      className="file-viewer pst-viewer"
      aria-label={`${file.name} ${document.format} posta arşivi görüntüleyici`}
    >
      <div className="analysis-toolbar">
        <strong>
          {document.format} ({document.fileTypeLabel})
        </strong>
        <span>Kök: {document.rootName}</span>
        <span>Klasör iletileri: {messages.length}</span>
        {detail?.bodyHtml && (
          <button type="button" onClick={() => setShowPlainText((prev) => !prev)}>
            {showPlainText ? 'HTML görünümü' : 'Düz metin'}
          </button>
        )}
      </div>

      {document.warnings.length > 0 && (
        <p className="truncated-warning" role="status">
          {document.warnings.join(' ')}
        </p>
      )}
      {error && (
        <p className="viewer-error" role="alert">
          {error}
        </p>
      )}

      <div className="ebook-layout">
        <aside className="ebook-toc" aria-label="Posta Klasörleri">
          <h3>Klasörler</h3>
          <FolderTree
            nodes={document.folders}
            selectedFolderId={selectedFolderId}
            onSelect={handleSelectFolder}
          />
        </aside>

        <div className="ebook-content">
          {loadingFolder ? (
            <p>Klasör okunuyor…</p>
          ) : messages.length === 0 ? (
            <p>Bu klasörde ileti bulunmuyor.</p>
          ) : (
            <div className="analysis-table-wrap">
              <table className="analysis-table">
                <thead>
                  <tr>
                    <th>Konu</th>
                    <th>Gönderen</th>
                    <th>Tarih</th>
                    <th>Ek</th>
                  </tr>
                </thead>
                <tbody>
                  {messages.map((message) => (
                    <tr
                      key={message.id}
                      className={message.id === selectedMessageId ? 'active-row' : undefined}
                      onClick={() => setSelectedMessageId(message.id)}
                      style={{ cursor: 'pointer' }}
                    >
                      <td>{message.subject}</td>
                      <td>{message.sender}</td>
                      <td>{message.sentAt ?? '—'}</td>
                      <td>{message.hasAttachments ? 'Evet' : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {loadingMessage && <p>İleti ayrıntıları okunuyor…</p>}
          {!loadingMessage && detail && (
            <div className="pst-message-detail">
              <dl className="analysis-meta-list">
                <div>
                  <dt>Konu</dt>
                  <dd>{detail.subject}</dd>
                </div>
                <div>
                  <dt>Gönderen</dt>
                  <dd>{detail.sender}</dd>
                </div>
                <div>
                  <dt>Alıcı</dt>
                  <dd>{detail.recipients}</dd>
                </div>
                {detail.cc && (
                  <div>
                    <dt>CC</dt>
                    <dd>{detail.cc}</dd>
                  </div>
                )}
                <div>
                  <dt>Tarih</dt>
                  <dd>{detail.sentAt ?? '—'}</dd>
                </div>
              </dl>

              {detail.attachments.length > 0 && (
                <div className="pst-attachments">
                  <h4>Ekler ({detail.attachments.length})</h4>
                  <ul>
                    {detail.attachments.map((att, idx) => (
                      <li key={`${att.name}-${idx}`}>
                        {att.name} ({att.mimeType}, {att.sizeBytes} B)
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {detail.bodyHtml && !showPlainText ? (
                <iframe
                  className="office-document-frame"
                  data-testid="pst-sandbox-frame"
                  title={`${detail.subject} HTML ileti önizleme`}
                  sandbox=""
                  srcDoc={srcDoc}
                />
              ) : (
                <pre className="rich-source-view" data-testid="pst-plain-text">
                  {detail.bodyText || '(İleti metni yok)'}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
