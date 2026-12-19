import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: { name: 'helion', root: import.meta.dirname, include: ['src/**/*.test.ts'] },
});
