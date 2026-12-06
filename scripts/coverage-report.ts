import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { FileInfo, Viewer } from '../src/shared/types'

export type ViewerLookup = (file: FileInfo) => Viewer | null

async function loadDefaultGetViewer(): Promise<ViewerLookup> {
  const registryModulePath = ['..', 'src', 'renderer', 'src', 'viewers', 'registry'].join('/')
  const importDynamic = (modulePath: string): Promise<{ getViewer: ViewerLookup }> =>
    import(modulePath) as Promise<{ getViewer: ViewerLookup }>
  const loaded = await importDynamic(registryModulePath)
  return loaded.getViewer
}

export type CoverageTier = 'Tam' | 'Kısmi' | 'Sadece Analiz'

export interface ReferenceExtensionSpec {
  category: string
  extensions: string[]
}

export interface CoverageRow {
  extension: string
  category: string
  viewerId: string
  viewerName: string
  tier: CoverageTier
  note: string
}

export interface CoverageSummary {
  total: number
  fullCount: number
  partialCount: number
  analysisOnlyCount: number
  rows: CoverageRow[]
}

export const COVERAGE_REFERENCE_CATEGORIES: ReferenceExtensionSpec[] = [
  {
    category: 'Metin & Kod',
    extensions: [
      'txt',
      'md',
      'markdown',
      'html',
      'htm',
      'css',
      'scss',
      'sass',
      'less',
      'js',
      'mjs',
      'cjs',
      'jsx',
      'ts',
      'mts',
      'cts',
      'tsx',
      'json',
      'jsonc',
      'json5',
      'jsonl',
      'ndjson',
      'xml',
      'xsd',
      'xsl',
      'xslt',
      'yaml',
      'yml',
      'toml',
      'ini',
      'cfg',
      'conf',
      'env',
      'properties',
      'csv',
      'tsv',
      'log',
      'diff',
      'patch',
      'sql',
      'py',
      'pyw',
      'ipynb',
      'rb',
      'php',
      'java',
      'kt',
      'kts',
      'scala',
      'go',
      'rs',
      'c',
      'h',
      'cpp',
      'hpp',
      'cc',
      'hh',
      'cs',
      'fs',
      'swift',
      'm',
      'mm',
      'r',
      'lua',
      'pl',
      'pm',
      'sh',
      'bash',
      'zsh',
      'fish',
      'ps1',
      'psm1',
      'bat',
      'cmd',
      'vbs',
      'awk',
      'sed',
      'vim',
      'dart',
      'ex',
      'exs',
      'erl',
      'hrl',
      'hs',
      'clj',
      'cljs',
      'elm',
      'zig',
      'nim',
      'v',
      'sv',
      'vhd',
      'vhdl',
      'asm',
      's',
      'graphql',
      'gql',
      'proto',
      'tf',
      'tfvars',
      'hcl',
      'dockerfile',
      'makefile',
      'cmake',
      'gradle',
      'rst',
      'adoc',
      'tex',
      'bib',
      'reg'
    ]
  },
  {
    category: 'Belge & Ofis',
    extensions: [
      'pdf',
      'docx',
      'docm',
      'dotx',
      'xlsx',
      'xlsm',
      'xlsb',
      'pptx',
      'pptm',
      'doc',
      'dot',
      'xls',
      'xlt',
      'ppt',
      'pps',
      'odt',
      'ods',
      'odp',
      'odg',
      'rtf',
      'wps',
      'pages',
      'numbers',
      'key',
      'one',
      'pub',
      'vsdx',
      'vsd',
      'oxps',
      'xps'
    ]
  },
  {
    category: 'Görsel & RAW',
    extensions: [
      'png',
      'jpg',
      'jpeg',
      'jpe',
      'jfif',
      'gif',
      'webp',
      'bmp',
      'ico',
      'cur',
      'avif',
      'heic',
      'heif',
      'tif',
      'tiff',
      'tga',
      'psd',
      'psb',
      'xcf',
      'exr',
      'hdr',
      'dds',
      'cr2',
      'cr3',
      'nef',
      'nrw',
      'arw',
      'srf',
      'sr2',
      'dng',
      'orf',
      'rw2',
      'raf',
      'pef',
      'x3f',
      'raw',
      'jp2',
      'jxl',
      'qoi',
      'pcx',
      'pbm',
      'pgm',
      'ppm',
      'xbm',
      'wbmp'
    ]
  },
  {
    category: 'Vektör & Baskı',
    extensions: [
      'svg',
      'svgz',
      'eps',
      'ps',
      'ai',
      'cdr',
      'wmf',
      'emf',
      'sketch',
      'fig',
      'xd',
      'indd'
    ]
  },
  {
    category: 'Ses & Video',
    extensions: [
      'mp3',
      'wav',
      'flac',
      'ogg',
      'oga',
      'opus',
      'm4a',
      'aac',
      'wma',
      'aiff',
      'aif',
      'amr',
      'mid',
      'midi',
      'mp4',
      'm4v',
      'webm',
      'mkv',
      'mov',
      'avi',
      'wmv',
      'flv',
      'ts',
      'm2ts',
      'mts',
      '3gp',
      '3g2',
      'ogv',
      'vob',
      'rmvb',
      'asf'
    ]
  },
  {
    category: 'Arşiv & Disk İmajı',
    extensions: [
      'zip',
      '7z',
      'rar',
      'tar',
      'gz',
      'tgz',
      'bz2',
      'tbz2',
      'xz',
      'txz',
      'zst',
      'lz4',
      'cab',
      'arj',
      'lzh',
      'iso',
      'img',
      'vhd',
      'vhdx',
      'vmdk',
      'vdi',
      'qcow2',
      'dmg',
      'udf',
      'nrg',
      'bin',
      'cue'
    ]
  },
  {
    category: '3B Model & CAD',
    extensions: [
      'obj',
      'stl',
      'gltf',
      'glb',
      'ply',
      'fbx',
      'dae',
      '3ds',
      '3mf',
      'amf',
      'dxf',
      'dwg',
      'step',
      'stp',
      'iges',
      'igs',
      'brep',
      'brp',
      'blend',
      'max',
      'c4d',
      'ma',
      'mb',
      'usd',
      'usdz'
    ]
  },
  {
    category: 'Veritabanı & GIS',
    extensions: [
      'sqlite',
      'sqlite3',
      'db',
      'db3',
      'mdb',
      'accdb',
      'dbf',
      'parquet',
      'geojson',
      'kml',
      'kmz',
      'gpx',
      'shp',
      'gpkg',
      'mbtiles'
    ]
  },
  {
    category: 'E-Kitap & Font',
    extensions: [
      'epub',
      'mobi',
      'azw3',
      'azw',
      'kf8',
      'fb2',
      'cbz',
      'cbr',
      'djvu',
      'chm',
      'ttf',
      'otf',
      'woff',
      'woff2',
      'eot'
    ]
  },
  {
    category: 'Çalıştırılabilir & Sistem',
    extensions: [
      'exe',
      'dll',
      'sys',
      'ocx',
      'scr',
      'msi',
      'msix',
      'appx',
      'elf',
      'so',
      'o',
      'a',
      'dylib',
      'class',
      'jar',
      'war',
      'wasm',
      'apk',
      'dex',
      'deb',
      'rpm',
      'lnk',
      'url',
      'desktop',
      'plist',
      'cer',
      'crt',
      'pem',
      'der',
      'p12',
      'pfx',
      'csr',
      'evtx',
      'dmp',
      'pdb'
    ]
  },
  {
    category: 'Bilimsel & Veri',
    extensions: [
      'h5',
      'hdf5',
      'hdf',
      'nc',
      'cdf',
      'fits',
      'fit',
      'fts',
      'npy',
      'npz',
      'pkl',
      'pickle',
      'feather',
      'arrow',
      'mat',
      'rds',
      'rdata',
      'sav',
      'dta',
      'dicom',
      'dcm'
    ]
  },
  {
    category: 'E-posta / Ağ / Medya Yardımcıları',
    extensions: [
      'eml',
      'msg',
      'mbox',
      'pst',
      'ost',
      'ics',
      'vcf',
      'torrent',
      'har',
      'pcap',
      'pcapng',
      'srt',
      'vtt',
      'ass',
      'ssa',
      'sub',
      'm3u',
      'm3u8',
      'pls',
      'xspf'
    ]
  }
]

