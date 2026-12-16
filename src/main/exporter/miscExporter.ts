import { createWriteStream } from 'node:fs'
import { mkdir, mkdtemp, open, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { createGzip } from 'node:zlib'
import { path7za } from '7zip-bin'
import DxfParser from 'dxf-parser'
import { zipSync } from 'fflate'
import tar from 'tar-stream'
import * as XLSX from 'xlsx'
import type { CadMeshDocument, ExportTargetOption, FileInfo } from '../../shared/types'
import { resolveArchiveBinaryPath } from '../archive'
import { tessellateCadFile } from '../cadMesh'
import { openChmFile, readChmPage } from '../chm'
import { ConversionCache } from '../convert/cache'
import { openEbookFile } from '../ebook'
import { openLegacyFormatFile, parsePlaylistText, parseSubtitleText } from '../legacyFormats'
import { decodeText } from '../textEncoding'
import { runExecutable } from '../tools/run'
import type { ExportExecutionContext, ExporterPlugin, ExporterRuntime } from './types'
import {
  escapeHtmlText,
  normalizeSourceExtension,
  renderTextToPdfBytes,
  stripHtmlTagsToText,
  wrapHtmlDocument
} from './utils'
import { atomicConvertToFile } from './verify'

const EBOOK_EXTENSIONS = new Set(['epub', 'fb2', 'mobi', 'azw', 'azw3', 'kf8', 'chm'])
const SUBTITLE_EXTENSIONS = new Set(['srt', 'vtt', 'ass', 'ssa', 'sub'])
const PLAYLIST_EXTENSIONS = new Set(['m3u', 'm3u8', 'pls', 'xspf'])
const PIM_EMAIL_EXTENSIONS = new Set(['ics', 'vcf', 'eml', 'mbox'])
const CAD_3D_MESH_EXTENSIONS = new Set(['step', 'stp', 'iges', 'igs', 'brep', 'stl', 'obj', 'ply'])
const CAD_2D_EXTENSIONS = new Set(['dxf'])
const KNOWN_TEXT_EXTENSIONS = new Set([
  'txt',
  'text',
  'log',
  'diff',
  'patch',
  'ts',
  'tsx',
  'js',
  'jsx',
  'mjs',
  'cjs',
  'py',
  'pyw',
  'go',
  'rs',
  'java',
  'c',
  'cc',
  'cpp',
  'h',
  'hpp',
  'cs',
  'php',
  'rb',
  'swift',
  'kt',
  'kts',
  'scala',
  'sql',
  'sh',
  'bash',
  'zsh',
  'ps1',
  'psm1',
  'bat',
  'cmd',
  'css',
  'scss',
  'less',
  'lua',
  'r',
  'dart',
  'vue',
  'svelte',
  'astro',
  'gitignore',
  'gitattributes',
  'editorconfig',
  'dockerfile',
  'makefile',
  'cmake',
  'gradle',
  'tex',
  'rst',
  'adoc',
  'reg',
  'url',
  'desktop',
  'pem',
  'crt',
  'cer'
])

const MAX_FALLBACK_READ_BYTES = 32 * 1024 * 1024
const MAX_ARCHIVE_SINGLE_FILE_BYTES = 250 * 1024 * 1024

interface SimpleTriangleMesh {
  name: string
  positions: number[]
  indices: number[]
}

function normalizeSubtitleTime(raw: string, toVtt: boolean): string {
  const frameMatch = /^kare\s+(\d+)$/i.exec(raw.trim())
  if (frameMatch) {
    const msTotal = Math.round((Number.parseInt(frameMatch[1], 10) / 25) * 1000)
    const hours = String(Math.floor(msTotal / 3_600_000)).padStart(2, '0')
    const mins = String(Math.floor((msTotal % 3_600_000) / 60_000)).padStart(2, '0')
    const secs = String(Math.floor((msTotal % 60_000) / 1000)).padStart(2, '0')
    const ms = String(msTotal % 1000).padStart(3, '0')
    return `${hours}:${mins}:${secs}${toVtt ? '.' : ','}${ms}`
  }

  let normalized = raw.trim().replace(',', '.')
  if (/^\d:\d{2}:\d{2}\.\d{2}$/.test(normalized)) {
    normalized = `0${normalized}0`
  } else if (/^\d{2}:\d{2}\.\d{3}$/.test(normalized)) {
    normalized = `00:${normalized}`
  } else if (/^\d{2}:\d{2}:\d{2}\.\d{2}$/.test(normalized)) {
    normalized = `${normalized}0`
  }
  return toVtt ? normalized : normalized.replace('.', ',')
}

function parseStlMesh(bytes: Buffer, name: string): SimpleTriangleMesh {
  const positions: number[] = []
  const indices: number[] = []
  if (bytes.length >= 84) {
    const triCount = bytes.readUInt32LE(80)
    if (84 + triCount * 50 === bytes.length && triCount > 0) {
      for (let t = 0; t < triCount; t += 1) {
        const base = 84 + t * 50 + 12
        const vBase = positions.length / 3
        for (let v = 0; v < 3; v += 1) {
          const offset = base + v * 12
          positions.push(
            bytes.readFloatLE(offset),
            bytes.readFloatLE(offset + 4),
            bytes.readFloatLE(offset + 8)
          )
        }
        indices.push(vBase, vBase + 1, vBase + 2)
      }
      return { name, positions, indices }
    }
  }

  const text = bytes.toString('utf8')
  const vertexRe =
    /^\s*vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/gm
  let match: RegExpExecArray | null
  let idx = 0
  while ((match = vertexRe.exec(text)) !== null) {
    positions.push(Number(match[1]), Number(match[2]), Number(match[3]))
    indices.push(idx++)
  }
  if (indices.length < 3) throw new Error('STL dosyasında üçgen geometrisi bulunamadı.')
  return { name, positions, indices }
}

function parseObjMesh(bytes: Buffer, name: string): SimpleTriangleMesh {
  const vertices: Array<[number, number, number]> = []
  const positions: number[] = []
  const indices: number[] = []

  for (const rawLine of bytes.toString('utf8').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line.startsWith('v ')) {
      const parts = line.split(/\s+/)
      if (parts.length >= 4) {
        vertices.push([Number(parts[1]), Number(parts[2]), Number(parts[3])])
      }
    } else if (line.startsWith('f ')) {
      const faceVerts = line
        .slice(2)
        .trim()
        .split(/\s+/)
        .map((token) => Number.parseInt(token.split('/')[0], 10))
        .map((idx) => (idx < 0 ? vertices.length + idx : idx - 1))
        .filter((idx) => idx >= 0 && idx < vertices.length)
      for (let i = 1; i + 1 < faceVerts.length; i += 1) {
        const base = positions.length / 3
        positions.push(
          ...vertices[faceVerts[0]],
          ...vertices[faceVerts[i]],
          ...vertices[faceVerts[i + 1]]
        )
        indices.push(base, base + 1, base + 2)
      }
    }
  }
  if (indices.length < 3) throw new Error('OBJ dosyasında yüzey üçgenleri bulunamadı.')
  return { name, positions, indices }
}

