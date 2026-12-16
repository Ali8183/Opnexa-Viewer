import { readFile, stat, writeFile } from 'node:fs/promises'
import * as bplist from 'bplist-parser'
import { XMLBuilder, XMLParser } from 'fast-xml-parser'
import yaml from 'js-yaml'
import * as XLSX from 'xlsx'
import type { ExportTargetOption, FileInfo } from '../../shared/types'
import { decodeText } from '../textEncoding'
import type { ExportExecutionContext, ExporterPlugin } from './types'
import { normalizeSourceExtension, wrapHtmlDocument } from './utils'
import { atomicConvertToFile } from './verify'

const DATA_SOURCE_EXTENSIONS = new Set([
  'json',
  'jsonl',
  'ndjson',
  'yaml',
  'yml',
  'xml',
  'toml',
  'ini',
  'cfg',
  'conf',
  'env',
  'properties',
  'plist',
  'ipynb',
  'har'
])

const DATA_TARGET_SPECS: Array<{
  format: string
  label: string
  mimeType: string
  description: string
}> = [
  {
    format: 'json',
    label: 'JSON (.json)',
    mimeType: 'application/json',
    description: 'Standart yapılandırılmış JSON çıktısı.'
  },
  {
    format: 'yaml',
    label: 'YAML (.yaml)',
    mimeType: 'application/yaml',
    description: 'İnsan tarafından okunabilir YAML yapılandırma dosyası.'
  },
  {
    format: 'xml',
    label: 'XML (.xml)',
    mimeType: 'application/xml',
    description: 'Standart XML ağacı olarak dışa aktarır.'
  },
  {
    format: 'toml',
    label: 'TOML (.toml)',
    mimeType: 'application/toml',
    description: 'Anahtar/bölüm tabanlı TOML yapılandırma dosyası.'
  },
  {
    format: 'ini',
    label: 'INI Yapılandırma (.ini)',
    mimeType: 'text/plain',
    description: 'Bölüm ve anahtar=değer biçiminde INI çıktısı.'
  },
  {
    format: 'csv',
    label: 'CSV Tablo (.csv)',
    mimeType: 'text/csv',
    description: 'Dizi veya nesne verisini UTF-8 CSV tablosuna çevirir.'
  },
  {
    format: 'tsv',
    label: 'TSV Tablo (.tsv)',
    mimeType: 'text/tab-separated-values',
    description: 'Sekme ayraçlı TSV tablo çıktısı.'
  },
  {
    format: 'jsonl',
    label: 'JSON Lines (.jsonl)',
    mimeType: 'application/x-ndjson',
    description: 'Her kayıt ayrı satırda olacak biçimde JSONL akışı.'
  },
  {
    format: 'md',
    label: 'Markdown (.md)',
    mimeType: 'text/markdown',
    description: 'Not defteri veya veriden okunabilir Markdown belgesi.'
  },
  {
    format: 'html',
    label: 'HTML (.html)',
    mimeType: 'text/html',
    description: 'Tarayıcıda açılabilen temiz HTML görünümü.'
  },
  {
    format: 'py',
    label: 'Python Betiği (.py)',
    mimeType: 'text/x-python',
    description: 'Jupyter Not Defteri kod hücrelerini Python betiğine aktarır.'
  },
  {
    format: 'txt',
    label: 'Düz Metin (.txt)',
    mimeType: 'text/plain',
    description: 'UTF-8 düz metin çıktısı.'
  }
]

const MAX_DATA_FILE_BYTES = 64 * 1024 * 1024

function parseTomlScalar(rawValue: string): unknown {
  const val = rawValue.trim()
  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    return val.slice(1, -1).replace(/\\"/g, '"').replace(/\\n/g, '\n')
  }
  if (val === 'true') return true
  if (val === 'false') return false
  if (/^-?\d+$/.test(val)) return Number.parseInt(val, 10)
  if (/^-?\d+\.\d+$/.test(val)) return Number.parseFloat(val)
  if (val.startsWith('[') && val.endsWith(']')) {
    const inner = val.slice(1, -1).trim()
    if (!inner) return []
    return inner.split(',').map((item) => parseTomlScalar(item))
  }
  return val
}

