import { stat } from 'node:fs/promises'
import type {
  ExportTargetOption,
  FileInfo,
  UniversalConvertOptions,
  UniversalConvertResult
} from '../../shared/types'
import { detectFile } from '../detect'
import { inspectGISFile } from '../gis'
import { archiveExporter } from './archiveExporter'
import { dataExporter } from './dataExporter'
import { databaseExporter } from './databaseExporter'
import { documentExporter } from './documentExporter'
import { gisExporter } from './gisExporter'
import { imageExporter } from './imageExporter'
import { mediaExporter } from './mediaExporter'
import { miscExporter } from './miscExporter'
import type { ExporterPlugin, ExporterRuntime } from './types'

const exporterPlugins: ExporterPlugin[] = [
  imageExporter,
  mediaExporter,
  documentExporter,
  dataExporter,
  databaseExporter,
  gisExporter,
  archiveExporter,
  miscExporter
]

export async function inspectSourceFileForExport(filePath: string): Promise<FileInfo> {
  const detected = await detectFile(filePath)
  const gisMeta = await inspectGISFile(filePath, detected).catch(() => ({}))
  return { ...detected, ...gisMeta }
}

function optionRank(option: ExportTargetOption): number {
  if (option.engine === 'builtin') return 3
  if (option.componentInstalled) return 2
  if (option.componentConfigured) return 1
  return 0
}

export function collectTargetsForFile(
  sourceFile: FileInfo,
  runtime: ExporterRuntime
): ExportTargetOption[] {
  const byFormat = new Map<string, ExportTargetOption>()
  for (const plugin of exporterPlugins) {
    for (const option of plugin.getTargets(sourceFile, runtime)) {
      const existing = byFormat.get(option.targetFormat)
      if (!existing || optionRank(option) > optionRank(existing)) {
        byFormat.set(option.targetFormat, option)
      }
    }
  }
  return Array.from(byFormat.values())
}

export async function exportFileToFormat(params: {
  sourcePath: string
  outputPath: string
  targetFormat: string
  runtime: ExporterRuntime
  options?: UniversalConvertOptions
  signal?: AbortSignal
  onProgress?: (percent: number, stage?: string) => void
}): Promise<UniversalConvertResult> {
  const sourceFile = await inspectSourceFileForExport(params.sourcePath)
  const targetFormat = params.targetFormat.toLowerCase().replace(/^\./, '')
  const availableTargets = collectTargetsForFile(sourceFile, params.runtime)
  const preferred = availableTargets.find((item) => item.targetFormat === targetFormat)

  const candidates = exporterPlugins.filter((plugin) =>
    plugin.canConvert(sourceFile, targetFormat, params.runtime)
  )
  if (candidates.length === 0) {
    throw new TypeError(`Bu dosya biçimi '${targetFormat}' hedefine dönüştürülemiyor.`)
  }

  // Seçilen motorla eşleşen eklentiyi öne al (örn. Office DOCX -> PDF'te LibreOffice veya yerleşik)
  const sorted = [...candidates].sort((a, b) => {
    const aMatches = a
      .getTargets(sourceFile, params.runtime)
      .some((t) => t.targetFormat === targetFormat && t.engine === preferred?.engine)
    const bMatches = b
      .getTargets(sourceFile, params.runtime)
      .some((t) => t.targetFormat === targetFormat && t.engine === preferred?.engine)
    return Number(bMatches) - Number(aMatches)
  })

  const warnings: string[] = []
  await sorted[0].convert({
    sourcePath: params.sourcePath,
    sourceFile,
    outputPath: params.outputPath,
    targetFormat,
    runtime: params.runtime,
    options: params.options ?? {},
    signal: params.signal,
    onProgress: params.onProgress,
    warnings
  })

  const outStat = await stat(params.outputPath)
  return {
    outputPath: params.outputPath,
    targetFormat,
    bytesWritten: outStat.size,
    verified: true,
    warnings
  }
}
