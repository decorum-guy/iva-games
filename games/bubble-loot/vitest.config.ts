import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { name: 'bubble-loot', root: import.meta.dirname, include: ['src/**/*.test.ts'] },
});