function parsePlyMesh(bytes: Buffer, name: string): SimpleTriangleMesh {
  const text = bytes.toString('utf8')
  const headerEnd = text.indexOf('end_header')
  if (headerEnd < 0) throw new Error('Geçersiz PLY başlığı.')
  const header = text.slice(0, headerEnd)
  if (!/format\s+ascii/i.test(header)) {
    throw new Error('Yalnızca ASCII PLY ağları doğrudan dönüştürülebilir.')
  }
  const vertexMatch = /element\s+vertex\s+(\d+)/i.exec(header)
  const faceMatch = /element\s+face\s+(\d+)/i.exec(header)
  const vCount = vertexMatch ? Number.parseInt(vertexMatch[1], 10) : 0
  const fCount = faceMatch ? Number.parseInt(faceMatch[1], 10) : 0
  const bodyLines = text
    .slice(headerEnd + 'end_header'.length)
    .trim()
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  const vertices: Array<[number, number, number]> = []
  for (let i = 0; i < vCount && i < bodyLines.length; i += 1) {
    const parts = bodyLines[i].split(/\s+/)
    vertices.push([Number(parts[0]), Number(parts[1]), Number(parts[2])])
  }
  const positions: number[] = []
  const indices: number[] = []
  for (let i = vCount; i < vCount + fCount && i < bodyLines.length; i += 1) {
    const nums = bodyLines[i].split(/\s+/).map((n) => Number.parseInt(n, 10))
    const count = nums[0] ?? 0
    for (let k = 1; k + 1 < count; k += 1) {
      const a = vertices[nums[1]]
      const b = vertices[nums[1 + k]]
      const c = vertices[nums[2 + k]]
      if (!a || !b || !c) continue
      const base = positions.length / 3
      positions.push(...a, ...b, ...c)
      indices.push(base, base + 1, base + 2)
    }
  }
  if (indices.length < 3) throw new Error('PLY dosyasında üçgen bulunamadı.')
  return { name, positions, indices }
}

function mergeCadMesh(doc: CadMeshDocument, name: string): SimpleTriangleMesh {
  const positions: number[] = []
  const indices: number[] = []
  for (const part of doc.meshes) {
    const vertexOffset = positions.length / 3
    for (let i = 0; i < part.positions.length; i += 1) positions.push(part.positions[i])
    if (part.indices) {
      for (let i = 0; i < part.indices.length; i += 1) {
        indices.push(vertexOffset + part.indices[i])
      }
    } else {
      for (let i = 0; i < part.positions.length / 3; i += 1) {
        indices.push(vertexOffset + i)
      }
    }
  }
  return { name, positions, indices }
}

function encodeMeshToBinaryStl(mesh: SimpleTriangleMesh): Buffer {
  const triCount = Math.floor(mesh.indices.length / 3)
  const buf = Buffer.alloc(84 + triCount * 50)
  buf.write('Opnexa Viewer Binary STL Export'.padEnd(80, ' '), 0, 'ascii')
  buf.writeUInt32LE(triCount, 80)

  for (let t = 0; t < triCount; t += 1) {
    const i0 = mesh.indices[t * 3] * 3
    const i1 = mesh.indices[t * 3 + 1] * 3
    const i2 = mesh.indices[t * 3 + 2] * 3
    const ax = mesh.positions[i0]
    const ay = mesh.positions[i0 + 1]
    const az = mesh.positions[i0 + 2]
    const bx = mesh.positions[i1]
    const by = mesh.positions[i1 + 1]
    const bz = mesh.positions[i1 + 2]
    const cx = mesh.positions[i2]
    const cy = mesh.positions[i2 + 1]
    const cz = mesh.positions[i2 + 2]

    const ux = bx - ax
    const uy = by - ay
    const uz = bz - az
    const vx = cx - ax
    const vy = cy - ay
    const vz = cz - az
    let nx = uy * vz - uz * vy
    let ny = uz * vx - ux * vz
    let nz = ux * vy - uy * vx
    const len = Math.hypot(nx, ny, nz) || 1
    nx /= len
    ny /= len
    nz /= len

    const off = 84 + t * 50
    buf.writeFloatLE(nx, off)
    buf.writeFloatLE(ny, off + 4)
    buf.writeFloatLE(nz, off + 8)
    buf.writeFloatLE(ax, off + 12)
    buf.writeFloatLE(ay, off + 16)
    buf.writeFloatLE(az, off + 20)
    buf.writeFloatLE(bx, off + 24)
    buf.writeFloatLE(by, off + 28)
    buf.writeFloatLE(bz, off + 32)
    buf.writeFloatLE(cx, off + 36)
    buf.writeFloatLE(cy, off + 40)
    buf.writeFloatLE(cz, off + 44)
  }
  return buf
}

