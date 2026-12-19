import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: { name: 'revel', root: import.meta.dirname, include: ['src/**/*.test.ts'] },
});
