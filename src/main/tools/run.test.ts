import { describe, expect, it } from 'vitest'
import { OutputLimitError, runExecutable } from './run'

describe('runExecutable', () => {
  it('passes special-character filenames as one literal argument without a shell', async () => {
    const fileName = 'örnek "tırnak" & ; dosya.mp4'
    const result = await runExecutable(
      process.execPath,
      ['-e', 'process.stdout.write(JSON.stringify(process.argv.slice(1)))', fileName],
      { timeoutMs: 5_000 }
    )

    expect(JSON.parse(result.stdout)).toEqual([fileName])
  })

  it('rejects when execution exceeds its timeout', async () => {
    await expect(
      runExecutable(process.execPath, ['-e', 'setTimeout(() => {}, 10000)'], {
        timeoutMs: 100
      })
    ).rejects.toMatchObject({ killed: true })
  })

  it('supports AbortSignal cancellation', async () => {
    const controller = new AbortController()
    const operation = runExecutable(process.execPath, ['-e', 'setTimeout(() => {}, 10000)'], {
      signal: controller.signal
    })
    setTimeout(() => controller.abort(), 50)

    await expect(operation).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('terminates processes that exceed the combined output limit', async () => {
    await expect(
      runExecutable(process.execPath, ['-e', 'process.stdout.write("x".repeat(4096))'], {
        maxOutputBytes: 128
      })
    ).rejects.toBeInstanceOf(OutputLimitError)
  })
})
