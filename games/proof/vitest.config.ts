import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: { name: 'proof', root: import.meta.dirname, include: ['src/**/*.test.ts'] },
});
