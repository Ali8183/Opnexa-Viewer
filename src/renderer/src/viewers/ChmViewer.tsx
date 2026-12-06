import { useEffect, useMemo, useState } from 'react'
import type { ChmDocument, ChmPageContent, ChmTocNode, FileInfo } from '../../../shared/types'
import { buildSandboxedHtmlPreview } from './richTextUtils'

function TocBranch({
  nodes,
  activePath,
  onSelect
}: {
  nodes: ChmTocNode[]
  activePath: string | null
  onSelect: (path: string) => void
}): React.JSX.Element {
  return (
    <ul className="ebook-toc-list">
      {nodes.map((node, index) => (
        <li key={`${node.title}-${index}`}>
          {node.path ? (
            <button
              type="button"
              className={node.path === activePath ? 'active' : undefined}
              onClick={() => {
                if (node.path) onSelect(node.path)
              }}
            >
              {node.title}
            </button>
          ) : (
            <span className="chm-toc-heading">{node.title}</span>
          )}
          {node.children.length > 0 && (
            <TocBranch nodes={node.children} activePath={activePath} onSelect={onSelect} />
          )}
        </li>
      ))}
    </ul>
  )
}

export function ChmViewerView({
  file,
  document
}: {
  file: FileInfo
  document: ChmDocument
}): React.JSX.Element {
  const [selectedPath, setSelectedPath] = useState<string | null>(
    document.defaultPage ?? document.pages[0] ?? null
  )
  const [loadedState, setLoadedState] = useState<{
    path: string
    content: ChmPageContent | null
    error: string | null
  } | null>(null)
  const [showPlainText, setShowPlainText] = useState(false)

  useEffect(() => {
    if (!selectedPath) return
    let active = true
    window.api
      .readChmPage(file.path, selectedPath)
      .then((content) => {
        if (!active) return
        setLoadedState({ path: selectedPath, content, error: null })
      })
      .catch((cause: unknown) => {
        if (!active) return
        setLoadedState({
          path: selectedPath,
          content: null,
          error: cause instanceof Error ? cause.message : 'CHM sayfası yüklenemedi.'
        })
      })
    return () => {
      active = false
    }
  }, [file.path, selectedPath])

  const loading = Boolean(selectedPath) && loadedState?.path !== selectedPath
  const error = loadedState?.path === selectedPath ? loadedState.error : null
  const pageContent = loadedState?.path === selectedPath ? loadedState.content : null

  const srcDoc = useMemo(
    () => (pageContent ? buildSandboxedHtmlPreview(pageContent.html) : ''),
    [pageContent]
  )

  return (
    <section
      className="file-viewer chm-viewer"
      aria-label={`${file.name} CHM yardım görüntüleyici`}
    >
      <div className="analysis-toolbar">
        <strong>{document.title}</strong>
        <span>{document.pages.length} HTML sayfası</span>
        {selectedPath && <span className="chm-current-path">{selectedPath}</span>}
        <button type="button" onClick={() => setShowPlainText((prev) => !prev)}>
          {showPlainText ? 'HTML görünümü' : 'Düz metin'}
        </button>
      </div>

      {document.warnings.length > 0 && (
        <p className="truncated-warning" role="status">
          {document.warnings.join(' ')}
        </p>
      )}

      <div className="ebook-layout">
        <aside className="ebook-toc" aria-label="CHM İçindekiler">
          <h3>İçindekiler</h3>
          <TocBranch nodes={document.toc} activePath={selectedPath} onSelect={setSelectedPath} />
          {document.pages.length > 0 && (
            <>
              <h3>Tüm Sayfalar</h3>
              <ul className="ebook-toc-list">
                {document.pages.map((pagePath) => (
                  <li key={pagePath}>
                    <button
                      type="button"
                      className={pagePath === selectedPath ? 'active' : undefined}
                      onClick={() => setSelectedPath(pagePath)}
                    >
                      {pagePath.slice(1)}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </aside>

        <div className="ebook-content">
          {loading && <p>CHM sayfası okunuyor…</p>}
          {error && (
            <p className="viewer-error" role="alert">
              {error}
            </p>
          )}
          {!loading &&
            !error &&
            pageContent &&
            (showPlainText ? (
              <pre className="rich-source-view" data-testid="chm-plain-text">
                {pageContent.plainText || '(Metin içeriği yok)'}
              </pre>
            ) : (
              <iframe
                className="office-document-frame"
                data-testid="chm-sandbox-frame"
                title={`${file.name} - ${pageContent.path}`}
                sandbox=""
                srcDoc={srcDoc}
              />
            ))}
        </div>
      </div>
    </section>
  )
}
