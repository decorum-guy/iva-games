import { chessArtRevisions } from '@iva-games/chess-table/art-revisions'
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  base: "/",
  plugins: [react(), chessArtRevisions()],
  server: { proxy: { "/api": { target: "http://127.0.0.1:4173" } } },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    license: { fileName: "assets/wildcard-LICENSES.md" },
  },
});
