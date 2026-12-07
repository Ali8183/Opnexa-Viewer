import { execFile } from 'node:child_process'
import { accessSync, chmodSync, constants } from 'node:fs'

export interface EnsureExecutablePermissionOptions {
  platform?: NodeJS.Platform
  accessSync?: typeof accessSync
  chmodSync?: typeof chmodSync
}

// POSIX ortamlarında npm paketinden çıkan ikililerin çalıştırma bitini doğrular ve gerekirse 0o755 verir.
export function ensureExecutablePermission(
  binaryPath: string,
  options: EnsureExecutablePermissionOptions = {}
): void {
  if ((options.platform ?? process.platform) === 'win32') return

  const checkAccess = options.accessSync ?? accessSync
  const applyChmod = options.chmodSync ?? chmodSync

  try {
    checkAccess(binaryPath, constants.X_OK)
    return
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code)
        : ''
    if (code !== 'EACCES') return
  }

  try {
    applyChmod(binaryPath, 0o755)
    checkAccess(binaryPath, constants.X_OK)
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    throw new Error(`Çalıştırma izni verilemedi (${binaryPath}): ${detail}`, { cause: error })
  }
}

export interface RunOptions {
  timeoutMs?: number
  maxOutputBytes?: number
  signal?: AbortSignal
  onStdout?: (chunk: string) => void
  env?: NodeJS.ProcessEnv
}

export interface RunResult {
  stdout: string
  stderr: string
}

export class OutputLimitError extends Error {
  constructor(limit: number) {
    super(`Araç çıktısı ${limit} bayt sınırını aştı.`)
    this.name = 'OutputLimitError'
  }
}

export interface BinaryRunResult {
  stdout: Buffer
  stderr: string
}

export function runExecutable(
  binaryPath: string,
  args: readonly string[],
  options: RunOptions = {}
): Promise<RunResult> {
  const timeoutMs = options.timeoutMs ?? 60_000
  const maxOutputBytes = options.maxOutputBytes ?? 10 * 1024 * 1024
  if (!binaryPath || !Array.isArray(args) || args.some((arg) => typeof arg !== 'string')) {
    return Promise.reject(new TypeError('Araç yolu veya argümanları geçersiz.'))
  }
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    return Promise.reject(new RangeError('Araç zaman aşımı pozitif bir tam sayı olmalıdır.'))
  }
  if (!Number.isSafeInteger(maxOutputBytes) || maxOutputBytes <= 0) {
    return Promise.reject(new RangeError('Araç çıktı sınırı pozitif bir tam sayı olmalıdır.'))
  }
  if (options.signal?.aborted) {
    return Promise.reject(
      options.signal.reason ?? new DOMException('İşlem iptal edildi.', 'AbortError')
    )
  }

  try {
    ensureExecutablePermission(binaryPath)
  } catch (error) {
    return Promise.reject(error)
  }

  return new Promise((resolve, reject) => {
    let outputBytes = 0
    let outputExceeded = false
    const child = execFile(
      binaryPath,
      [...args],
      {
        shell: false,
        windowsHide: true,
        encoding: 'utf8',
        timeout: timeoutMs,
        maxBuffer: maxOutputBytes,
        signal: options.signal,
        env: options.env ? { ...process.env, ...options.env } : undefined
      },
      (error, stdout, stderr) => {
        if (outputExceeded || error?.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') {
          reject(new OutputLimitError(maxOutputBytes))
        } else if (error) {
          reject(error)
        } else {
          resolve({ stdout, stderr })
        }
      }
    )

    const enforceLimit = (chunk: string | Buffer): void => {
      outputBytes += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(chunk, 'utf8')
      if (outputBytes > maxOutputBytes && !outputExceeded) {
        outputExceeded = true
        child.kill()
      }
    }
    child.stdout?.on('data', enforceLimit)
    child.stderr?.on('data', enforceLimit)
    if (options.onStdout) child.stdout?.on('data', options.onStdout)
  })
}

export function runBinaryExecutable(
  binaryPath: string,
  args: readonly string[],
  options: Omit<RunOptions, 'onStdout' | 'env'> & { env?: NodeJS.ProcessEnv } = {}
): Promise<BinaryRunResult> {
  const timeoutMs = options.timeoutMs ?? 60_000
  const maxOutputBytes = options.maxOutputBytes ?? 10 * 1024 * 1024
  if (!binaryPath || !Array.isArray(args) || args.some((arg) => typeof arg !== 'string')) {
    return Promise.reject(new TypeError('Araç yolu veya argümanları geçersiz.'))
  }
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    return Promise.reject(new RangeError('Araç zaman aşımı pozitif bir tam sayı olmalıdır.'))
  }
  if (!Number.isSafeInteger(maxOutputBytes) || maxOutputBytes <= 0) {
    return Promise.reject(new RangeError('Araç çıktı sınırı pozitif bir tam sayı olmalıdır.'))
  }
  if (options.signal?.aborted) {
    return Promise.reject(
      options.signal.reason ?? new DOMException('İşlem iptal edildi.', 'AbortError')
    )
  }

  try {
    ensureExecutablePermission(binaryPath)
  } catch (error) {
    return Promise.reject(error)
  }

  return new Promise((resolve, reject) => {
    execFile(
      binaryPath,
      [...args],
      {
        shell: false,
        windowsHide: true,
        encoding: 'buffer',
        timeout: timeoutMs,
        maxBuffer: maxOutputBytes,
        signal: options.signal,
        env: options.env ? { ...process.env, ...options.env } : undefined
      },
      (error, stdout, stderr) => {
        if (error?.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') {
          reject(new OutputLimitError(maxOutputBytes))
        } else if (error) {
          reject(error)
        } else {
          resolve({
            stdout: Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout),
            stderr: Buffer.isBuffer(stderr) ? stderr.toString('utf8') : stderr
          })
        }
      }
    )
  })
}
