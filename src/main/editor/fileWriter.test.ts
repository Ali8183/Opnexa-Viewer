import { Buffer } from 'node:buffer'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import {
  atomicWriteBinaryFile,
  atomicWriteTextFile,
  MAX_EDIT_BYTES,
  patchBinaryBytes,
  saveWorkbookFile
} from './fileWriter'

describe('Ana süreç atomik dosya düzenleme ve kaydetme (fileWriter)', () => {
  let workDir = ''

  beforeEach(async () => {
    workDir = await mkdtemp(join(tmpdir(), 'opnexa-filewriter-test-'))
  })

  afterEach(async () => {
    await rm(workDir, { recursive: true, force: true })
  })

  it('metin ve ikili dosyaları UTF-8 ve ham bayt olarak atomik biçimde kaydeder, geçici dosya bırakmaz', async () => {
    const txtPath = join(workDir, 'not.txt')
    await writeFile(txtPath, 'İlk içerik', 'utf8')

    const res = await atomicWriteTextFile(txtPath, 'Yeni Türkçe içerik: ç ğ ı İ ö ş ü')
    expect(res.filePath).toBe(txtPath)
    expect(await readFile(txtPath, 'utf8')).toBe('Yeni Türkçe içerik: ç ğ ı İ ö ş ü')

    const binPath = join(workDir, 'data.bin')
    const binBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])
    const binRes = await atomicWriteBinaryFile(binPath, binBytes)
    expect(binRes.bytesWritten).toBe(6)
    expect(Buffer.from(await readFile(binPath)).equals(Buffer.from(binBytes))).toBe(true)

    const entries = await readdir(workDir)
    expect(entries.some((name) => name.includes('.opnexa-edit-'))).toBe(false)
  })

  it('XLSX, ODS, CSV ve TSV tablolarını Türkçe karakterler ve sayı/mantıksal tiplerle kaydeder', async () => {
    const sheets = [
      {
        name: 'Üyeler',
        truncated: false,
        rows: [
          ['Ad', 'Puan', 'Etkin'],
          ['Ayşe Şahin', 95.5, true],
          ['Çağrı', 88, false]
        ]
      }
    ]

    const xlsxPath = join(workDir, 'uyeler.xlsx')
    const odsPath = join(workDir, 'uyeler.ods')
    const csvPath = join(workDir, 'uyeler.csv')
    const tsvPath = join(workDir, 'uyeler.tsv')

    await saveWorkbookFile(xlsxPath, sheets, 'xlsx')
    await saveWorkbookFile(odsPath, sheets, 'ods')
    await saveWorkbookFile(csvPath, sheets, 'csv')
    await saveWorkbookFile(tsvPath, sheets, 'tsv')

    const wbXlsx = XLSX.read(await readFile(xlsxPath), { type: 'buffer' })
    expect(wbXlsx.SheetNames).toContain('Üyeler')
    expect(XLSX.utils.sheet_to_json(wbXlsx.Sheets['Üyeler'])).toEqual([
      { Ad: 'Ayşe Şahin', Puan: 95.5, Etkin: true },
      { Ad: 'Çağrı', Puan: 88, Etkin: false }
    ])

    const wbOds = XLSX.read(await readFile(odsPath), { type: 'buffer' })
    expect(wbOds.SheetNames).toContain('Üyeler')

    const csvText = await readFile(csvPath, 'utf8')
    expect(csvText).toContain('Ayşe Şahin,95.5,TRUE')
    const tsvText = await readFile(tsvPath, 'utf8')
    expect(tsvText).toContain('Çağrı\t88\tFALSE')
  })

  it('ikili dosyalarda belirli byte ofsetlerini yerinde ve Farklı Kaydet ile yamalar; sınır dışı ofseti reddeder', async () => {
    const srcBin = join(workDir, 'patch-target.bin')
    await writeFile(srcBin, Buffer.from([0x10, 0x20, 0x30, 0x40, 0x50]))

    const saveAsBin = join(workDir, 'patch-copy.bin')
    await patchBinaryBytes(srcBin, saveAsBin, [
      { offset: 1, value: 0xab },
      { offset: 4, value: 0xff }
    ])
    expect(Array.from(await readFile(srcBin))).toEqual([0x10, 0x20, 0x30, 0x40, 0x50])
    expect(Array.from(await readFile(saveAsBin))).toEqual([0x10, 0xab, 0x30, 0x40, 0xff])

    await patchBinaryBytes(srcBin, srcBin, [{ offset: 0, value: 0x99 }])
    expect(Array.from(await readFile(srcBin))).toEqual([0x99, 0x20, 0x30, 0x40, 0x50])

    await expect(patchBinaryBytes(srcBin, srcBin, [{ offset: 5, value: 0 }])).rejects.toThrow(
      /ofset/i
    )
    await expect(patchBinaryBytes(srcBin, srcBin, [{ offset: 0, value: 300 }])).rejects.toThrow(
      /byte/i
    )

    const entries = await readdir(workDir)
    expect(entries.some((name) => name.includes('.opnexa-edit-'))).toBe(false)
    expect(MAX_EDIT_BYTES).toBe(64 * 1024 * 1024)
  })
})
