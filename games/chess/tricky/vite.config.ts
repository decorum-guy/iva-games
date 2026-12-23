import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: '/',
  plugins: [react()],
  server: { proxy: { '/api': { target: 'http://127.0.0.1:4173' } } },
  build: { license: { fileName: 'assets/tricky-LICENSES.md' } },
})
