import { execFile } from 'node:child_process'

export interface RunOptions {
  timeoutMs?: number
  maxOutputBytes?: number
  signal?: AbortSignal
  onStdout?: (chunk: string) => void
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
        signal: options.signal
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
