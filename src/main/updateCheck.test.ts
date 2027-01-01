import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  checkForUpdates,
  compareSemver,
  openAllowedReleaseUrl,
  validateGitHubReleaseUrl
} from './updateCheck'

let server: Server | null = null

afterEach(async () => {
  if (server) {
    await new Promise<void>((resolveClose) => server!.close(() => resolveClose()))
    server = null
  }
})

async function startMockApi(
  handler: (reqUrl: string, res: import('node:http').ServerResponse) => void
): Promise<string> {
  server = createServer((req, res) => handler(req.url || '/', res))
  await new Promise<void>((resolveListen) => server!.listen(0, '127.0.0.1', resolveListen))
  const address = server.address() as AddressInfo
  return `http://127.0.0.1:${address.port}`
}

describe('updateCheck & allowlisted release opener', () => {
  it('compares SemVer strings accurately', () => {
    expect(compareSemver('1.0.0', '1.0.1')).toBe(-1)
    expect(compareSemver('1.0.0', 'v1.1.0')).toBe(-1)
    expect(compareSemver('1.2.3', '1.2.3')).toBe(0)
    expect(compareSemver('2.0.0', '1.9.9')).toBe(1)
    expect(compareSemver('1.0.0-beta.1', '1.0.0')).toBe(-1)
    expect(() => compareSemver('not-semver', '1.0.0')).toThrow(TypeError)
  })

  it('returns not-configured without making network requests when owner/repo are empty', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    try {
      const result = await checkForUpdates({ owner: '', repo: '' })
      expect(result).toEqual({
        status: 'not-configured',
        currentVersion: '1.1.0',
        message: 'Depo adresi yapılandırılmadı.'
      })
      expect(fetchSpy).not.toHaveBeenCalled()
    } finally {
      fetchSpy.mockRestore()
    }
  })

  it('detects new release, truncates release notes to 500 chars, and detects up-to-date', async () => {
    const longNotes = 'A'.repeat(700)
    const apiBaseUrl = await startMockApi((_url, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ tag_name: 'v1.2.0', body: longNotes }))
    })

    const newer = await checkForUpdates({
      owner: 'example-org',
      repo: 'Opnexa-Viewer',
      currentVersion: '1.0.0',
      apiBaseUrl,
      allowedHosts: new Set(['127.0.0.1'])
    })
    expect(newer.status).toBe('update-available')
    if (newer.status === 'update-available') {
      expect(newer.latestVersion).toBe('1.2.0')
      expect(newer.releaseNotes.length).toBe(500)
      expect(newer.releaseUrl).toBe('https://github.com/example-org/Opnexa-Viewer/releases')
    }

    const same = await checkForUpdates({
      owner: 'example-org',
      repo: 'Opnexa-Viewer',
      currentVersion: '1.2.0',
      apiBaseUrl,
      allowedHosts: new Set(['127.0.0.1'])
    })
    expect(same).toEqual({
      status: 'up-to-date',
      currentVersion: '1.2.0',
      latestVersion: '1.2.0',
      releaseUrl: 'https://github.com/example-org/Opnexa-Viewer/releases'
    })
  })

  it('handles HTTP error status, timeout, oversized body, and disallowed host safely', async () => {
    const disallowed = await checkForUpdates({
      owner: 'example-org',
      repo: 'Opnexa-Viewer',
      apiBaseUrl: 'https://evil.example.com'
    })
    expect(disallowed.status).toBe('error')

    const errApi = await startMockApi((_url, res) => {
      res.writeHead(502)
      res.end('Bad Gateway')
    })

    const httpErr = await checkForUpdates({
      owner: 'example-org',
      repo: 'Opnexa-Viewer',
      apiBaseUrl: errApi,
      allowedHosts: new Set(['127.0.0.1'])
    })
    expect(httpErr.status).toBe('error')

    await new Promise<void>((resolveClose) => server!.close(() => resolveClose()))
    server = null

    const bigApi = await startMockApi((_url, res) => {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ tag_name: 'v2.0.0', body: 'X'.repeat(4000) }))
    })
    const oversized = await checkForUpdates({
      owner: 'example-org',
      repo: 'Opnexa-Viewer',
      apiBaseUrl: bigApi,
      allowedHosts: new Set(['127.0.0.1']),
      maxBytes: 256
    })
    expect(oversized.status).toBe('error')
  })

  it('returns no-published-release with allowlisted releaseUrl on HTTP 404', async () => {
    // Henüz yayımlanmış sürüm yokken GitHub 404 yanıtı hata yerine no-published-release döndürmeli
    const notFoundApi = await startMockApi((_url, res) => {
      res.writeHead(404, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ message: 'Not Found' }))
    })

    const result = await checkForUpdates({
      owner: 'example-org',
      repo: 'Opnexa-Viewer',
      currentVersion: '1.0.0',
      apiBaseUrl: notFoundApi,
      allowedHosts: new Set(['127.0.0.1'])
    })

    expect(result).toEqual({
      status: 'no-published-release',
      currentVersion: '1.0.0',
      releaseUrl: 'https://github.com/example-org/Opnexa-Viewer/releases'
    })
  })

  it('aborts timed-out update requests cleanly', async () => {
    const slowApi = await startMockApi(() => {
      // Kasten yanıt döndürmez
    })
    const result = await checkForUpdates({
      owner: 'example-org',
      repo: 'Opnexa-Viewer',
      apiBaseUrl: slowApi,
      allowedHosts: new Set(['127.0.0.1']),
      timeoutMs: 80
    })
    expect(result.status).toBe('error')
    if (result.status === 'error') {
      expect(result.message).toContain('zaman aşımına')
    }
  })

  it('validates and opens only the allowlisted GitHub releases URL', async () => {
    const opened: string[] = []
    await openAllowedReleaseUrl(
      'https://github.com/example-org/Opnexa-Viewer/releases',
      'example-org',
      'Opnexa-Viewer',
      async (url) => {
        opened.push(url)
      }
    )
    expect(opened).toEqual(['https://github.com/example-org/Opnexa-Viewer/releases'])

    expect(() =>
      validateGitHubReleaseUrl(
        'http://github.com/example-org/Opnexa-Viewer/releases',
        'example-org',
        'Opnexa-Viewer'
      )
    ).toThrow()
    expect(() =>
      validateGitHubReleaseUrl(
        'https://evil.com/example-org/Opnexa-Viewer/releases',
        'example-org',
        'Opnexa-Viewer'
      )
    ).toThrow()
    expect(() =>
      validateGitHubReleaseUrl(
        'https://github.com/other/repo/releases',
        'example-org',
        'Opnexa-Viewer'
      )
    ).toThrow()
    expect(() =>
      validateGitHubReleaseUrl('https://github.com/example-org/Opnexa-Viewer/releases', '', '')
    ).toThrow()
  })
})