function stripTomlComment(line: string): string {
  let inSingle = false
  let inDouble = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (ch === "'" && !inDouble) inSingle = !inSingle
    else if (ch === '"' && !inSingle && line[i - 1] !== '\\') inDouble = !inDouble
    else if (ch === '#' && !inSingle && !inDouble) return line.slice(0, i)
  }
  return line
}

export function parseSimpleTomlOrIni(text: string, isToml: boolean): Record<string, unknown> {
  const root: Record<string, unknown> = {}
  let target: Record<string, unknown> = root

  for (const rawLine of text.split(/\r?\n/)) {
    const cleaned = isToml
      ? stripTomlComment(rawLine).trim()
      : rawLine.replace(/^\s*[;#].*$/, '').trim()
    if (!cleaned) continue

    const section = /^\[([^\]]+)\]$/.exec(cleaned)
    if (section) {
      const parts = section[1].split('.').map((p) => p.trim().replace(/^["']|["']$/g, ''))
      let cursor = root
      for (const part of parts) {
        if (part === '__proto__' || part === 'constructor' || part === 'prototype') continue
        if (
          typeof cursor[part] !== 'object' ||
          cursor[part] === null ||
          Array.isArray(cursor[part])
        ) {
          cursor[part] = {}
        }
        cursor = cursor[part] as Record<string, unknown>
      }
      target = cursor
      continue
    }

    const eqIdx = cleaned.indexOf('=')
    if (eqIdx <= 0) continue
    const key = cleaned
      .slice(0, eqIdx)
      .trim()
      .replace(/^["']|["']$/g, '')
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue
    const val = cleaned.slice(eqIdx + 1).trim()
    target[key] = isToml ? parseTomlScalar(val) : val
  }

  return root
}

function formatTomlValue(value: unknown): string {
  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (value === null || value === undefined) return '""'
  if (Array.isArray(value)) return `[${value.map(formatTomlValue).join(', ')}]`
  return JSON.stringify(JSON.stringify(value))
}

export function serializeToToml(data: unknown): string {
  const obj: Record<string, unknown> =
    data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : { items: data }

  const topLines: string[] = []
  const sections: string[] = []

  const visitTable = (prefix: string, table: Record<string, unknown>): void => {
    const scalars: string[] = []
    const nested: Array<[string, Record<string, unknown>]> = []
    for (const [k, v] of Object.entries(table)) {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        nested.push([k, v as Record<string, unknown>])
      } else {
        scalars.push(
          `${/^[A-Za-z0-9_-]+$/.test(k) ? k : JSON.stringify(k)} = ${formatTomlValue(v)}`
        )
      }
    }
    if (prefix) {
      sections.push(`[${prefix}]`, ...scalars, '')
    } else {
      topLines.push(...scalars)
    }
    for (const [key, child] of nested) {
      const safeKey = /^[A-Za-z0-9_-]+$/.test(key) ? key : JSON.stringify(key)
      visitTable(prefix ? `${prefix}.${safeKey}` : safeKey, child)
    }
  }

  visitTable('', obj)
  return (
    [...topLines, ...(topLines.length > 0 && sections.length > 0 ? [''] : []), ...sections]
      .join('\n')
      .trimEnd() + '\n'
  )
}

export function serializeToIni(data: unknown): string {
  const obj: Record<string, unknown> =
    data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : { items: data }
  const lines: string[] = []
  const sections: string[] = []

  for (const [key, value] of Object.entries(obj)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      sections.push(`[${key}]`)
      for (const [subKey, subValue] of Object.entries(value as Record<string, unknown>)) {
        const rendered =
          typeof subValue === 'object' && subValue !== null
            ? JSON.stringify(subValue)
            : String(subValue ?? '')
        sections.push(`${subKey}=${rendered}`)
      }
      sections.push('')
    } else {
      lines.push(`${key}=${value === null || value === undefined ? '' : String(value)}`)
    }
  }
  return (
    [...lines, ...(lines.length > 0 && sections.length > 0 ? [''] : []), ...sections]
      .join('\n')
      .trimEnd() + '\n'
  )
}

async function parseStructuredSource(
  filePath: string,
  ext: string
): Promise<{ data: unknown; rawText: string }> {
  const bytes = await readFile(filePath)
  if (ext === 'plist') {
    const trimmed = bytes.subarray(0, 16).toString('ascii')
    if (trimmed.startsWith('bplist00')) {
      const parsed = bplist.parseBuffer(bytes)
      return {
        data: parsed.length === 1 ? parsed[0] : parsed,
        rawText: JSON.stringify(parsed, null, 2)
      }
    }
    const text = decodeText(bytes).text
    const xml = new XMLParser({ ignoreAttributes: false, processEntities: false }).parse(text)
    return { data: xml, rawText: text }
  }

  const text = decodeText(bytes).text
  if (ext === 'json' || ext === 'ipynb' || ext === 'har') {
    return { data: JSON.parse(text), rawText: text }
  }
  if (ext === 'jsonl' || ext === 'ndjson') {
    const records = text
      .split(/\r?\n/)
      .filter((line) => line.trim().length > 0)
      .map((line) => JSON.parse(line) as unknown)
    return { data: records, rawText: text }
  }
  if (ext === 'yaml' || ext === 'yml') {
    return { data: yaml.load(text, { schema: yaml.JSON_SCHEMA }), rawText: text }
  }
  if (ext === 'xml') {
    const parser = new XMLParser({
      ignoreAttributes: false,
      processEntities: false,
      attributeNamePrefix: '@_'
    })
    return { data: parser.parse(text), rawText: text }
  }
  if (ext === 'toml') {
    return { data: parseSimpleTomlOrIni(text, true), rawText: text }
  }
  if (ext === 'ini' || ext === 'cfg' || ext === 'conf' || ext === 'env' || ext === 'properties') {
    return { data: parseSimpleTomlOrIni(text, false), rawText: text }
  }
  throw new TypeError(`Yapılandırılmış veri formatı ayrıştırılamadı: ${ext}`)
}

function toFlatRows(data: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(data)) {
    return data.map((item, idx) =>
      item && typeof item === 'object' && !Array.isArray(item)
        ? (item as Record<string, unknown>)
        : { index: idx, value: item }
    )
  }
  if (data && typeof data === 'object') {
    const entries = Object.entries(data as Record<string, unknown>)
    if (entries.length === 1 && Array.isArray(entries[0][1])) {
      return toFlatRows(entries[0][1])
    }
    return entries.map(([key, value]) => ({
      key,
      value: typeof value === 'object' && value !== null ? JSON.stringify(value) : value
    }))
  }
  return [{ value: data }]
}

function notebookToMarkdownAndPython(data: unknown, asPython: boolean): string {
  const nb = (data ?? {}) as {
    cells?: Array<{
      cell_type?: string
      source?: string[] | string
      outputs?: Array<{ text?: string[] | string }>
    }>
  }
  const cells = Array.isArray(nb.cells) ? nb.cells : []
  const parts: string[] = []

  for (const [index, cell] of cells.entries()) {
    const src = Array.isArray(cell.source) ? cell.source.join('') : (cell.source ?? '')
    if (asPython) {
      parts.push(`# %% Cell ${index + 1} (${cell.cell_type ?? 'code'})`)
      if (cell.cell_type === 'code') {
        parts.push(src)
      } else {
        for (const line of src.split(/\r?\n/)) parts.push(`# ${line}`)
      }
      parts.push('')
      continue
    }

    if (cell.cell_type === 'markdown') {
      parts.push(src, '')
    } else {
      parts.push('```python', src, '```', '')
      const outText = (cell.outputs ?? [])
        .map((out) => (Array.isArray(out.text) ? out.text.join('') : (out.text ?? '')))
        .join('')
        .trim()
      if (outText) parts.push('```text', outText, '```', '')
    }
  }
  return parts.join('\n')
}

export const dataExporter: ExporterPlugin = {
  id: 'data-exporter',

  getTargets(sourceFile: FileInfo): ExportTargetOption[] {
    const ext = normalizeSourceExtension(sourceFile)
    if (!DATA_SOURCE_EXTENSIONS.has(ext)) return []

    return DATA_TARGET_SPECS.filter((target) => {
      if (target.format === ext || (ext === 'yml' && target.format === 'yaml')) return false
      if (target.format === 'py' && ext !== 'ipynb') return false
      return true
    }).map((target) => ({
      targetFormat: target.format,
      label: target.label,
      category: 'data',
      extensions: [target.format],
      mimeType: target.mimeType,
      engine: 'builtin',
      lossless: ['json', 'yaml', 'xml', 'toml', 'jsonl'].includes(target.format),
      description: target.description
    }))
  },

  canConvert(sourceFile: FileInfo, targetFormat: string): boolean {
    const ext = normalizeSourceExtension(sourceFile)
    if (!DATA_SOURCE_EXTENSIONS.has(ext)) return false
    const fmt = targetFormat.toLowerCase()
    if (fmt === 'py') return ext === 'ipynb'
    return DATA_TARGET_SPECS.some((item) => item.format === fmt)
  },

  async convert(context: ExportExecutionContext): Promise<void> {
    const info = await stat(context.sourcePath)
    if (!info.isFile() || info.size > MAX_DATA_FILE_BYTES) {
      throw new RangeError('Veri dosyası boyutu 64 MB sınırını aşıyor veya geçersiz.')
    }

    const sourceExt = normalizeSourceExtension(context.sourceFile)
    const fmt = context.targetFormat.toLowerCase()

    await atomicConvertToFile(context.sourcePath, context.outputPath, fmt, async (tempPath) => {
      context.onProgress?.(20, 'Veri ayrıştırılıyor…')
      const { data, rawText } = await parseStructuredSource(context.sourcePath, sourceExt)
      context.onProgress?.(60, 'Hedef format oluşturuluyor…')

      let output: string
      if (fmt === 'json') {
        output = `${JSON.stringify(data, null, context.options.pretty === false ? 0 : 2)}\n`
      } else if (fmt === 'yaml' || fmt === 'yml') {
        output = yaml.dump(data, { indent: 2, noRefs: true, lineWidth: 120 })
      } else if (fmt === 'xml') {
        const builder = new XMLBuilder({ ignoreAttributes: false, format: true, indentBy: '  ' })
        const wrapped =
          data && typeof data === 'object' && !Array.isArray(data) && Object.keys(data).length === 1
            ? data
            : { root: data }
        output = `<?xml version="1.0" encoding="UTF-8"?>\n${builder.build(wrapped)}\n`
      } else if (fmt === 'toml') {
        output = serializeToToml(data)
      } else if (fmt === 'ini') {
        output = serializeToIni(data)
      } else if (fmt === 'csv' || fmt === 'tsv') {
        const rows = toFlatRows(data)
        const sheet = XLSX.utils.json_to_sheet(rows)
        output = XLSX.utils.sheet_to_csv(sheet, {
          FS: fmt === 'tsv' ? '\t' : (context.options.delimiter ?? ',')
        })
      } else if (fmt === 'jsonl') {
        const list = Array.isArray(data) ? data : [data]
        output = `${list.map((item) => JSON.stringify(item)).join('\n')}\n`
      } else if (fmt === 'py') {
        output = notebookToMarkdownAndPython(data, true)
      } else if (fmt === 'md') {
        output =
          sourceExt === 'ipynb'
            ? notebookToMarkdownAndPython(data, false)
            : `# ${context.sourceFile.name}\n\n\`\`\`json\n${JSON.stringify(data, null, 2)}\n\`\`\`\n`
      } else if (fmt === 'html') {
        const rows = toFlatRows(data)
        const sheet = XLSX.utils.json_to_sheet(rows)
        output = wrapHtmlDocument(context.sourceFile.name, XLSX.utils.sheet_to_html(sheet))
      } else if (fmt === 'txt') {
        output = rawText
      } else {
        throw new TypeError(`Desteklenmeyen veri hedef formatı: ${fmt}`)
      }

      await writeFile(tempPath, output, 'utf8')
      context.onProgress?.(95)
    })
  }
}
