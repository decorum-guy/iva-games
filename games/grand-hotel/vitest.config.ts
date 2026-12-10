import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  test: { name: 'grand-hotel', include: ['games/grand-hotel/**/*.test.ts'], testTimeout: 20000 },
});
