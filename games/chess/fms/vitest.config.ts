import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { name: 'fms', include: ['tests/**/*.test.ts'] },
})
