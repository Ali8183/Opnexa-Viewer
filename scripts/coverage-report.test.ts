import { describe, expect, it } from 'vitest'
import { buildCoverageSummary, renderCoverageMarkdown } from './coverage-report'

describe('coverage-report', () => {
  it('scans at least 300 reference extensions across Tam, Kısmi and Sadece Analiz tiers', async () => {
    const summary = await buildCoverageSummary()

    expect(summary.total).toBeGreaterThanOrEqual(300)
    expect(summary.fullCount + summary.partialCount + summary.analysisOnlyCount).toBe(summary.total)
    expect(summary.fullCount).toBeGreaterThan(100)
    expect(summary.partialCount).toBeGreaterThan(30)
    expect(summary.analysisOnlyCount).toBeGreaterThan(30)

    const byExt = new Map(summary.rows.map((row) => [row.extension, row]))
    expect(byExt.get('md')?.viewerId).toBe('markdown')
    expect(byExt.get('html')?.viewerId).toBe('html-preview')
    expect(byExt.get('svg')?.viewerId).toBe('svg')
    expect(byExt.get('ipynb')?.viewerId).toBe('notebook')
    expect(byExt.get('log')?.viewerId).toBe('log')
    expect(byExt.get('diff')?.viewerId).toBe('diff')
    expect(byExt.get('eps')?.viewerId).toBe('postscript')
    expect(byExt.get('eps')?.tier).toBe('Kısmi')
    expect(byExt.get('kf8')?.viewerId).toBe('ebook')
    expect(byExt.get('azw')?.viewerId).toBe('ebook')
    expect(byExt.get('ppm')?.viewerId).toBe('netpbm')
    expect(byExt.get('mbox')?.viewerId).toBe('mbox')
    expect(byExt.get('gpkg')?.viewerId).toBe('database')
    expect(byExt.get('der')?.viewerId).toBe('certificate')
    expect(byExt.get('xspf')?.viewerId).toBe('playlist')
    expect(byExt.get('gz')?.viewerId).toBe('archive')
    expect(byExt.get('env')?.viewerId).toBe('text')
    expect(byExt.get('indd')?.tier).toBe('Sadece Analiz')
  })

  it('renders readable markdown tables including Hex fallback list', async () => {
    const markdown = renderCoverageMarkdown(await buildCoverageSummary())

    expect(markdown).toContain('# Format Kapsam Matrisi')
    expect(markdown).toContain('## Yalnızca Hex / Analiz Seviyesinde Kalan Yaygın Uzantılar')
    expect(markdown).toContain('MarkdownViewer (`markdown`)')
  })
})
