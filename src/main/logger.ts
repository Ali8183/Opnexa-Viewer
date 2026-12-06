import { appendFile, mkdir, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'

const DEFAULT_MAX_LOG_BYTES = 512 * 1024
const DEFAULT_MAX_FILES = 5

/** Hata mesajlarından ham dosya içeriği/uzun metin sızıntısını önlemek için kısaltır. */
function sanitizeLogMessage(value: unknown): string {
  const raw = value instanceof Error ? (value.stack ?? value.message) : String(value)
  return raw.replace(/[\r\n\t]+/g, ' ').slice(0, 600)
}

/** `userData/logs` altında en fazla 5 dosyayla dönen basit uygulama günlükçüsü. */
export class AppLogger {
  private readonly maxBytes: number
  private readonly maxFiles: number
  private writeQueue: Promise<void> = Promise.resolve()

  constructor(
    readonly logDirectory: string,
    options: { maxBytes?: number; maxFiles?: number } = {}
  ) {
    this.maxBytes = options.maxBytes ?? DEFAULT_MAX_LOG_BYTES
    this.maxFiles = options.maxFiles ?? DEFAULT_MAX_FILES
  }

  logError(source: string, error: unknown): Promise<void> {
    const line = `${new Date().toISOString()} [${source}] ${sanitizeLogMessage(error)}\n`
    this.writeQueue = this.writeQueue.catch(() => undefined).then(() => this.appendLine(line))
    return this.writeQueue
  }

  private async appendLine(line: string): Promise<void> {
    await mkdir(this.logDirectory, { recursive: true })
    const activePath = join(this.logDirectory, 'app.log')
    try {
      const info = await stat(activePath)
      if (info.size + Buffer.byteLength(line) > this.maxBytes) {
        await this.rotate()
      }
    } catch {
      // İlk log dosyası henüz yoksa oluşturulacak
    }
    await appendFile(activePath, line, 'utf8')
  }

  private async rotate(): Promise<void> {
    const oldest = join(this.logDirectory, `app.${this.maxFiles - 1}.log`)
    await rm(oldest, { force: true })
    for (let index = this.maxFiles - 2; index >= 1; index -= 1) {
      const src = join(this.logDirectory, `app.${index}.log`)
      const dest = join(this.logDirectory, `app.${index + 1}.log`)
      await rename(src, dest).catch(() => undefined)
    }
    await rename(join(this.logDirectory, 'app.log'), join(this.logDirectory, 'app.1.log')).catch(
      () => undefined
    )
  }
}
