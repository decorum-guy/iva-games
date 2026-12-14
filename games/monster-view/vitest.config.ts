import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  test: { name: 'monster-view', include: ['games/monster-view/tests/**/*.test.ts'], testTimeout: 15_000 },
})
