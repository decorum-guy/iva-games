import { defineConfig } from 'vitest/config';
export default defineConfig({test:{name:'chimera',include:['games/chess/chimera/tests/**/*.test.ts'],environment:'node'}});
