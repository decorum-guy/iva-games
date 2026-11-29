import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({ root: fileURLToPath(new URL('../../', import.meta.url)),
  test: { include: ['games/knock-first/scripts/bot-policy-audit.test.ts'], maxWorkers: 1 } });
