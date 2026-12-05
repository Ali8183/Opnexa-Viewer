import { runBinaryExecutable, runExecutable } from './tools/run'

const MAX_PREVIEW_BYTES = 50 * 1024 * 1024
const MAX_EXIF_JSON_BYTES = 1024 * 1024
export const RAW_PREVIEW_TAGS = ['PreviewImage', 'JpgFromRaw', 'ThumbnailImage'] as const
export type RawPreviewTag = (typeof RAW_PREVIEW_TAGS)[number]

export function selectRawPreviewTag(
  availableTags: Readonly<Record<string, unknown>>
): RawPreviewTag | null {
  return (
    RAW_PREVIEW_TAGS.find((tag) => {
      const value = availableTags[tag]
      return value !== undefined && value !== null && value !== ''
    }) ?? null
  )
}

function isJpeg(data: Buffer): boolean {
  return (
    data.length >= 4 &&
    data[0] === 0xff &&
    data[1] === 0xd8 &&
    data.at(-2) === 0xff &&
    data.at(-1) === 0xd9
  )
}

export async function extractRawEmbeddedPreview(
  filePath: string,
  exifToolPath: string,
  signal?: AbortSignal
): Promise<{ content: Uint8Array; tag: RawPreviewTag } | null> {
  const { stdout: json } = await runExecutable(
    exifToolPath,
    ['-j', '-s', '-PreviewImage', '-JpgFromRaw', '-ThumbnailImage', '--', filePath],
    { timeoutMs: 30_000, maxOutputBytes: MAX_EXIF_JSON_BYTES, signal }
  )
  const parsed: unknown = JSON.parse(json)
  const availableTags =
    Array.isArray(parsed) && typeof parsed[0] === 'object' && parsed[0] !== null
      ? (parsed[0] as Record<string, unknown>)
      : {}

  const remainingTags = { ...availableTags }
  let tag = selectRawPreviewTag(remainingTags)
  while (tag) {
    const { stdout } = await runBinaryExecutable(exifToolPath, ['-b', `-${tag}`, '--', filePath], {
      timeoutMs: 30_000,
      maxOutputBytes: MAX_PREVIEW_BYTES,
      signal
    })
    if (isJpeg(stdout)) return { content: new Uint8Array(stdout), tag }
    delete remainingTags[tag]
    tag = selectRawPreviewTag(remainingTags)
  }
  return null
}
