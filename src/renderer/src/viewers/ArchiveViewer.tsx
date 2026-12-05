import type { ArchiveListing, FileInfo } from '../../../shared/types'

function addImplicitFolders(entries: ArchiveListing['entries']): ArchiveListing['entries'] {
  const treeEntries = new Map(entries.map((entry) => [entry.name, entry]))

  for (const entry of entries) {
    const segments = entry.name.split(/[\\/]/).filter(Boolean)
    for (let index = 1; index < segments.length; index += 1) {
      const directoryName = `${segments.slice(0, index).join('/')}/`
      if (!treeEntries.has(directoryName)) {
        treeEntries.set(directoryName, {
          name: directoryName,
          size: 0,
          modifiedAt: null,
          isDirectory: true
        })
      }
    }
  }

  return Array.from(treeEntries.values()).sort((left, right) => left.name.localeCompare(right.name))
}

export function ArchiveViewerView({
  file,
  listing
}: {
  file: FileInfo
  listing: ArchiveListing
}): React.JSX.Element {
  return (
    <section className="file-viewer archive-viewer" aria-label={`${file.name} arşiv içeriği`}>
      {listing.truncated && (
        <p role="status">10.000 girdi sınırına ulaşıldı; kalan girdiler listelenmedi.</p>
      )}
      <ul role="tree">
        {addImplicitFolders(listing.entries).map((entry, index) => {
          const depth = entry.name.split(/[\\/]/).filter(Boolean).length - 1
          const label = entry.name.split(/[\\/]/).filter(Boolean).pop() ?? entry.name
          return (
            <li
              key={`${entry.name}-${index}`}
              role="treeitem"
              aria-level={depth + 1}
              className={entry.isDirectory ? 'archive-directory' : 'archive-file'}
              style={{ paddingInlineStart: `${depth * 20}px` }}
            >
              <span>
                {entry.isDirectory ? '[Klasör]' : '[Dosya]'} {label}
              </span>
              <span>{entry.isDirectory ? 'Klasör' : `${entry.size.toLocaleString()} B`}</span>
              <time>{entry.modifiedAt ? new Date(entry.modifiedAt).toLocaleString() : '—'}</time>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
