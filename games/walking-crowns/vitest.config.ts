import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root:fileURLToPath(new URL('../../',import.meta.url)),
  test:{
    name:'walking-crowns',environment:'node',
    include:['games/walking-crowns/tests/*.test.mjs'],testTimeout:30000,
  },
});
