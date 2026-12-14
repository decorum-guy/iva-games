import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  resolve: { preserveSymlinks: true, dedupe: ['react', 'react-dom', 'three'] },
  server: { host: '127.0.0.1' },
  cacheDir: '../../node_modules/.vite/monster-view',
})
