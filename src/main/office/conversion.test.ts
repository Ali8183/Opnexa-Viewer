import { describe, expect, it } from 'vitest'
import { buildSofficeArgs, LIBREOFFICE_MACRO_DISABLED_PROFILE } from './conversion'

describe('LibreOffice conversion command', () => {
  it('passes special file paths as individual arguments and isolates its profile', () => {
    const sourcePath = 'C:\\Users\\test\\résumé & notes; final.docx'
    const outputPath = 'C:\\Users\\test\\AppData\\Temp\\office output'
    const profilePath = 'C:\\Users\\test\\AppData\\Temp\\profile &;'
    const args = buildSofficeArgs(sourcePath, outputPath, profilePath)

    expect(args.at(-1)).toBe(sourcePath)
    expect(args.slice(args.indexOf('--outdir'), args.indexOf('--outdir') + 2)).toEqual([
      '--outdir',
      outputPath
    ])
    expect(args.find((arg) => arg.startsWith('-env:UserInstallation='))).toContain(
      'profile%20%26%3B'
    )
    expect(args).toContain('--headless')
    expect(args).toContain('--convert-to')
  })

  it('uses a high macro security level for the isolated conversion profile', () => {
    expect(LIBREOFFICE_MACRO_DISABLED_PROFILE).toContain('MacroSecurityLevel')
    expect(LIBREOFFICE_MACRO_DISABLED_PROFILE).toContain('<value>3</value>')
  })
})
