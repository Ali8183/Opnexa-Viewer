// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'

vi.mock('./monacoSetup', () => ({
  monaco: {
    editor: {
      create: vi.fn(),
      setTheme: vi.fn()
    }
  }
}))

import {
  buildSandboxedHtmlPreview,
  classifyDiffLine,
  detectLogLevel,
  parseLogLines,
  parseNotebookCells,
  parseStructuredTree,
  renderSafeMarkdownHtml
} from './richTextUtils'
import { getViewer } from './registry'
import { PostScriptViewer } from './postScriptViewerPlugin'
import { MarkdownViewer } from './markdownViewerPlugin'
import { HtmlPreviewViewer } from './htmlPreviewViewerPlugin'
import { SvgViewer } from './svgViewerPlugin'
import { NotebookViewer } from './notebookViewerPlugin'
import { LogViewer } from './logViewerPlugin'
import { DiffViewer } from './diffViewerPlugin'

describe('Rich text, markup, notebook, log, diff, tree and PostScript plugins', () => {
  it('sanitizes Markdown HTML output and strips scripts/event handlers', () => {
    const html = renderSafeMarkdownHtml(
      '# Başlık\n\nMetin <script>window.pwn=1</script> <img src=x onerror="alert(1)">\n\n- Madde 1'
    )
    expect(html).toContain('<h1>Başlık</h1>')
    expect(html).toContain('<li>Madde 1</li>')
    expect(html.toLowerCase()).not.toContain('<script')
    expect(html.toLowerCase()).not.toContain('<img')
    const parsedDoc = new DOMParser().parseFromString(html, 'text/html')
    expect(parsedDoc.querySelector('script, img, [onerror]')).toBeNull()
  })

  it('strips scripts, remote images and includes restrictive CSP for sandboxed HTML', () => {
    const doc = buildSandboxedHtmlPreview(
      '<h1>Güvenli</h1><script>window.x=1</script><img src="https://evil.test/p.png"><p onclick="x()">İçerik</p>'
    )
    expect(doc).toContain("default-src 'none'")
    expect(doc).toContain('<h1>Güvenli</h1>')
    expect(doc.toLowerCase()).not.toContain('<script')
    expect(doc).not.toContain('https://evil.test')
    expect(doc.toLowerCase()).not.toContain('onclick')
  })

  it('strips <style>, inline style=, data-* attributes and enforces base-uri/form-action CSP', () => {
    // Stil sızıntısı ve data-* özniteliklerinin temizlenip CSP direktiflerinin eklendiğini doğrula
    const doc = buildSandboxedHtmlPreview(
      '<style>body{background:url(https://evil.test/track.png)}</style><div style="color:red" data-secret="token" data-track="1">Temiz</div>'
    )
    expect(doc).toContain("base-uri 'none'")
    expect(doc).toContain("form-action 'none'")
    expect(doc.toLowerCase()).not.toContain('<style')
    expect(doc).not.toContain('style=')
    expect(doc).not.toContain('data-secret')
    expect(doc).not.toContain('data-track')
    expect(doc).not.toContain('https://evil.test')
    expect(doc).toContain('<div>Temiz</div>')
  })

  it('parses valid Jupyter notebooks and reports malformed JSON cleanly', () => {
    const valid = parseNotebookCells(
      JSON.stringify({
        cells: [
          { cell_type: 'markdown', source: ['# Başlık'] },
          {
            cell_type: 'code',
            execution_count: 1,
            source: ['print(42)'],
            outputs: [{ text: ['42'] }]
          }
        ]
      })
    )
    expect(valid.error).toBeNull()
    expect(valid.cells).toHaveLength(2)

    const corrupt = parseNotebookCells('{not valid json')
    expect(corrupt.cells).toHaveLength(0)
    expect(corrupt.error).toBeTruthy()
  })

  it('detects log levels and diff line types accurately', () => {
    expect(detectLogLevel('2026-01-01 ERROR disk full')).toBe('error')
    expect(detectLogLevel('2026-01-01 WARN cache low')).toBe('warn')
    expect(detectLogLevel('2026-01-01 INFO started')).toBe('info')
    expect(detectLogLevel('2026-01-01 DEBUG trace')).toBe('debug')
    expect(parseLogLines('INFO ok\nERROR fail')).toHaveLength(2)

    expect(classifyDiffLine('diff --git a/x b/x')).toBe('header')
    expect(classifyDiffLine('@@ -1,2 +1,3 @@')).toBe('hunk')
    expect(classifyDiffLine('+added line')).toBe('add')
    expect(classifyDiffLine('-removed line')).toBe('del')
    expect(classifyDiffLine(' unchanged')).toBe('context')
  })

  it('parses JSON and XML structured trees and catches malformed XML', () => {
    const jsonTree = parseStructuredTree('{"app":"every","items":[1,2]}', 'json')
    expect(jsonTree.error).toBeNull()
    expect(jsonTree.node?.children).toHaveLength(2)

    const xmlTree = parseStructuredTree('<root id="1"><item>değer</item></root>', 'xml')
    expect(xmlTree.error).toBeNull()
    expect(xmlTree.node?.label).toContain('root')

    const brokenXml = parseStructuredTree('<root><unclosed></root>', 'xml')
    expect(brokenXml.node).toBeNull()
    expect(brokenXml.error).toBe('XML ayrıştırılamadı.')
  })

  it('assigns registry priorities properly without breaking existing viewers', () => {
    expect(
      getViewer({
        path: '/a.md',
        name: 'a.md',
        extension: 'md',
        size: 10,
        mimeType: 'text/plain',
        detectionSource: 'magic'
      })
    ).toBe(MarkdownViewer)
    expect(
      getViewer({
        path: '/a.html',
        name: 'a.html',
        extension: 'html',
        size: 10,
        mimeType: 'text/html',
        detectionSource: 'magic'
      })
    ).toBe(HtmlPreviewViewer)
    expect(
      getViewer({
        path: '/a.svg',
        name: 'a.svg',
        extension: 'svg',
        size: 10,
        mimeType: 'image/svg+xml',
        detectionSource: 'magic'
      })
    ).toBe(SvgViewer)
    expect(
      getViewer({
        path: '/a.ipynb',
        name: 'a.ipynb',
        extension: 'ipynb',
        size: 10,
        mimeType: 'application/json',
        detectionSource: 'magic'
      })
    ).toBe(NotebookViewer)
    expect(
      getViewer({
        path: '/a.log',
        name: 'a.log',
        extension: 'log',
        size: 10,
        mimeType: 'text/plain',
        detectionSource: 'magic'
      })
    ).toBe(LogViewer)
    expect(
      getViewer({
        path: '/a.diff',
        name: 'a.diff',
        extension: 'diff',
        size: 10,
        mimeType: 'text/plain',
        detectionSource: 'magic'
      })
    ).toBe(DiffViewer)

    expect(
      getViewer({
        path: '/a.eps',
        name: 'a.eps',
        extension: 'eps',
        size: 10,
        detectedFormat: 'eps',
        detectionSource: 'magic'
      })
    ).toBe(PostScriptViewer)
    expect(
      getViewer({
        path: '/pdf-compat.ai',
        name: 'pdf-compat.ai',
        extension: 'ai',
        size: 10,
        detectedFormat: 'pdf',
        detectionSource: 'magic'
      })?.id
    ).toBe('pdf')
    expect(
      getViewer({
        path: '/a.xml',
        name: 'a.xml',
        extension: 'xml',
        size: 77,
        detectedFormat: 'xml',
        mimeType: 'application/xml',
        detectionSource: 'magic'
      })?.id
    ).toBe('text')
  })
})
