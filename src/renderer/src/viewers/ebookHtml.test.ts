// @vitest-environment jsdom

import { describe, expect, it } from 'vitest'
import { createSandboxedChapterHtml, sanitizeEbookHtml } from './ebookHtml'

describe('sandboxed ebook HTML', () => {
  it('keeps safe text and formatting while removing active and remote content', () => {
    const safeHtml = sanitizeEbookHtml(
      '<h1>Chapter</h1><p>Text <strong>bold</strong></p><script>window.pwned=1</script><img src="https://example.com/image.jpg"><a href="https://example.com">link</a>'
    )
    expect(safeHtml).toContain('<h1>Chapter</h1>')
    expect(safeHtml).toContain('<strong>bold</strong>')
    expect(safeHtml).not.toContain('<script')
    expect(safeHtml).not.toContain('https://')
    expect(safeHtml).toContain('link')

    const sandboxed = createSandboxedChapterHtml('<p>offline content</p>')
    expect(sandboxed).toContain("default-src 'none'")
    expect(sandboxed).toContain('<p>offline content</p>')
  })
})
