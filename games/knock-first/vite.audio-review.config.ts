import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  root: fileURLToPath(new URL('./audio-review/', import.meta.url)),
  publicDir: fileURLToPath(new URL('./public/', import.meta.url)),
  server: { host: '127.0.0.1', port: 5296, strictPort: true },
  preview: { host: '127.0.0.1', port: 5296, strictPort: true },
  build: { outDir: fileURLToPath(new URL('../../.qa/knock-first-audio-review/dist/', import.meta.url)), emptyOutDir: true },
});
