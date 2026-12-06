import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppLogger } from './logger'

describe('AppLogger', () => {
  let root: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'app-logger-test-'))
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('rotates log files up to 5 files and sanitizes long error payloads', async () => {
    const logger = new AppLogger(root, { maxBytes: 180, maxFiles: 5 })
    for (let i = 0; i < 20; i += 1) {
      await logger.logError('uncaughtException', new Error(`err-${i} ${'A'.repeat(1200)}`))
    }

    const files = (await readdir(root)).sort()
    expect(files.length).toBeLessThanOrEqual(5)
    expect(files).toContain('app.log')
    expect(files).toContain('app.4.log')

    const latest = await readFile(join(root, 'app.log'), 'utf8')
    expect(latest.length).toBeLessThan(700)
  })
})
