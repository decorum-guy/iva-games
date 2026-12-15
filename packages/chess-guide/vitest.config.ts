import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { name: 'chess-guide', include: ['tests/**/*.test.ts'] },
})
