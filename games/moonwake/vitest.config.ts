import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: { name: 'moonwake', root: import.meta.dirname, include: ['src/**/*.test.ts'] },
});
