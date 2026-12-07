import { shell } from 'electron'
import { APP_METADATA } from '../shared/appMetadata'
import type { UpdateCheckResult } from '../shared/types'

export const ALLOWED_UPDATE_HOSTS = new Set(['api.github.com'])
export const UPDATE_CHECK_TIMEOUT_MS = 10_000
export const MAX_UPDATE_RESPONSE_BYTES = 256 * 1024
export const MAX_RELEASE_NOTES_CHARS = 500

const REPO_SEGMENT_PATTERN = /^[A-Za-z0-9._-]+$/

interface ParsedSemver {
  major: number
  minor: number
  patch: number
  prerelease: string | null
}

function parseSemver(rawVersion: string): ParsedSemver | null {
  const cleaned = rawVersion.trim().replace(/^v/i, '')
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(cleaned)
  if (!match) return null
  return {
    major: Number.parseInt(match[1], 10),
    minor: Number.parseInt(match[2], 10),
    patch: Number.parseInt(match[3], 10),
    prerelease: match[4] ?? null
  }
}

/**
 * İki SemVer sürümünü karşılaştırır: `current < latest` ise `-1`, eşitse `0`, büyükse `1`.
 */
export function compareSemver(current: string, latest: string): number {
  const a = parseSemver(current)
  const b = parseSemver(latest)
  if (!a || !b) {
    throw new TypeError(`Geçersiz SemVer sürümü: '${!a ? current : latest}'.`)
  }
  if (a.major !== b.major) return a.major < b.major ? -1 : 1
  if (a.minor !== b.minor) return a.minor < b.minor ? -1 : 1
  if (a.patch !== b.patch) return a.patch < b.patch ? -1 : 1
  if (a.prerelease === b.prerelease) return 0
  if (a.prerelease === null) return 1
  if (b.prerelease === null) return -1
  return a.prerelease.localeCompare(b.prerelease) < 0 ? -1 : 1
}

/** Sadece yapılandırılan GitHub deposunun HTTPS `/releases` sayfasına izin verir. */
export function validateGitHubReleaseUrl(rawUrl: string, owner: string, repo: string): string {
  const cleanOwner = owner.trim()
  const cleanRepo = repo.trim()
  if (
    !cleanOwner ||
    !cleanRepo ||
    !REPO_SEGMENT_PATTERN.test(cleanOwner) ||
    !REPO_SEGMENT_PATTERN.test(cleanRepo)
  ) {
    throw new Error('Depo adresi yapılandırılmadı.')
  }

  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch (error) {
    throw new TypeError('Geçersiz sürüm indirme bağlantısı.', { cause: error })
  }

  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'github.com') {
    throw new Error('İndirme bağlantısı yalnızca https://github.com alan adına izin verir.')
  }
  const basePath = `/${cleanOwner}/${cleanRepo}/releases`
  if (parsed.pathname !== basePath && !parsed.pathname.startsWith(`${basePath}/`)) {
    throw new Error(
      'İndirme bağlantısı yalnızca yapılandırılan deponun Releases sayfasına açılabilir.'
    )
  }
  return parsed.href
}

export interface CheckForUpdatesOptions {
  owner?: string
  repo?: string
  currentVersion?: string
  apiBaseUrl?: string
  allowedHosts?: ReadonlySet<string>
  timeoutMs?: number
  maxBytes?: number
}

async function readBoundedText(response: Response, maxBytes: number): Promise<string> {
  const contentLengthHeader = response.headers.get('content-length')
  if (contentLengthHeader) {
    const declared = Number.parseInt(contentLengthHeader, 10)
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new RangeError('Güncelleme yanıtı izin verilen boyut sınırını aşıyor.')
    }
  }

  if (!response.body) {
    return ''
  }

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let totalBytes = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      totalBytes += value.byteLength
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined)
        throw new RangeError('Güncelleme yanıtı izin verilen boyut sınırını aşıyor.')
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }

  return new TextDecoder().decode(Buffer.concat(chunks))
}

