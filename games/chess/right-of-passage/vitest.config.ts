import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { name: 'right-of-passage', include: ['tests/**/*.test.ts'] },
})
