import { describe, expect, it } from 'vitest'
import { assertSafeGhostscriptArgs, buildGhostscriptPdfArgs } from './ghostscript'

describe('Ghostscript security arguments', () => {
  it('always includes -dSAFER and excludes -dNOSAFER', () => {
    const args = buildGhostscriptPdfArgs('C:\\docs\\sample.eps', 'C:\\cache\\out.pdf')
    expect(args).toContain('-dSAFER')
    expect(args).toContain('-sDEVICE=pdfwrite')
    expect(args.join(' ')).not.toMatch(/nosafe/i)
    expect(() => assertSafeGhostscriptArgs(args)).not.toThrow()
  })

  it('rejects missing -dSAFER or any use of -dNOSAFER', () => {
    expect(() => assertSafeGhostscriptArgs(['-dBATCH', '-sDEVICE=pdfwrite'])).toThrow(/-dSAFER/)
    expect(() => assertSafeGhostscriptArgs(['-dSAFER', '-dNOSAFER', '-sDEVICE=pdfwrite'])).toThrow(
      /-dNOSAFER/
    )
  })
})
