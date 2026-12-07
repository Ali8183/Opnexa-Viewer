import DOMPurify from 'dompurify'

export interface NotebookOutput {
  output_type?: string
  text?: string | string[]
  data?: Record<string, string | string[]>
  ename?: string
  evalue?: string
}

export interface NotebookCell {
  cell_type?: string
  execution_count?: number | null
  source?: string | string[]
  outputs?: NotebookOutput[]
}

export type LogLevel = 'error' | 'warn' | 'info' | 'debug' | 'other'

export interface ParsedLogLine {
  lineNumber: number
  level: LogLevel
  text: string
}

export type DiffLineKind = 'add' | 'del' | 'hunk' | 'header' | 'context'

export interface ParsedDiffLine {
  lineNumber: number
  kind: DiffLineKind
  text: string
}

export interface XmlTreeNode {
  label: string
  children: XmlTreeNode[]
  value?: string
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function formatInlineMarkdown(line: string): string {
  let html = escapeHtml(line)
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>')
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>')
  html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<span>$1 ($2)</span>')
  return html
}

/** Markdown metnini HTML'e dönüştürüp DOMPurify ile script/uzak içeriklerden arındırır. */
export function renderSafeMarkdownHtml(markdown: string): string {
  const lines = markdown.split(/\r?\n/)
  const out: string[] = []
  let inCodeBlock = false
  let inList = false

  const closeList = (): void => {
    if (inList) {
      out.push('</ul>')
      inList = false
    }
  }

  for (const rawLine of lines) {
    if (rawLine.trimStart().startsWith('```')) {
      closeList()
      if (!inCodeBlock) {
        inCodeBlock = true
        out.push('<pre><code>')
      } else {
        inCodeBlock = false
        out.push('</code></pre>')
      }
      continue
    }
    if (inCodeBlock) {
      out.push(`${escapeHtml(rawLine)}\n`)
      continue
    }
    const trimmed = rawLine.trim()
    if (!trimmed) {
      closeList()
      continue
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(trimmed)
    if (heading) {
      closeList()
      const level = heading[1].length
      out.push(`<h${level}>${formatInlineMarkdown(heading[2])}</h${level}>`)
      continue
    }
    if (/^[-*_]{3,}$/.test(trimmed)) {
      closeList()
      out.push('<hr />')
      continue
    }
    if (trimmed.startsWith('> ')) {
      closeList()
      out.push(`<blockquote>${formatInlineMarkdown(trimmed.slice(2))}</blockquote>`)
      continue
    }
    if (/^[-*+]\s+/.test(trimmed)) {
      if (!inList) {
        inList = true
        out.push('<ul>')
      }
      out.push(`<li>${formatInlineMarkdown(trimmed.replace(/^[-*+]\s+/, ''))}</li>`)
      continue
    }
    closeList()
    out.push(`<p>${formatInlineMarkdown(trimmed)}</p>`)
  }
  closeList()
  if (inCodeBlock) out.push('</code></pre>')

  return DOMPurify.sanitize(out.join('\n'), {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'style', 'img'],
    FORBID_ATTR: ['href', 'src', 'srcset', 'style']
  })
}

/** HTML içeriğini DOMPurify + uzak içerik/script engelleyici CSP ile sandbox belgesine sarar. */
export function buildSandboxedHtmlPreview(rawHtml: string): string {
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
      'base',
      'video',
      'audio',
      'source',
      'track',
      'svg',
      'math'
    ],
    FORBID_ATTR: [
      'href',
      'srcset',
      'style',
      'action',
      'formaction',
      'poster',
      'background',
      'onerror',
      'onload',
      'onclick',
      'onmouseover'
    ],
    ALLOW_DATA_ATTR: false
  })
  const parsed = new DOMParser().parseFromString(cleanHtml, 'text/html')
  for (const image of parsed.querySelectorAll<HTMLImageElement>('img[src]')) {
    if (!/^data:image\/(?:png|jpeg|gif|webp);base64,/i.test(image.src)) {
      image.removeAttribute('src')
    }
  }
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'"><main>${parsed.body.innerHTML}</main>`
}