function encodeMeshToObj(mesh: SimpleTriangleMesh): string {
  const lines = [`# Opnexa Viewer OBJ Export: ${mesh.name}`]
  for (let i = 0; i + 2 < mesh.positions.length; i += 3) {
    lines.push(`v ${mesh.positions[i]} ${mesh.positions[i + 1]} ${mesh.positions[i + 2]}`)
  }
  for (let i = 0; i + 2 < mesh.indices.length; i += 3) {
    lines.push(`f ${mesh.indices[i] + 1} ${mesh.indices[i + 1] + 1} ${mesh.indices[i + 2] + 1}`)
  }
  return `${lines.join('\n')}\n`
}

function encodeMeshToPly(mesh: SimpleTriangleMesh): string {
  const vCount = Math.floor(mesh.positions.length / 3)
  const fCount = Math.floor(mesh.indices.length / 3)
  const lines = [
    'ply',
    'format ascii 1.0',
    `element vertex ${vCount}`,
    'property float x',
    'property float y',
    'property float z',
    `element face ${fCount}`,
    'property list uchar int vertex_indices',
    'end_header'
  ]
  for (let i = 0; i < vCount; i += 1) {
    lines.push(`${mesh.positions[i * 3]} ${mesh.positions[i * 3 + 1]} ${mesh.positions[i * 3 + 2]}`)
  }
  for (let i = 0; i < fCount; i += 1) {
    lines.push(`3 ${mesh.indices[i * 3]} ${mesh.indices[i * 3 + 1]} ${mesh.indices[i * 3 + 2]}`)
  }
  return `${lines.join('\n')}\n`
}

function encodeMeshToGlb(mesh: SimpleTriangleMesh): Buffer {
  const posArray = new Float32Array(mesh.positions)
  const idxArray = new Uint32Array(mesh.indices)
  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity
  for (let i = 0; i + 2 < posArray.length; i += 3) {
    minX = Math.min(minX, posArray[i])
    minY = Math.min(minY, posArray[i + 1])
    minZ = Math.min(minZ, posArray[i + 2])
    maxX = Math.max(maxX, posArray[i])
    maxY = Math.max(maxY, posArray[i + 1])
    maxZ = Math.max(maxZ, posArray[i + 2])
  }

  const posBuf = Buffer.from(posArray.buffer, posArray.byteOffset, posArray.byteLength)
  const idxBuf = Buffer.from(idxArray.buffer, idxArray.byteOffset, idxArray.byteLength)
  const binRaw = Buffer.concat([posBuf, idxBuf])
  const binPad = (4 - (binRaw.length % 4)) % 4
  const binBuf = binPad > 0 ? Buffer.concat([binRaw, Buffer.alloc(binPad, 0)]) : binRaw

  const gltf = {
    asset: { version: '2.0', generator: 'Opnexa Viewer' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: mesh.name }],
    meshes: [
      {
        name: mesh.name,
        primitives: [{ attributes: { POSITION: 0 }, indices: 1 }]
      }
    ],
    buffers: [{ byteLength: binBuf.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posBuf.length, target: 34962 },
      { buffer: 0, byteOffset: posBuf.length, byteLength: idxBuf.length, target: 34963 }
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: Math.floor(posArray.length / 3),
        type: 'VEC3',
        min: [minX, minY, minZ],
        max: [maxX, maxY, maxZ]
      },
      {
        bufferView: 1,
        componentType: 5125,
        count: idxArray.length,
        type: 'SCALAR'
      }
    ]
  }

  const jsonRaw = Buffer.from(JSON.stringify(gltf), 'utf8')
  const jsonPad = (4 - (jsonRaw.length % 4)) % 4
  const jsonBuf = jsonPad > 0 ? Buffer.concat([jsonRaw, Buffer.alloc(jsonPad, 0x20)]) : jsonRaw

  const totalLength = 12 + 8 + jsonBuf.length + 8 + binBuf.length
  const out = Buffer.alloc(totalLength)
  out.write('glTF', 0, 'ascii')
  out.writeUInt32LE(2, 4)
  out.writeUInt32LE(totalLength, 8)

  out.writeUInt32LE(jsonBuf.length, 12)
  out.write('JSON', 16, 'ascii')
  jsonBuf.copy(out, 20)

  const binHeaderOffset = 20 + jsonBuf.length
  out.writeUInt32LE(binBuf.length, binHeaderOffset)
  out.write('BIN\0', binHeaderOffset + 4, 'ascii')
  binBuf.copy(out, binHeaderOffset + 8)
  return out
}

