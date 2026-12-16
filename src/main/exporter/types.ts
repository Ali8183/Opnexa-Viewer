import type {
  ExportEngineKind,
  ExportTargetOption,
  FileInfo,
  OptionalComponentStatus,
  UniversalConvertOptions
} from '../../shared/types'
import type { ToolRuntime } from '../tools/registry'

export interface ExporterRuntime {
  toolRuntime: ToolRuntime
  componentStatuses: OptionalComponentStatus[]
  tempRoot: string
  sofficePath: string | null
  gsPath: string | null
}

export interface ExportExecutionContext {
  sourcePath: string
  sourceFile: FileInfo
  outputPath: string
  targetFormat: string
  runtime: ExporterRuntime
  options: UniversalConvertOptions
  signal?: AbortSignal
  onProgress?: (percent: number, stage?: string) => void
  warnings: string[]
}

export interface ExporterPlugin {
  readonly id: string
  readonly supportedEngine?: ExportEngineKind
  getTargets(sourceFile: FileInfo, runtime: ExporterRuntime): ExportTargetOption[]
  canConvert(sourceFile: FileInfo, targetFormat: string, runtime: ExporterRuntime): boolean
  convert(context: ExportExecutionContext): Promise<void>
}
