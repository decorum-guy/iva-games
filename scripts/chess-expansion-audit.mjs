import { build } from 'vite';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
await build({ configFile: false, root, logLevel: 'error', publicDir: false,
  build: { ssr: 'tools/design/chess-expansion-audit.ts', outDir: '.qa/chess-expansion-audit',
    emptyOutDir: true, target: 'node22', rollupOptions: { output: { entryFileNames: 'audit.mjs' } } } });
await import(new URL('../.qa/chess-expansion-audit/audit.mjs', import.meta.url).href);
