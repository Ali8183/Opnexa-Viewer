import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('Electron security posture & CSP policy', () => {
  it('enforces sandbox, contextIsolation, webSecurity and disables nodeIntegration on BrowserWindow', async () => {
    const mainSource = await readFile(resolve('src/main/index.ts'), 'utf8')
    const createWindowMatch = /function createWindow\(\): void\s*\{([\s\S]*?)\n\}/.exec(mainSource)
    expect(createWindowMatch).not.toBeNull()
    const body = createWindowMatch![1]

    expect(body).toMatch(/sandbox:\s*true/)
    expect(body).toMatch(/contextIsolation:\s*true/)
    expect(body).toMatch(/nodeIntegration:\s*false/)
    expect(body).toMatch(/webSecurity:\s*true/)
    expect(body).toMatch(/devTools:\s*!app\.isPackaged/)
    expect(body).not.toMatch(/sandbox:\s*false/)
    expect(body).not.toMatch(/nodeIntegration:\s*true/)
    expect(body).toContain("return { action: 'deny' }")
    expect(body).not.toContain('shell.openExternal')
    expect(mainSource).toContain('--remote-debugging-port')
    expect(mainSource).toContain('--inspect')
    expect(mainSource).toContain('--inspect-brk')
    expect(mainSource).toContain('devtools-opened')
  })

  it('defines restrictive CSP directives in renderer index.html without unsafe-eval or remote hosts', async () => {
    const html = await readFile(resolve('src/renderer/index.html'), 'utf8')
    const cspMatch = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i.exec(html)
    expect(cspMatch).not.toBeNull()
    const csp = cspMatch![1]
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("script-src 'self'")
    expect(csp).toContain("media-src 'self' app-file:")
    expect(csp).not.toContain("'unsafe-eval'")
    expect(csp).not.toContain('https://')
    expect(csp).not.toContain('http://')
  })

  it('uses contextBridge without bypassing isolation in preload', async () => {
    const preload = await readFile(resolve('src/preload/index.ts'), 'utf8')
    expect(preload).toContain("contextBridge.exposeInMainWorld('api', api)")
    expect(preload).not.toContain("require('fs')")
    expect(preload).not.toContain("from 'node:fs'")
    expect(preload).not.toContain('@electron-toolkit/preload')
  })
})
