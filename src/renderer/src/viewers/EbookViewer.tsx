import { useEffect, useMemo, useState } from 'react'
import type { ComicBook, EbookDocument, FileInfo } from '../../../shared/types'
import { createSandboxedChapterHtml } from './ebookHtml'

function getImageMimeType(name: string): string {
  const extension = name.split('.').pop()?.toLowerCase()
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg'
  if (extension === 'gif') return 'image/gif'
  if (extension === 'webp') return 'image/webp'
  if (extension === 'avif') return 'image/avif'
  if (extension === 'bmp') return 'image/bmp'
  return 'image/png'
}

function ComicViewer({ file, book }: { file: FileInfo; book: ComicBook }): React.JSX.Element {
  const [pageIndex, setPageIndex] = useState(0)
  const [pageResult, setPageResult] = useState<{
    path: string
    pageIndex: number
    imageSource: string | null
    error: string | null
  } | null>(null)
  const currentPageResult =
    pageResult?.path === file.path && pageResult.pageIndex === pageIndex ? pageResult : null

  useEffect(() => {
    let active = true
    let objectUrl: string | null = null
    void window.api
      .readComicPage(file.path, pageIndex)
      .then(({ content, name }) => {
        if (!active) return
        objectUrl = URL.createObjectURL(
          new Blob([new Uint8Array(content)], { type: getImageMimeType(name) })
        )
        setPageResult({ path: file.path, pageIndex, imageSource: objectUrl, error: null })
      })
      .catch((cause: unknown) => {
        if (active) {
          setPageResult({
            path: file.path,
            pageIndex,
            imageSource: null,
            error: cause instanceof Error ? cause.message : 'Çizgi roman sayfası açılamadı.'
          })
        }
      })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [file.path, pageIndex])

  return (
    <section className="file-viewer ebook-viewer comic-viewer">
      {book.truncated && <p role="status">10.000 arşiv girdisi sınırına ulaşıldı.</p>}
      <div className="ebook-toolbar">
        <button
          type="button"
          aria-label="Önceki sayfa"
          disabled={pageIndex === 0}
          onClick={() => setPageIndex((index) => Math.max(0, index - 1))}
        >
          Önceki
        </button>
        <span>
          Sayfa {pageIndex + 1}/{book.pages.length}
        </span>
        <button
          type="button"
          aria-label="Sonraki sayfa"
          disabled={pageIndex >= book.pages.length - 1}
          onClick={() => setPageIndex((index) => Math.min(book.pages.length - 1, index + 1))}
        >
          Sonraki
        </button>
        <span>{book.pages[pageIndex]?.name}</span>
      </div>
      {currentPageResult?.error && <p role="alert">{currentPageResult.error}</p>}
      {currentPageResult?.imageSource && (
        <img
          className="comic-page"
          src={currentPageResult.imageSource}
          alt={book.pages[pageIndex]?.name}
        />
      )}
    </section>
  )
}

function TextBookViewer({
  file,
  book
}: {
  file: FileInfo
  book: EbookDocument
}): React.JSX.Element {
  const [chapterIndex, setChapterIndex] = useState(0)
  const chapter = book.chapters[chapterIndex]
  const chapterHtml = useMemo(
    () => createSandboxedChapterHtml(chapter?.html ?? ''),
    [chapter?.html]
  )

  return (
    <section className="file-viewer ebook-viewer" aria-label={`${file.name} e-kitap`}>
      <h2>{book.title}</h2>
      {book.truncated && <p role="status">Kitap büyük olduğu için ilk bölümleri gösteriliyor.</p>}
      {book.tableOfContents.length > 0 && (
        <label className="ebook-toc">
          İçindekiler
          <select
            aria-label="İçindekiler"
            value={chapterIndex}
            onChange={(event) => setChapterIndex(Number(event.target.value))}
          >
            {book.chapters.map((item, index) => (
              <option key={item.id} value={index}>
                {item.title || book.tableOfContents[index] || `Bölüm ${index + 1}`}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="ebook-toolbar">
        <button
          type="button"
          aria-label="Önceki bölüm"
          disabled={chapterIndex === 0}
          onClick={() => setChapterIndex((index) => Math.max(0, index - 1))}
        >
          Önceki bölüm
        </button>
        <span>
          Bölüm {book.chapters.length === 0 ? 0 : chapterIndex + 1}/{book.chapters.length}
        </span>
        <button
          type="button"
          aria-label="Sonraki bölüm"
          disabled={chapterIndex >= book.chapters.length - 1}
          onClick={() => setChapterIndex((index) => Math.min(book.chapters.length - 1, index + 1))}
        >
          Sonraki bölüm
        </button>
      </div>
      {chapter ? (
        <iframe
          className="ebook-chapter-frame"
          title={chapter.title}
          sandbox=""
          srcDoc={chapterHtml}
        />
      ) : (
        <p role="status">Bu e-kitapta gösterilebilir bölüm bulunamadı.</p>
      )}
    </section>
  )
}

export function EbookViewerView({
  file,
  content
}: {
  file: FileInfo
  content: EbookDocument | ComicBook
}): React.JSX.Element {
  return content.kind === 'comic' ? (
    <ComicViewer file={file} book={content} />
  ) : (
    <TextBookViewer file={file} book={content} />
  )
}
