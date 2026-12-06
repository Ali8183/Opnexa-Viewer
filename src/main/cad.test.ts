import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mapDwgVersion, openCadFile, parseDwgHeader, parseStepIgesBrepHeader } from './cad'
import { parseDxfDocument } from '../renderer/src/viewers/dxfParser'

const MINIMAL_DXF = [
  '0',
  'SECTION',
  '2',
  'TABLES',
  '0',
  'TABLE',
  '2',
  'LAYER',
  '0',
  'LAYER',
  '2',
  'WALLS',
  '70',
  '0',
  '62',
  '7',
  '0',
  'ENDTAB',
  '0',
  'ENDSEC',
  '0',
  'SECTION',
  '2',
  'ENTITIES',
  '0',
  'LINE',
  '8',
  'WALLS',
  '10',
  '0',
  '20',
  '0',
  '30',
  '0',
  '11',
  '100',
  '21',
  '50',
  '31',
  '0',
  '0',
  'CIRCLE',
  '8',
  '0',
  '10',
  '50',
  '20',
  '25',
  '40',
  '15',
  '0',
  'ENDSEC',
  '0',
  'EOF'
].join('\n')

describe('CAD format parsers', () => {
  let directory: string

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'cad-test-'))
  })

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true })
  })

  it('parses minimal DXF entities and layers', () => {
    const parsed = parseDxfDocument(MINIMAL_DXF)
    expect(parsed.entities).toHaveLength(2)
    expect(parsed.tables?.layer?.layers?.WALLS).toBeDefined()
    expect(() => parseDxfDocument('CORRUPT DXF')).toThrow()
  })

  it('maps DWG versions, extracts embedded PNG thumbnail, and rejects corrupt DWG', async () => {
    expect(mapDwgVersion('AC1015')).toContain('2000')
    expect(mapDwgVersion('AC1018')).toContain('2004')
    expect(mapDwgVersion('AC1027')).toContain('2013')
    expect(mapDwgVersion('AC1032')).toContain('2018')

    const sentinel = Buffer.from([
      0x1f, 0x25, 0x6d, 0x07, 0xd4, 0x36, 0x28, 0x28, 0x9d, 0x57, 0xca, 0x3f, 0x9d, 0x44, 0x10, 0x2b
    ])
    const fakePng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42,
      0x60, 0x82
    ])
    const dwgBuf = Buffer.concat([
      Buffer.from('AC1032\0\0\0\0\0\0\0\0\0\0', 'ascii'),
      sentinel,
      fakePng
    ])

    const header = parseDwgHeader(dwgBuf)
    expect(header.versionCode).toBe('AC1032')
    expect(header.thumbnailDataUrl).toMatch(/^data:image\/png;base64,/)

    const dwgPath = join(directory, 'sample.dwg')
    await writeFile(dwgPath, dwgBuf)
    const doc = await openCadFile(dwgPath, null)
    expect(doc.kind).toBe('cad')
    if (doc.kind === 'cad') {
      expect(doc.format).toBe('DWG')
      expect(doc.notice).toContain('harici')
      expect(doc.thumbnailDataUrl).toMatch(/^data:image\/png;base64,/)
    }

    expect(() => parseDwgHeader(Buffer.from('NOT_DWG_DATA_1234'))).toThrow()
  })

  it('parses STEP, IGES, and BREP headers and rejects corrupt files', async () => {
    const step = `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('Model'),'2;1');\nFILE_NAME('part.stp','2026-01-01',('Author'),('Org'),'','','');\nFILE_SCHEMA(('AP214'));\nENDSEC;\nDATA;\nENDSEC;\nEND-ISO-10303-21;\n`
    const stepDoc = parseStepIgesBrepHeader(step, 'step')
    expect(stepDoc.format).toBe('STEP')
    expect(stepDoc.version).toBe('AP214')

    const iges =
      'IGES Start Comment'.padEnd(72, ' ') +
      'S0000001\n' +
      '1H,,1H;,4Hpart;'.padEnd(72, ' ') +
      'G0000001\n'
    expect(parseStepIgesBrepHeader(iges, 'igs').format).toBe('IGES')

    const brep = 'DBRep_DrawableShape\nCASCADE Topology V1\n'
    expect(parseStepIgesBrepHeader(brep, 'brep').format).toBe('BREP')

    const badStepPath = join(directory, 'bad.step')
    await writeFile(badStepPath, 'not a step file')
    await expect(openCadFile(badStepPath)).rejects.toThrow()
  })
})
