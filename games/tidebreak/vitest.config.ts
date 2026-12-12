import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: { name: 'tidebreak', root: import.meta.dirname, include: ['src/**/*.test.ts'] },
});