const OPTIONAL_OR_PARTIAL_HINTS: Record<string, { tier: CoverageTier; note: string }> = {
  // Ghostscript isteğe bağlı bileşeni
  eps: { tier: 'Kısmi', note: 'Ghostscript isteğe bağlı bileşeni ile PDF önizleme + Hex analizi' },
  ps: { tier: 'Kısmi', note: 'Ghostscript isteğe bağlı bileşeni ile PDF önizleme + Hex analizi' },
  ai: {
    tier: 'Kısmi',
    note: 'PDF uyumlu AI dosyaları yerleşik PdfViewer; PostScript AI için Ghostscript bileşeni'
  },
  // LibreOffice isteğe bağlı bileşeni / RTF hafif çıkarım
  doc: {
    tier: 'Kısmi',
    note: 'LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback'
  },
  dot: {
    tier: 'Kısmi',
    note: 'LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback'
  },
  xls: { tier: 'Kısmi', note: 'SheetJS / LibreOffice isteğe bağlı bileşeni ile önizleme' },
  xlt: { tier: 'Kısmi', note: 'SheetJS / LibreOffice isteğe bağlı bileşeni ile önizleme' },
  ppt: {
    tier: 'Kısmi',
    note: 'LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback'
  },
  pps: {
    tier: 'Kısmi',
    note: 'LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback'
  },
  odt: {
    tier: 'Kısmi',
    note: 'LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback'
  },
  ods: { tier: 'Kısmi', note: 'SheetJS / LibreOffice isteğe bağlı bileşeni ile önizleme' },
  odp: {
    tier: 'Kısmi',
    note: 'LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback'
  },
  odg: {
    tier: 'Kısmi',
    note: 'LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback'
  },
  wps: {
    tier: 'Kısmi',
    note: 'LibreOffice isteğe bağlı bileşeni ile PDF dönüştürme + Hex fallback'
  },
  pages: {
    tier: 'Kısmi',
    note: 'LibreOffice isteğe bağlı bileşeni ile dönüştürme denemesi + Hex fallback'
  },
  key: {
    tier: 'Kısmi',
    note: 'LibreOffice isteğe bağlı bileşeni ile dönüştürme denemesi + Hex fallback'
  },
  numbers: {
    tier: 'Kısmi',
    note: 'LibreOffice isteğe bağlı bileşeni ile dönüştürme denemesi + Hex fallback'
  },
  vsd: { tier: 'Kısmi', note: 'LibreOffice isteğe bağlı bileşeni ile dönüştürme + Hex fallback' },
  pub: { tier: 'Kısmi', note: 'LibreOffice isteğe bağlı bileşeni ile dönüştürme + Hex fallback' },
  rtf: {
    tier: 'Kısmi',
    note: 'Yerleşik hafif RTF metin çıkarımı; tam sayfa düzeni için LibreOffice'
  },
  // ImageMagick isteğe bağlı bileşeni / gömülü önizleme
  tif: { tier: 'Kısmi', note: 'ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme' },
  tiff: { tier: 'Kısmi', note: 'ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme' },
  jxl: { tier: 'Kısmi', note: 'ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme' },
  jp2: { tier: 'Kısmi', note: 'ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme' },
  pcx: { tier: 'Kısmi', note: 'ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme' },
  wbmp: { tier: 'Kısmi', note: 'ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme' },
  xbm: { tier: 'Kısmi', note: 'ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme' },
  heic: { tier: 'Kısmi', note: 'ImageMagick isteğe bağlı bileşeni veya gömülü EXIF önizleme' },
  heif: { tier: 'Kısmi', note: 'ImageMagick isteğe bağlı bileşeni veya gömülü EXIF önizleme' },
  tga: { tier: 'Kısmi', note: 'ImageMagick isteğe bağlı bileşeni ile PNG dönüştürme' },
  psd: { tier: 'Kısmi', note: 'ImageMagick isteğe bağlı bileşeni ile birleşik katman önizleme' },
  psb: { tier: 'Kısmi', note: 'ImageMagick isteğe bağlı bileşeni ile önizleme' },
  xcf: { tier: 'Kısmi', note: 'ImageMagick isteğe bağlı bileşeni ile önizleme' },
  exr: { tier: 'Kısmi', note: 'ImageMagick isteğe bağlı bileşeni ile önizleme' },
  hdr: { tier: 'Kısmi', note: 'ImageMagick isteğe bağlı bileşeni ile önizleme' },
  dds: { tier: 'Kısmi', note: 'ImageMagick isteğe bağlı bileşeni ile önizleme' },
  cr2: { tier: 'Kısmi', note: 'Gömülü JPEG önizleme + ImageMagick RAW dönüştürme' },
  cr3: { tier: 'Kısmi', note: 'Gömülü JPEG önizleme + ImageMagick RAW dönüştürme' },
  nef: { tier: 'Kısmi', note: 'Gömülü JPEG önizleme + ImageMagick RAW dönüştürme' },
  nrw: { tier: 'Kısmi', note: 'Gömülü JPEG önizleme + ImageMagick RAW dönüştürme' },
  arw: { tier: 'Kısmi', note: 'Gömülü JPEG önizleme + ImageMagick RAW dönüştürme' },
  srf: { tier: 'Kısmi', note: 'Gömülü JPEG önizleme + ImageMagick RAW dönüştürme' },
  sr2: { tier: 'Kısmi', note: 'Gömülü JPEG önizleme + ImageMagick RAW dönüştürme' },
  dng: { tier: 'Kısmi', note: 'Gömülü JPEG önizleme + ImageMagick RAW dönüştürme' },
  orf: { tier: 'Kısmi', note: 'Gömülü JPEG önizleme + ImageMagick RAW dönüştürme' },
  rw2: { tier: 'Kısmi', note: 'Gömülü JPEG önizleme + ImageMagick RAW dönüştürme' },
  raf: { tier: 'Kısmi', note: 'Gömülü JPEG önizleme + ImageMagick RAW dönüştürme' },
  pef: { tier: 'Kısmi', note: 'Gömülü JPEG önizleme + ImageMagick RAW dönüştürme' },
  // CAD & veri formatları (yalnızca başlık/metadata/şema önizleme)
  dwg: {
    tier: 'Kısmi',
    note: 'Sürüm başlığı, ExifTool metadata ve gömülü küçük resim (tam CAD yok)'
  },
  step: { tier: 'Kısmi', note: 'STEP metin başlığı ve varlık istatistiği (3B B-Rep render yok)' },
  stp: { tier: 'Kısmi', note: 'STEP metin başlığı ve varlık istatistiği (3B B-Rep render yok)' },
  iges: { tier: 'Kısmi', note: 'IGES başlık/bölüm özeti (3B B-Rep render yok)' },
  igs: { tier: 'Kısmi', note: 'IGES başlık/bölüm özeti (3B B-Rep render yok)' },
  brep: { tier: 'Kısmi', note: 'BREP metin başlığı özeti (3B B-Rep render yok)' },
  pkl: { tier: 'Kısmi', note: 'Güvenli opcode analizi (kod çalıştırmadan şema inceleme)' },
  pickle: { tier: 'Kısmi', note: 'Güvenli opcode analizi (kod çalıştırmadan şema inceleme)' },
  feather: { tier: 'Kısmi', note: 'Arrow/Feather şema ve ayak bilgisi inceleme' },
  arrow: { tier: 'Kısmi', note: 'Arrow şema ve ayak bilgisi inceleme' },
  // Ses/video ffmpeg gerektirebilenler
  mkv: { tier: 'Kısmi', note: 'Codec uyumluluğuna göre doğrudan veya ffmpeg HLS akışı' },
  avi: { tier: 'Kısmi', note: 'ffmpeg ile uyumlu akışa aktarım' },
  wmv: { tier: 'Kısmi', note: 'ffmpeg ile uyumlu akışa aktarım' },
  flv: { tier: 'Kısmi', note: 'ffmpeg ile uyumlu akışa aktarım' },
  '3g2': { tier: 'Kısmi', note: 'ffmpeg ile uyumlu akışa aktarım' },
  vob: { tier: 'Kısmi', note: 'ffmpeg ile uyumlu akışa aktarım' },
  asf: { tier: 'Kısmi', note: 'ffmpeg ile uyumlu akışa aktarım' },
  // Sıkıştırılmış arşiv varyantları (7-Zip ile listeleme)
  gz: { tier: 'Kısmi', note: '7-Zip ile sıkıştırılmış tekil girdi listeleme' },
  bz2: { tier: 'Kısmi', note: '7-Zip ile sıkıştırılmış tekil girdi listeleme' },
  tbz2: { tier: 'Kısmi', note: '7-Zip ile tar.bz2 kapsayıcı listeleme' },
  xz: { tier: 'Kısmi', note: '7-Zip ile sıkıştırılmış tekil girdi listeleme' },
  txz: { tier: 'Kısmi', note: '7-Zip ile tar.xz kapsayıcı listeleme' },
  zst: { tier: 'Kısmi', note: '7-Zip ile zstd içerik listeleme' },
  lz4: { tier: 'Kısmi', note: '7-Zip / standart akış listeleme' },
  arj: { tier: 'Kısmi', note: '7-Zip ile ARJ arşiv listeleme' },
  lzh: { tier: 'Kısmi', note: '7-Zip ile LZH arşiv listeleme' },
  // Ağır/ikili dosya sistemleri & kısmi e-posta
  msg: { tier: 'Kısmi', note: 'OLE/CFB başlık ve gövde ayrıştırma' },
  mbox: { tier: 'Kısmi', note: 'MBOX ileti sınırları ve başlık/özet tablosu' },
  qcow2: { tier: 'Kısmi', note: 'QCOW2 başlık ve sanal boyut analizi' },
  vmdk: { tier: 'Kısmi', note: 'VMDK tanımlayıcı/başlık analizi' },
  vdi: { tier: 'Kısmi', note: 'VDI başlık ve UUID analizi' },
  vhd: { tier: 'Kısmi', note: 'VHD altbilgi/başlık analizi' },
  vhdx: { tier: 'Kısmi', note: 'VHDX başlık ve bölge analizi' },
  dmg: { tier: 'Kısmi', note: '7-Zip ile içerik listeleme' }
}

