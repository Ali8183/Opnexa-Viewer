import type { MediaProbeInfo } from '../../shared/types'

type JsonRecord = Record<string, unknown>

function asRecord(value: unknown): JsonRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as JsonRecord)
    : null
}

function numericValue(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const number = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(number) ? number : null
}

export function parseFfprobeOutput(output: string): MediaProbeInfo {
  let parsed: unknown
  try {
    parsed = JSON.parse(output)
  } catch (error) {
    throw new TypeError('FFprobe geçerli JSON çıktısı döndürmedi.', { cause: error })
  }

  const root = asRecord(parsed)
  if (!root) throw new TypeError('FFprobe çıktısının kökü geçersiz.')

  const format = asRecord(root.format)
  const streams = Array.isArray(root.streams) ? root.streams : []
  return {
    durationSeconds: numericValue(format?.duration),
    bitrate: numericValue(format?.bit_rate),
    streams: streams.flatMap((item) => {
      const stream = asRecord(item)
      if (!stream) return []
      return [
        {
          type: typeof stream.codec_type === 'string' ? stream.codec_type : 'unknown',
          codec: typeof stream.codec_name === 'string' ? stream.codec_name : null,
          width: numericValue(stream.width),
          height: numericValue(stream.height),
          bitrate: numericValue(stream.bit_rate),
          sampleRate: numericValue(stream.sample_rate),
          channels: numericValue(stream.channels)
        }
      ]
    })
  }
}