export function joinNotebookLines(value: string | string[] | undefined): string {
  if (!value) return ''
  return Array.isArray(value) ? value.join('') : String(value)
}

export function parseNotebookCells(text: string): { cells: NotebookCell[]; error: string | null } {
  try {
    const parsed = JSON.parse(text) as { cells?: unknown }
    if (!parsed || !Array.isArray(parsed.cells)) {
      return { cells: [], error: 'Geçerli Jupyter Notebook hücre dizisi bulunamadı.' }
    }
    return { cells: (parsed.cells as NotebookCell[]).slice(0, 500), error: null }
  } catch (cause) {
    return {
      cells: [],
      error: cause instanceof Error ? cause.message : 'Notebook JSON ayrıştırılamadı.'
    }
  }
}

export function detectLogLevel(line: string): LogLevel {
  if (/\b(?:FATAL|ERROR|ERR|CRITICAL|EXCEPTION)\b/i.test(line)) return 'error'
  if (/\b(?:WARN|WARNING)\b/i.test(line)) return 'warn'
  if (/\b(?:INFO|NOTICE)\b/i.test(line)) return 'info'
  if (/\b(?:DEBUG|TRACE)\b/i.test(line)) return 'debug'
  return 'other'
}

export function parseLogLines(text: string): ParsedLogLine[] {
  return text
    .split(/\r?\n/)
    .slice(0, 20_000)
    .map((line, idx) => ({
      lineNumber: idx + 1,
      level: detectLogLevel(line),
      text: line
    }))
}

export function classifyDiffLine(line: string): DiffLineKind {
  if (
    line.startsWith('diff ') ||
    line.startsWith('index ') ||
    line.startsWith('--- ') ||
    line.startsWith('+++ ')
  ) {
    return 'header'
  }
  if (line.startsWith('@@')) return 'hunk'
  if (line.startsWith('+')) return 'add'
  if (line.startsWith('-')) return 'del'
  return 'context'
}

function buildJsonTree(key: string, value: unknown, depth: number): XmlTreeNode {
  if (depth > 25) return { label: key, children: [], value: '(derinlik sınırı)' }
  if (Array.isArray(value)) {
    return {
      label: `${key} [${value.length}]`,
      children: value.slice(0, 500).map((item, idx) => buildJsonTree(`[${idx}]`, item, depth + 1))
    }
  }
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value as Record<string, unknown>)
    return {
      label: `${key} {${entries.length}}`,
      children: entries.slice(0, 500).map(([k, v]) => buildJsonTree(k, v, depth + 1))
    }
  }
  return { label: key, children: [], value: JSON.stringify(value) }
}

function buildXmlTree(element: Element, depth: number): XmlTreeNode {
  if (depth > 25) return { label: `<${element.tagName}>`, children: [], value: '(derinlik sınırı)' }
  const attrs = Array.from(element.attributes)
    .map((attr) => `${attr.name}="${attr.value}"`)
    .join(' ')
  const label = attrs ? `<${element.tagName} ${attrs}>` : `<${element.tagName}>`
  const children = Array.from(element.children)
    .slice(0, 500)
    .map((child) => buildXmlTree(child, depth + 1))
  const textValue = children.length === 0 ? element.textContent?.trim() || undefined : undefined
  return { label, children, value: textValue }
}

/** JSON ve XML metinlerini katlanabilir ağaç yapısına dönüştürüp inceler. */
export function parseStructuredTree(
  text: string,
  format: 'json' | 'xml'
): { node: XmlTreeNode | null; error: string | null } {
  try {
    if (format === 'json') {
      const parsed = JSON.parse(text) as unknown
      return { node: buildJsonTree('root', parsed, 0), error: null }
    }
    const doc = new DOMParser().parseFromString(text, 'application/xml')
    const parseError = doc.querySelector('parsererror')
    if (parseError || !doc.documentElement) {
      return { node: null, error: 'XML ayrıştırılamadı.' }
    }
    return { node: buildXmlTree(doc.documentElement, 0), error: null }
  } catch (cause) {
    return {
      node: null,
      error: cause instanceof Error ? cause.message : 'Yapılandırılmış içerik ayrıştırılamadı.'
    }
  }
}