function classifyExtension(
  extension: string,
  viewerId: string,
  viewerName: string
): { tier: CoverageTier; note: string } {
  if (viewerId === 'hex' || viewerId === 'none') {
    return {
      tier: 'Sadece Analiz',
      note: 'Hex dökümü, strings çıkarımı, entropi ve magic/ExifTool kimlik analizi'
    }
  }

  const hint = OPTIONAL_OR_PARTIAL_HINTS[extension]
  if (hint) {
    return hint
  }

  return {
    tier: 'Tam',
    note: `${viewerName} eklentisi ile doğrudan görüntüleme`
  }
}

export async function buildCoverageSummary(lookupViewer?: ViewerLookup): Promise<CoverageSummary> {
  const getViewer = lookupViewer ?? (await loadDefaultGetViewer())
  const seen = new Set<string>()
  const rows: CoverageRow[] = []

  for (const spec of COVERAGE_REFERENCE_CATEGORIES) {
    for (const rawExt of spec.extensions) {
      const extension = rawExt.toLowerCase()
      if (seen.has(extension)) {
        continue
      }
      seen.add(extension)

      const mockFile: FileInfo = {
        path: `C:\\samples\\sample.${extension}`,
        name: `sample.${extension}`,
        extension,
        size: 1024,
        detectionSource: 'extension',
        ...(extension === 'geojson' ? { geoJsonFeatureCollection: true } : {})
      }

      const viewer = getViewer(mockFile)
      const viewerId = viewer?.id ?? 'none'
      const viewerName = viewer?.displayName ?? 'Yok'
      const classified = classifyExtension(extension, viewerId, viewerName)

      rows.push({
        extension,
        category: spec.category,
        viewerId,
        viewerName,
        tier: classified.tier,
        note: classified.note
      })
    }
  }

  const fullCount = rows.filter((row) => row.tier === 'Tam').length
  const partialCount = rows.filter((row) => row.tier === 'Kısmi').length
  const analysisOnlyCount = rows.filter((row) => row.tier === 'Sadece Analiz').length

  return {
    total: rows.length,
    fullCount,
    partialCount,
    analysisOnlyCount,
    rows
  }
}

