import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@djvu-pkg': resolve('node_modules/djvu-rs')
    }
  },
  test: {
    exclude: ['e2e/**', '**/node_modules/**', '**/dist/**'],
    testTimeout: 15_000
  }
})