function renderDxfToSvg(dxfText: string): string {
  const parser = new DxfParser()
  const parsed = parser.parseSync(dxfText)
  const entities = parsed?.entities ?? []
  if (entities.length === 0) throw new Error('DXF dosyasında çizilecek varlık bulunamadı.')

  const elements: string[] = []
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const track = (x: number, y: number): void => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    minX = Math.min(minX, x)
    minY = Math.min(minY, y)
    maxX = Math.max(maxX, x)
    maxY = Math.max(maxY, y)
  }

  for (const entity of entities.slice(0, 20_000)) {
    const rec = entity as unknown as Record<string, unknown>
    if (entity.type === 'LINE' && Array.isArray(rec.vertices) && rec.vertices.length >= 2) {
      const [a, b] = rec.vertices as Array<{ x: number; y: number }>
      track(a.x, -a.y)
      track(b.x, -b.y)
      elements.push(`<line x1="${a.x}" y1="${-a.y}" x2="${b.x}" y2="${-b.y}" />`)
    } else if (
      (entity.type === 'LWPOLYLINE' || entity.type === 'POLYLINE') &&
      Array.isArray(rec.vertices) &&
      rec.vertices.length >= 2
    ) {
      const pts = (rec.vertices as Array<{ x: number; y: number }>).map((v) => {
        track(v.x, -v.y)
        return `${v.x},${-v.y}`
      })
      elements.push(`<polyline points="${pts.join(' ')}" />`)
    } else if (entity.type === 'CIRCLE' && rec.center && typeof rec.radius === 'number') {
      const c = rec.center as { x: number; y: number }
      const r = rec.radius
      track(c.x - r, -c.y - r)
      track(c.x + r, -c.y + r)
      elements.push(`<circle cx="${c.x}" cy="${-c.y}" r="${r}" />`)
    }
  }

  if (!Number.isFinite(minX)) {
    minX = 0
    minY = 0
    maxX = 100
    maxY = 100
  }
  const w = Math.max(10, maxX - minX)
  const h = Math.max(10, maxY - minY)
  const pad = Math.max(w, h) * 0.08
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX - pad} ${minY - pad} ${w + pad * 2} ${h + pad * 2}" fill="none" stroke="#1d4ed8" stroke-width="${Math.max(w, h) * 0.005}">\n${elements.join('\n')}\n</svg>\n`
}

