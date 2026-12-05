const allowedElements = new Set([
  'article',
  'blockquote',
  'br',
  'caption',
  'code',
  'dd',
  'div',
  'dl',
  'dt',
  'em',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'i',
  'li',
  'ol',
  'p',
  'pre',
  'section',
  'small',
  'span',
  'strong',
  'sub',
  'sup',
  'table',
  'tbody',
  'td',
  'th',
  'thead',
  'tr',
  'u',
  'ul'
])
const voidElements = new Set(['br', 'hr'])

function escapeText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function serializeSafeNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return escapeText(node.textContent ?? '')
  if (!(node instanceof Element)) return ''

  const tagName = node.tagName.toLowerCase()
  const children = Array.from(node.childNodes, serializeSafeNode).join('')
  if (!allowedElements.has(tagName)) return children
  if (voidElements.has(tagName)) return `<${tagName}>`
  return `<${tagName}>${children}</${tagName}>`
}

export function sanitizeEbookHtml(html: string): string {
  const document = new DOMParser().parseFromString(html, 'text/html')
  return Array.from(document.body.childNodes, serializeSafeNode).join('')
}

export function createSandboxedChapterHtml(html: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'"><style>body{font-family:serif;line-height:1.6;margin:2rem;color:#222}img,iframe,object,embed{display:none}</style></head><body>${sanitizeEbookHtml(html)}</body></html>`
}
