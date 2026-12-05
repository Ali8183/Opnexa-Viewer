import { randomUUID } from 'node:crypto'
import { isAbsolute, resolve } from 'node:path'

export class MediaRegistry {
  private readonly pathsByToken = new Map<string, string>()
  private readonly tokensByPath = new Map<string, string>()

  authorize(filePath: string): { token: string; path: string } {
    if (!isAbsolute(filePath)) throw new TypeError('Medya dosya yolu mutlak olmalıdır.')

    const path = resolve(filePath)
    const existingToken = this.tokensByPath.get(path)
    if (existingToken) return { token: existingToken, path }

    const token = randomUUID()
    this.pathsByToken.set(token, path)
    this.tokensByPath.set(path, token)
    return { token, path }
  }

  resolveRequest(requestUrl: string): string | null {
    try {
      const url = new URL(requestUrl)
      if (url.protocol !== 'app-file:' || url.pathname !== '/media' || url.search || url.hash) {
        return null
      }
      return this.pathsByToken.get(url.hostname) ?? null
    } catch {
      return null
    }
  }
}
