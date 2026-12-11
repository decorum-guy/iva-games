import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { chessArtRevisions } from '@iva-games/chess-table/art-revisions'

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: '/',
  plugins: [react(), chessArtRevisions()],
  server: { proxy: { '/api': { target: 'http://127.0.0.1:5252' } } },
  build: { license: { fileName: 'assets/right-of-passage-LICENSES.md' } },
})