export async function checkForUpdates(
  options: CheckForUpdatesOptions = {}
): Promise<UpdateCheckResult> {
  const owner = (options.owner ?? APP_METADATA.githubOwner).trim()
  const repo = (options.repo ?? APP_METADATA.githubRepo).trim()
  const currentVersion = options.currentVersion ?? APP_METADATA.version

  if (!owner || !repo) {
    return {
      status: 'not-configured',
      currentVersion,
      message: 'Depo adresi yapılandırılmadı.'
    }
  }
  if (!REPO_SEGMENT_PATTERN.test(owner) || !REPO_SEGMENT_PATTERN.test(repo)) {
    return {
      status: 'error',
      currentVersion,
      message: 'Geçersiz GitHub sahip veya depo adı.'
    }
  }

  const baseUrl = (options.apiBaseUrl ?? 'https://api.github.com').replace(/\/+$/, '')
  const allowedHosts = options.allowedHosts ?? ALLOWED_UPDATE_HOSTS
  const endpointUrl = `${baseUrl}/repos/${owner}/${repo}/releases/latest`

  let parsedEndpoint: URL
  try {
    parsedEndpoint = new URL(endpointUrl)
  } catch {
    return { status: 'error', currentVersion, message: 'Güncelleme adresi geçersiz.' }
  }

  if (!allowedHosts.has(parsedEndpoint.hostname.toLowerCase())) {
    return {
      status: 'error',
      currentVersion,
      message: `İzin verilmeyen güncelleme sunucusu: ${parsedEndpoint.hostname}`
    }
  }
  if (parsedEndpoint.protocol !== 'https:' && parsedEndpoint.hostname !== '127.0.0.1') {
    return {
      status: 'error',
      currentVersion,
      message: 'Güncelleme denetimi yalnızca HTTPS bağlantısına izin verir.'
    }
  }

  const timeoutMs = options.timeoutMs ?? UPDATE_CHECK_TIMEOUT_MS
  const maxBytes = options.maxBytes ?? MAX_UPDATE_RESPONSE_BYTES
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetch(parsedEndpoint.href, {
      method: 'GET',
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `${APP_METADATA.name}/${APP_METADATA.version}`
      },
      redirect: 'error',
      signal: controller.signal
    })

    if (response.status === 404) {
      const releaseUrl = validateGitHubReleaseUrl(
        `https://github.com/${owner}/${repo}/releases`,
        owner,
        repo
      )
      return {
        status: 'no-published-release',
        currentVersion,
        releaseUrl
      }
    }

    if (!response.ok) {
      return {
        status: 'error',
        currentVersion,
        message: `Güncelleme sunucusu ${response.status} yanıtı döndürdü.`
      }
    }

    const rawText = await readBoundedText(response, maxBytes)
    const payload = JSON.parse(rawText) as { tag_name?: unknown; body?: unknown }
    if (typeof payload.tag_name !== 'string' || payload.tag_name.trim().length === 0) {
      return {
        status: 'error',
        currentVersion,
        message: 'Sunucu yanıtında geçerli sürüm etiketi (tag_name) bulunamadı.'
      }
    }

    const latestVersion = payload.tag_name.trim().replace(/^v/i, '')
    const releaseUrl = validateGitHubReleaseUrl(
      `https://github.com/${owner}/${repo}/releases`,
      owner,
      repo
    )
    const cmp = compareSemver(currentVersion, latestVersion)
    if (cmp < 0) {
      const notes = typeof payload.body === 'string' ? payload.body.trim() : ''
      return {
        status: 'update-available',
        currentVersion,
        latestVersion,
        releaseNotes: notes.slice(0, MAX_RELEASE_NOTES_CHARS),
        releaseUrl
      }
    }

    return {
      status: 'up-to-date',
      currentVersion,
      latestVersion,
      releaseUrl
    }
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'AbortError'
    return {
      status: 'error',
      currentVersion,
      message: timedOut
        ? 'Güncelleme denetimi zaman aşımına uğradı (10 sn).'
        : `Güncelleme denetimi başarısız oldu: ${error instanceof Error ? error.message : 'ağ hatası'}`
    }
  } finally {
    clearTimeout(timer)
  }
}

export async function openAllowedReleaseUrl(
  rawUrl: string,
  owner: string = APP_METADATA.githubOwner,
  repo: string = APP_METADATA.githubRepo,
  opener: (url: string) => Promise<void> = (target) => shell.openExternal(target)
): Promise<void> {
  const safeUrl = validateGitHubReleaseUrl(rawUrl, owner, repo)
  await opener(safeUrl)
}
