import { chessArtRevisions } from '@iva-games/chess-table/art-revisions'
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import sculptureIndex from "./public/assets/chorus/models/manifest.json" with { type: "json" };
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  base: "/",
  plugins: [react(), chessArtRevisions()],
  define: { "import.meta.env.CHORUS_MODELS": JSON.stringify(sculptureIndex.models) },
  server: {
    proxy: { "/api": { target: "http://127.0.0.1:4173", changeOrigin: false } },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    license: { fileName: "assets/chorus-LICENSES.md" },
  },
});
