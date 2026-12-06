import { useMemo } from 'react'
import { parseStructuredTree, type XmlTreeNode } from './richTextUtils'

function TreeNodeView({
  node,
  defaultOpen
}: {
  node: XmlTreeNode
  defaultOpen: boolean
}): React.JSX.Element {
  if (node.children.length === 0) {
    return (
      <li className="tree-leaf">
        <span className="tree-key">{node.label}</span>
        {node.value !== undefined && <span className="tree-val">: {node.value}</span>}
      </li>
    )
  }
  return (
    <li className="tree-branch">
      <details open={defaultOpen}>
        <summary>{node.label}</summary>
        <ul>
          {node.children.map((child, idx) => (
            <TreeNodeView key={`${child.label}-${idx}`} node={child} defaultOpen={false} />
          ))}
        </ul>
      </details>
    </li>
  )
}

export function StructuredTreeView({
  text,
  format
}: {
  text: string
  format: 'json' | 'xml'
}): React.JSX.Element {
  const result = useMemo(() => parseStructuredTree(text, format), [format, text])

  if (result.error || !result.node) {
    return (
      <p className="error-message" role="alert">
        {result.error ?? 'Ağaç oluşturulamadı.'}
      </p>
    )
  }
  return (
    <div className="structured-tree" data-testid="structured-tree">
      <ul>
        <TreeNodeView node={result.node} defaultOpen />
      </ul>
    </div>
  )
}