export function renderCoverageMarkdown(summary: CoverageSummary): string {
  const pct = (count: number): string => ((count / summary.total) * 100).toFixed(1)
  const lines: string[] = [
    '# Format Kapsam Matrisi (`FORMAT_COVERAGE.md`)',
    '',
    'Bu belge `npm run coverage:report` (`scripts/coverage-report.ts`) tarafından görüntüleyici kayıt defteri (`src/renderer/src/viewers/registry.ts`) taranarak otomatik üretilir.',
    '',
    '## Özet',
    '',
    '| Kapsam Düzeyi | Uzantı Sayısı | Oran | Açıklama |',
    '| --- | ---: | ---: | --- |',
    `| **Tam** | ${summary.fullCount} | %${pct(summary.fullCount)} | Yerleşik özel görüntüleyici ile doğrudan açılır |`,
    `| **Kısmi** | ${summary.partialCount} | %${pct(summary.partialCount)} | Başlık/metadata önizleme veya isteğe bağlı bileşen (LibreOffice, ImageMagick, Ghostscript, ffmpeg) ile açılır |`,
    `| **Sadece Analiz** | ${summary.analysisOnlyCount} | %${pct(summary.analysisOnlyCount)} | Özel görüntüleyici yok; HexViewer + strings + entropi + ExifTool/magic incelemesine düşer |`,
    `| **Toplam Referans Uzantı** | **${summary.total}** | **%100.0** | 12 kategori üzerinden taranan yaygın uzantılar |`,
    '',
    '## Kategori Özeti',
    '',
    '| Kategori | Toplam | Tam | Kısmi | Sadece Analiz |',
    '| --- | ---: | ---: | ---: | ---: |'
  ]

  for (const spec of COVERAGE_REFERENCE_CATEGORIES) {
    const categoryRows = summary.rows.filter((row) => row.category === spec.category)
    const full = categoryRows.filter((row) => row.tier === 'Tam').length
    const partial = categoryRows.filter((row) => row.tier === 'Kısmi').length
    const analysis = categoryRows.filter((row) => row.tier === 'Sadece Analiz').length
    lines.push(`| ${spec.category} | ${categoryRows.length} | ${full} | ${partial} | ${analysis} |`)
  }

  lines.push('', '## Yalnızca Hex / Analiz Seviyesinde Kalan Yaygın Uzantılar', '')
  const hexOnly = summary.rows.filter((row) => row.tier === 'Sadece Analiz')
  for (const row of hexOnly) {
    lines.push(`- \`.${row.extension}\` (${row.category})`)
  }

  for (const spec of COVERAGE_REFERENCE_CATEGORIES) {
    const categoryRows = summary.rows.filter((row) => row.category === spec.category)
    lines.push(
      '',
      `## ${spec.category}`,
      '',
      '| Uzantı | Kapsam | Görüntüleyici | Not |',
      '| --- | --- | --- | --- |'
    )
    for (const row of categoryRows) {
      lines.push(
        `| \`.${row.extension}\` | ${row.tier} | ${row.viewerName} (\`${row.viewerId}\`) | ${row.note} |`
      )
    }
  }

  lines.push('')
  return lines.join('\n')
}

export async function writeCoverageReport(
  outputPath = resolve(process.cwd(), 'docs/FORMAT_COVERAGE.md'),
  lookupViewer?: ViewerLookup
): Promise<CoverageSummary> {
  const summary = await buildCoverageSummary(lookupViewer)
  const markdown = renderCoverageMarkdown(summary)
  writeFileSync(outputPath, markdown, 'utf-8')
  return summary
}

const isCliEntry =
  process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isCliEntry) {
  void writeCoverageReport().then((summary) => {
    console.log(
      `FORMAT_COVERAGE.md güncellendi: ${summary.total} uzantı tarandı (Tam: ${summary.fullCount}, Kısmi: ${summary.partialCount}, Sadece Analiz: ${summary.analysisOnlyCount}).`
    )
  })
}
