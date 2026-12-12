import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'
export default defineConfig({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  test: { name: 'blind-fairway', include: ['games/blind-fairway/**/*.test.ts'] },
})
