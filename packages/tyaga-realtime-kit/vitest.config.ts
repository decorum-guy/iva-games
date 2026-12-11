import { defineProject } from 'vitest/config';
import { fileURLToPath } from 'node:url';
export default defineProject({ root: fileURLToPath(new URL('.', import.meta.url)), test: { name: 'tyaga-realtime-kit', include: ['tests/**/*.test.ts'], environment: 'node' } });