async function packSingleFileArchive(
  sourcePath: string,
  fileName: string,
  tempOutput: string,
  fmt: string
): Promise<void> {
  const fileStat = await stat(sourcePath)
  if (!fileStat.isFile() || fileStat.size > MAX_ARCHIVE_SINGLE_FILE_BYTES) {
    throw new RangeError('Arşivlemek için dosya 250 MB sınırını aşıyor.')
  }
  const safeName = basename(fileName).replace(/[\\/:*?"<>|\0]/g, '_') || 'file.bin'

  if (fmt === 'zip') {
    const data = new Uint8Array(await readFile(sourcePath))
    await writeFile(tempOutput, zipSync({ [safeName]: data }, { level: 6 }))
    return
  }
  if (fmt === 'tar.gz' || fmt === 'tgz' || fmt === 'tar') {
    const data = await readFile(sourcePath)
    const pack = tar.pack()
    const dest = createWriteStream(tempOutput)
    const pipeDone = fmt === 'tar' ? pipeline(pack, dest) : pipeline(pack, createGzip(), dest)
    await new Promise<void>((resolveEntry, rejectEntry) => {
      pack.entry({ name: safeName, size: data.length }, data, (err) => {
        if (err) rejectEntry(err)
        else resolveEntry()
      })
    })
    pack.finalize()
    await pipeDone
    return
  }
  if (fmt === '7z') {
    const binary = resolveArchiveBinaryPath(path7za)
    await runExecutable(binary, ['a', '-t7z', '-y', '--', tempOutput, sourcePath], {
      timeoutMs: 120_000,
      maxOutputBytes: 4 * 1024 * 1024
    })
    return
  }
  throw new TypeError(`Desteklenmeyen arşiv çıktı formatı: ${fmt}`)
}

async function isLikelyTextSource(file: FileInfo): Promise<boolean> {
  const ext = normalizeSourceExtension(file)
  if (KNOWN_TEXT_EXTENSIONS.has(ext) || file.detectionSource === 'content') return true
  if (file.size === 0 || file.size > 16 * 1024 * 1024) return false
  const handle = await open(file.path, 'r')
  try {
    const probeLen = Math.min(file.size, 4096)
    const buf = Buffer.allocUnsafe(probeLen)
    const { bytesRead } = await handle.read(buf, 0, probeLen, 0)
    return !buf.subarray(0, bytesRead).includes(0)
  } catch {
    return false
  } finally {
    await handle.close()
  }
}

function buildTextTargets(): ExportTargetOption[] {
  return [
    {
      targetFormat: 'txt',
      label: 'UTF-8 Düz Metin (.txt)',
      category: 'text',
      extensions: ['txt'],
      mimeType: 'text/plain',
      engine: 'builtin',
      lossless: true,
      description: 'Dosyayı temiz UTF-8 düz metin olarak kaydeder.'
    },
    {
      targetFormat: 'md',
      label: 'Markdown (.md)',
      category: 'document',
      extensions: ['md'],
      mimeType: 'text/markdown',
      engine: 'builtin',
      lossless: true,
      description: 'İçeriği kod bloğu veya Markdown olarak dışa aktarır.'
    },
    {
      targetFormat: 'html',
      label: 'HTML Belgesi (.html)',
      category: 'document',
      extensions: ['html'],
      mimeType: 'text/html',
      engine: 'builtin',
      lossless: true,
      description: 'Sözdizimini koruyan temiz HTML önizleme sayfası.'
    },
    {
      targetFormat: 'pdf',
      label: 'PDF Belgesi (.pdf)',
      category: 'document',
      extensions: ['pdf'],
      mimeType: 'application/pdf',
      engine: 'builtin',
      lossless: false,
      description: 'Metni gömülü Unicode yazı tipiyle çok sayfalı PDF yapar.'
    }
  ]
}

function buildUniversalArchiveTargets(): ExportTargetOption[] {
  return [
    {
      targetFormat: 'zip',
      label: 'ZIP ile Paketle (.zip)',
      category: 'archive',
      extensions: ['zip'],
      mimeType: 'application/zip',
      engine: 'builtin',
      lossless: true,
      description: 'Dosyayı sıkıştırılmış ZIP arşivine paketler.'
    },
    {
      targetFormat: 'tar.gz',
      label: 'TAR.GZ ile Paketle (.tar.gz)',
      category: 'archive',
      extensions: ['tar.gz', 'tgz'],
      mimeType: 'application/gzip',
      engine: 'builtin',
      lossless: true,
      description: 'Dosyayı gzip sıkıştırmalı TAR arşivine paketler.'
    },
    {
      targetFormat: '7z',
      label: '7z ile Paketle (.7z)',
      category: 'archive',
      extensions: ['7z'],
      mimeType: 'application/x-7z-compressed',
      engine: 'builtin',
      lossless: true,
      description: 'Dosyayı yüksek sıkıştırmalı 7-Zip arşivine paketler.'
    }
  ]
}

export const miscExporter: ExporterPlugin = {
  id: 'misc-exporter',

  getTargets(sourceFile: FileInfo): ExportTargetOption[] {
    const ext = normalizeSourceExtension(sourceFile)
    const targets: ExportTargetOption[] = []

    if (EBOOK_EXTENSIONS.has(ext)) {
      targets.push(
        {
          targetFormat: 'html',
          label: 'HTML E-Kitap (.html)',
          category: 'document',
          extensions: ['html'],
          mimeType: 'text/html',
          engine: 'builtin',
          lossless: true,
          description: 'Tüm bölümleri temiz tek HTML belgesinde birleştirir.'
        },
        {
          targetFormat: 'md',
          label: 'Markdown (.md)',
          category: 'document',
          extensions: ['md'],
          mimeType: 'text/markdown',
          engine: 'builtin',
          lossless: false,
          description: 'Bölüm başlıklarını ve metinlerini Markdown belgesine aktarır.'
        },
        {
          targetFormat: 'txt',
          label: 'Düz Metin (.txt)',
          category: 'text',
          extensions: ['txt'],
          mimeType: 'text/plain',
          engine: 'builtin',
          lossless: false,
          description: 'E-kitap metnini UTF-8 düz metin olarak çıkarır.'
        },
        {
          targetFormat: 'pdf',
          label: 'PDF Belgesi (.pdf)',
          category: 'document',
          extensions: ['pdf'],
          mimeType: 'application/pdf',
          engine: 'builtin',
          lossless: false,
          description: 'E-kitap metnini çok sayfalı Unicode PDF olarak kaydeder.'
        }
      )
    } else if (SUBTITLE_EXTENSIONS.has(ext)) {
      for (const [fmt, label, cat, mime] of [
        ['srt', 'SubRip Altyazı (.srt)', 'text', 'application/x-subrip'],
        ['vtt', 'WebVTT Altyazı (.vtt)', 'text', 'text/vtt'],
        ['txt', 'Düz Altyazı Metni (.txt)', 'text', 'text/plain'],
        ['csv', 'CSV Tablosu (.csv)', 'spreadsheet', 'text/csv'],
        ['json', 'JSON (.json)', 'data', 'application/json']
      ] as const) {
        if (fmt !== ext) {
          targets.push({
            targetFormat: fmt,
            label,
            category: cat,
            extensions: [fmt],
            mimeType: mime,
            engine: 'builtin',
            lossless: fmt === 'srt' || fmt === 'vtt' || fmt === 'json',
            description: 'Zaman kodlarını ve replik metinlerini koruyarak dönüştürür.'
          })
        }
      }
    } else if (PLAYLIST_EXTENSIONS.has(ext)) {
      for (const [fmt, label, cat, mime] of [
        ['m3u8', 'M3U8 Çalma Listesi (.m3u8)', 'data', 'application/vnd.apple.mpegurl'],
        ['pls', 'PLS Çalma Listesi (.pls)', 'data', 'audio/x-scpls'],
        ['xspf', 'XSPF XML Liste (.xspf)', 'data', 'application/xspf+xml'],
        ['json', 'JSON (.json)', 'data', 'application/json'],
        ['csv', 'CSV (.csv)', 'spreadsheet', 'text/csv'],
        ['txt', 'Düz Liste (.txt)', 'text', 'text/plain']
      ] as const) {
        if (fmt !== ext) {
          targets.push({
            targetFormat: fmt,
            label,
            category: cat,
            extensions: [fmt],
            mimeType: mime,
            engine: 'builtin',
            lossless: true,
            description: 'Parça başlığı, süre ve konum bilgilerini dönüştürür.'
          })
        }
      }
    } else if (PIM_EMAIL_EXTENSIONS.has(ext)) {
      for (const [fmt, label, cat, mime] of [
        ['json', 'JSON (.json)', 'data', 'application/json'],
        ['csv', 'CSV Tablo (.csv)', 'spreadsheet', 'text/csv'],
        ['txt', 'Düz Metin (.txt)', 'text', 'text/plain'],
        ['html', 'HTML Özet (.html)', 'document', 'text/html'],
        ['md', 'Markdown (.md)', 'document', 'text/markdown']
      ] as const) {
        targets.push({
          targetFormat: fmt,
          label,
          category: cat,
          extensions: [fmt],
          mimeType: mime,
          engine: 'builtin',
          lossless: fmt === 'json',
          description: 'Takvim/kişi/e-posta kayıtlarını temiz yapıda dışa aktarır.'
        })
      }
    } else if (CAD_3D_MESH_EXTENSIONS.has(ext)) {
      for (const [fmt, label, mime] of [
        ['stl', 'STL 3B Model (.stl)', 'model/stl'],
        ['obj', 'Wavefront OBJ (.obj)', 'model/obj'],
        ['ply', 'PLY 3B Ağ (.ply)', 'text/plain'],
        ['glb', 'Binary glTF 2.0 (.glb)', 'model/gltf-binary']
      ] as const) {
        if (fmt !== ext) {
          targets.push({
            targetFormat: fmt,
            label,
            category: '3d',
            extensions: [fmt],
            mimeType: mime,
            engine: 'builtin',
            lossless: false,
            description: '3B üçgen ağını köşe ve yüz verisiyle dönüştürür.'
          })
        }
      }
      targets.push({
        targetFormat: 'json',
        label: '3B Ağ JSON (.json)',
        category: 'data',
        extensions: ['json'],
        mimeType: 'application/json',
        engine: 'builtin',
        lossless: true,
        description: 'Köşe ve indeks verisini JSON olarak kaydeder.'
      })
    } else if (CAD_2D_EXTENSIONS.has(ext)) {
      targets.push(
        {
          targetFormat: 'svg',
          label: 'SVG Vektör Çizim (.svg)',
          category: 'image',
          extensions: ['svg'],
          mimeType: 'image/svg+xml',
          engine: 'builtin',
          lossless: true,
          description: '2B DXF çizgilerini, çoklu çizgileri ve çemberleri SVG vektörüne çevirir.'
        },
        {
          targetFormat: 'json',
          label: 'DXF Varlık JSON (.json)',
          category: 'data',
          extensions: ['json'],
          mimeType: 'application/json',
          engine: 'builtin',
          lossless: true,
          description: 'DXF katman ve varlık yapısını JSON olarak aktarır.'
        }
      )
    } else if (KNOWN_TEXT_EXTENSIONS.has(ext) || sourceFile.detectionSource === 'content') {
      for (const item of buildTextTargets()) {
        if (item.targetFormat !== ext) targets.push(item)
      }
    }

    // Her dosyaya son çare arşivleme + hex/base64 dökümü
    for (const arch of buildUniversalArchiveTargets()) {
      if (arch.targetFormat !== ext && !targets.some((t) => t.targetFormat === arch.targetFormat)) {
        targets.push(arch)
      }
    }
    if (targets.length <= 3) {
      targets.push(
        {
          targetFormat: 'hex.txt',
          label: 'Hex Dökümü (.hex.txt)',
          category: 'text',
          extensions: ['txt'],
          mimeType: 'text/plain',
          engine: 'builtin',
          lossless: true,
          description: 'Baytları ofset ve ASCII görünümüyle metin dosyasına döker.'
        },
        {
          targetFormat: 'base64.txt',
          label: 'Base64 Metni (.base64.txt)',
          category: 'text',
          extensions: ['txt'],
          mimeType: 'text/plain',
          engine: 'builtin',
          lossless: true,
          description: 'Dosya baytlarını Base64 kodlu metin olarak dışa aktarır.'
        }
      )
    }

    return targets
  },

  canConvert(sourceFile: FileInfo, targetFormat: string, runtime: ExporterRuntime): boolean {
    const fmt = targetFormat.toLowerCase()
    return this.getTargets(sourceFile, runtime).some((t) => t.targetFormat === fmt)
  },

  async convert(context: ExportExecutionContext): Promise<void> {
    const sourceExt = normalizeSourceExtension(context.sourceFile)
    const fmt = context.targetFormat.toLowerCase()

    await atomicConvertToFile(context.sourcePath, context.outputPath, fmt, async (tempPath) => {
      context.onProgress?.(20, 'Kaynak dosya işleniyor…')

      if (['zip', 'tar', 'tar.gz', 'tgz', '7z'].includes(fmt)) {
        await packSingleFileArchive(context.sourcePath, context.sourceFile.name, tempPath, fmt)
        context.onProgress?.(95)
        return
      }

      if (fmt === 'hex.txt' || fmt === 'base64.txt') {
        const info = await stat(context.sourcePath)
        if (!info.isFile() || info.size > MAX_FALLBACK_READ_BYTES) {
          throw new RangeError('Hex/Base64 dökümü 32 MB dosya sınırı ile sınırlıdır.')
        }
        const raw = await readFile(context.sourcePath)
        if (fmt === 'base64.txt') {
          await writeFile(tempPath, raw.toString('base64'), 'utf8')
        } else {
          const lines: string[] = []
          for (let off = 0; off < raw.length; off += 16) {
            const slice = raw.subarray(off, off + 16)
            const hex = Array.from(slice, (b) => b.toString(16).padStart(2, '0')).join(' ')
            const ascii = Array.from(slice, (b) =>
              b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'
            ).join('')
            lines.push(`${off.toString(16).padStart(8, '0')}  ${hex.padEnd(47, ' ')}  |${ascii}|`)
          }
          await writeFile(tempPath, `${lines.join('\n')}\n`, 'utf8')
        }
        context.onProgress?.(95)
        return
      }

      if (EBOOK_EXTENSIONS.has(sourceExt)) {
        if (sourceExt === 'chm') {
          const doc = await openChmFile(context.sourcePath)
          const sections: Array<{ title: string; html: string; text: string }> = []
          for (const entryPath of doc.pages.slice(0, 200)) {
            const page = await readChmPage(context.sourcePath, entryPath)
            sections.push({
              title: entryPath,
              html: page.html,
              text: page.plainText
            })
          }
          if (fmt === 'html') {
            const body = sections
              .map((s) => `<section><h2>${escapeHtmlText(s.title)}</h2>\n${s.html}</section>`)
              .join('\n')
            await writeFile(tempPath, wrapHtmlDocument(doc.title, body), 'utf8')
          } else {
            const plain = sections.map((s) => `# ${s.title}\n\n${s.text}`).join('\n\n')
            if (fmt === 'pdf') {
              await writeFile(
                tempPath,
                await renderTextToPdfBytes(doc.title, plain, context.warnings)
              )
            } else {
              await writeFile(tempPath, plain, 'utf8')
            }
          }
        } else {
          await mkdir(context.runtime.tempRoot, { recursive: true })
          const cacheDir = await mkdtemp(join(context.runtime.tempRoot, 'ebook-export-'))
          try {
            const book = await openEbookFile(context.sourcePath, new ConversionCache(cacheDir))
            if (book.kind !== 'ebook') throw new Error('Çizgi roman arşivi metne aktarılamaz.')
            if (fmt === 'html') {
              const body = book.chapters
                .map((ch) => `<section><h2>${escapeHtmlText(ch.title)}</h2>\n${ch.html}</section>`)
                .join('\n')
              await writeFile(tempPath, wrapHtmlDocument(book.title, body), 'utf8')
            } else {
              const plain = book.chapters
                .map((ch) => `# ${ch.title}\n\n${stripHtmlTagsToText(ch.html)}`)
                .join('\n\n')
              if (fmt === 'pdf') {
                await writeFile(
                  tempPath,
                  await renderTextToPdfBytes(book.title, plain, context.warnings)
                )
              } else {
                await writeFile(tempPath, plain, 'utf8')
              }
            }
          } finally {
            await rm(cacheDir, { recursive: true, force: true }).catch(() => {})
          }
        }
        context.onProgress?.(95)
        return
      }

      if (SUBTITLE_EXTENSIONS.has(sourceExt)) {
        const text = decodeText(await readFile(context.sourcePath)).text
        const doc = parseSubtitleText(text, sourceExt)
        const rows = doc.subKind !== 'email' ? (doc.table?.rows ?? []) : []
        if (fmt === 'srt') {
          const out = rows
            .map(
              ([idx, start, end, body]) =>
                `${idx}\n${normalizeSubtitleTime(start, false)} --> ${normalizeSubtitleTime(end, false)}\n${body}\n`
            )
            .join('\n')
          await writeFile(tempPath, out, 'utf8')
        } else if (fmt === 'vtt') {
          const out = `WEBVTT\n\n${rows
            .map(
              ([idx, start, end, body]) =>
                `${idx}\n${normalizeSubtitleTime(start, true)} --> ${normalizeSubtitleTime(end, true)}\n${body}\n`
            )
            .join('\n')}`
          await writeFile(tempPath, out, 'utf8')
        } else if (fmt === 'json') {
          await writeFile(
            tempPath,
            `${JSON.stringify(
              rows.map(([index, start, end, line]) => ({
                index: Number(index),
                start,
                end,
                text: line
              })),
              null,
              2
            )}\n`,
            'utf8'
          )
        } else if (fmt === 'csv') {
          const ws = XLSX.utils.aoa_to_sheet([['Sıra', 'Başlangıç', 'Bitiş', 'Metin'], ...rows])
          await writeFile(tempPath, XLSX.utils.sheet_to_csv(ws), 'utf8')
        } else {
          await writeFile(
            tempPath,
            `${rows.map((r) => `[${r[1]} -> ${r[2]}] ${r[3]}`).join('\n')}\n`,
            'utf8'
          )
        }
        context.onProgress?.(95)
        return
      }

      if (PLAYLIST_EXTENSIONS.has(sourceExt)) {
        const text = decodeText(await readFile(context.sourcePath)).text
        const doc = parsePlaylistText(text, sourceExt)
        const rows = doc.subKind !== 'email' ? (doc.table?.rows ?? []) : []
        if (fmt === 'm3u8') {
          const lines = ['#EXTM3U']
          for (const [title, dur, loc] of rows) {
            const sec = Number.parseInt(dur, 10)
            lines.push(`#EXTINF:${Number.isFinite(sec) ? sec : -1},${title}`, loc)
          }
          await writeFile(tempPath, `${lines.join('\n')}\n`, 'utf8')
        } else if (fmt === 'pls') {
          const lines = ['[playlist]', `NumberOfEntries=${rows.length}`]
          rows.forEach(([title, dur, loc], idx) => {
            const n = idx + 1
            const sec = Number.parseInt(dur, 10)
            lines.push(
              `File${n}=${loc}`,
              `Title${n}=${title}`,
              `Length${n}=${Number.isFinite(sec) ? sec : -1}`
            )
          })
          lines.push('Version=2')
          await writeFile(tempPath, `${lines.join('\n')}\n`, 'utf8')
        } else if (fmt === 'xspf') {
          const tracks = rows
            .map(
              ([title, , loc]) =>
                `<track><title>${escapeHtmlText(title)}</title><location>${escapeHtmlText(loc)}</location></track>`
            )
            .join('\n  ')
          await writeFile(
            tempPath,
            `<?xml version="1.0" encoding="UTF-8"?>\n<playlist version="1" xmlns="http://xspf.org/ns/0/">\n<trackList>\n  ${tracks}\n</trackList>\n</playlist>\n`,
            'utf8'
          )
        } else if (fmt === 'json') {
          await writeFile(
            tempPath,
            `${JSON.stringify(
              rows.map(([title, duration, location]) => ({ title, duration, location })),
              null,
              2
            )}\n`,
            'utf8'
          )
        } else if (fmt === 'csv') {
          const ws = XLSX.utils.aoa_to_sheet([['Başlık', 'Süre', 'Konum'], ...rows])
          await writeFile(tempPath, XLSX.utils.sheet_to_csv(ws), 'utf8')
        } else {
          await writeFile(
            tempPath,
            `${rows.map(([t, d, l]) => `${t} (${d}) -> ${l}`).join('\n')}\n`,
            'utf8'
          )
        }
        context.onProgress?.(95)
        return
      }

      if (PIM_EMAIL_EXTENSIONS.has(sourceExt)) {
        const doc = await openLegacyFormatFile(context.sourcePath)
        if (!doc) throw new Error('Kayıt dosyası çözümlenemedi.')
        if (fmt === 'json') {
          await writeFile(tempPath, `${JSON.stringify(doc, null, 2)}\n`, 'utf8')
        } else if (doc.subKind === 'email') {
          if (fmt === 'csv') {
            const ws = XLSX.utils.aoa_to_sheet([
              ['Alan', 'Değer'],
              ...doc.headers.map((h) => [h.key, h.value]),
              ['İçerik', doc.textBody ?? stripHtmlTagsToText(doc.htmlBody ?? '')]
            ])
            await writeFile(tempPath, XLSX.utils.sheet_to_csv(ws), 'utf8')
          } else if (fmt === 'html') {
            const headerHtml = doc.headers
              .map((h) => `<dt>${escapeHtmlText(h.key)}</dt><dd>${escapeHtmlText(h.value)}</dd>`)
              .join('')
            const body = doc.htmlBody ?? `<pre>${escapeHtmlText(doc.textBody ?? '')}</pre>`
            await writeFile(
              tempPath,
              wrapHtmlDocument(doc.title, `<dl>${headerHtml}</dl>${body}`),
              'utf8'
            )
          } else {
            const lines = [
              `# ${doc.title}`,
              ...doc.headers.map((h) => `${h.key}: ${h.value}`),
              '',
              doc.textBody ?? stripHtmlTagsToText(doc.htmlBody ?? '')
            ]
            await writeFile(tempPath, `${lines.join('\n')}\n`, 'utf8')
          }
        } else if (fmt === 'csv' && doc.table) {
          const ws = XLSX.utils.aoa_to_sheet([doc.table.columns, ...doc.table.rows])
          await writeFile(tempPath, XLSX.utils.sheet_to_csv(ws), 'utf8')
        } else if (fmt === 'html') {
          const summaryHtml = doc.summary
            .map((s) => `<dt>${escapeHtmlText(s.key)}</dt><dd>${escapeHtmlText(s.value)}</dd>`)
            .join('')
          const tableHtml = doc.table
            ? XLSX.utils.sheet_to_html(
                XLSX.utils.aoa_to_sheet([doc.table.columns, ...doc.table.rows])
              )
            : ''
          await writeFile(
            tempPath,
            wrapHtmlDocument(doc.title, `<dl>${summaryHtml}</dl>${tableHtml}`),
            'utf8'
          )
        } else {
          const lines = [
            `# ${doc.title}`,
            ...doc.summary.map((s) => `${s.key}: ${s.value}`),
            ...(doc.table
              ? ['', doc.table.columns.join('\t'), ...doc.table.rows.map((r) => r.join('\t'))]
              : [])
          ]
          await writeFile(tempPath, `${lines.join('\n')}\n`, 'utf8')
        }
        context.onProgress?.(95)
        return
      }

      if (CAD_3D_MESH_EXTENSIONS.has(sourceExt)) {
        let mesh: SimpleTriangleMesh
        if (['step', 'stp', 'iges', 'igs', 'brep'].includes(sourceExt)) {
          const cad = await tessellateCadFile(context.sourcePath)
          mesh = mergeCadMesh(cad, context.sourceFile.name)
        } else if (sourceExt === 'stl') {
          mesh = parseStlMesh(await readFile(context.sourcePath), context.sourceFile.name)
        } else if (sourceExt === 'obj') {
          mesh = parseObjMesh(await readFile(context.sourcePath), context.sourceFile.name)
        } else {
          mesh = parsePlyMesh(await readFile(context.sourcePath), context.sourceFile.name)
        }

        if (fmt === 'stl') await writeFile(tempPath, encodeMeshToBinaryStl(mesh))
        else if (fmt === 'obj') await writeFile(tempPath, encodeMeshToObj(mesh), 'utf8')
        else if (fmt === 'ply') await writeFile(tempPath, encodeMeshToPly(mesh), 'utf8')
        else if (fmt === 'glb') await writeFile(tempPath, encodeMeshToGlb(mesh))
        else if (fmt === 'json') await writeFile(tempPath, `${JSON.stringify(mesh)}\n`, 'utf8')
        else throw new TypeError(`Desteklenmeyen 3B çıktı formatı: ${fmt}`)
        context.onProgress?.(95)
        return
      }

      if (CAD_2D_EXTENSIONS.has(sourceExt)) {
        const dxfText = decodeText(await readFile(context.sourcePath)).text
        if (fmt === 'svg') {
          await writeFile(tempPath, renderDxfToSvg(dxfText), 'utf8')
        } else {
          const parsed = new DxfParser().parseSync(dxfText)
          await writeFile(tempPath, `${JSON.stringify(parsed ?? {}, null, 2)}\n`, 'utf8')
        }
        context.onProgress?.(95)
        return
      }

      if (await isLikelyTextSource(context.sourceFile)) {
        const text = decodeText(await readFile(context.sourcePath)).text
        if (fmt === 'txt') {
          await writeFile(tempPath, text, 'utf8')
        } else if (fmt === 'md') {
          await writeFile(
            tempPath,
            `# ${context.sourceFile.name}\n\n\`\`\`${sourceExt || 'text'}\n${text}\n\`\`\`\n`,
            'utf8'
          )
        } else if (fmt === 'html') {
          await writeFile(
            tempPath,
            wrapHtmlDocument(
              context.sourceFile.name,
              `<h1>${escapeHtmlText(context.sourceFile.name)}</h1><pre>${escapeHtmlText(text)}</pre>`
            ),
            'utf8'
          )
        } else if (fmt === 'pdf') {
          await writeFile(
            tempPath,
            await renderTextToPdfBytes(context.sourceFile.name, text, context.warnings)
          )
        } else {
          throw new TypeError(`Desteklenmeyen metin hedef formatı: ${fmt}`)
        }
        context.onProgress?.(95)
        return
      }

      throw new TypeError(`Bu kaynak ve hedef çifti dönüştürülemedi: ${sourceExt} -> ${fmt}`)
    })
  }
}
