import { execFileSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const LOCAL_USER_PATH_RE = /C:[\\/]+Users[\\/]+([^\\/\s"')\]>`]+)/gi
const UNIX_USER_PATH_RE = /(?<![A-Za-z0-9_.])\/Users\/([^/\s"')\]>`]+)/g
const FILE_URL_USERS_RE = /file:\/\/\/(?:[A-Za-z]:\/|\/)Users\//gi
const PERSONAL_PATH_OR_NAME_RE = new RegExp(
  `\\b(?:${['T25lRHJpdmU=', 'RXZlcnlmaWxlc3R5cGVvcGVu', 'S2FyYWNhbg==', 'TnVyc2lu']
    .map((encoded) => Buffer.from(encoded, 'base64').toString('utf8'))
    .join('|')})\\b`,
  'gi'
)
const SECRET_TOKEN_RE =
  /ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z\-_]{35}|sk-[A-Za-z0-9]{20,}/g

describe('Repository hygiene & privacy scan', () => {
  it('contains no personal local user paths, file:///C:/Users URLs, or real secret tokens in tracked text files', () => {
    const trackedFiles = execFileSync('git', ['ls-files'], { encoding: 'utf8' })
      .trim()
      .split(/\r?\n/)
      .filter((filePath) => filePath && filePath !== 'package-lock.json')

    const findings: Array<{ file: string; match: string }> = []

    for (const filePath of trackedFiles) {
      const stats = statSync(filePath)
      if (stats.size > 2 * 1024 * 1024) continue
      const buffer = readFileSync(filePath)
      if (buffer.includes(0)) continue
      const content = buffer.toString('utf8')

      // Kendi tarama dosyamızdaki desen dizgelerini yoksay
      if (filePath.endsWith('privacy.test.ts')) continue

      for (const regex of [LOCAL_USER_PATH_RE, UNIX_USER_PATH_RE]) {
        for (const match of content.matchAll(regex)) {
          const username = match[1]?.toLowerCase() ?? ''
          if (username !== 'example' && username !== 'test') {
            findings.push({ file: filePath, match: match[0] })
          }
        }
      }

      for (const regex of [FILE_URL_USERS_RE, PERSONAL_PATH_OR_NAME_RE, SECRET_TOKEN_RE]) {
        for (const match of content.matchAll(regex)) {
          findings.push({ file: filePath, match: match[0] })
        }
      }
    }

    expect(findings).toEqual([])
  })
})
