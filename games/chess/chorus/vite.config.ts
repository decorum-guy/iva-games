import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  base: "/",
  plugins: [react()],
  server: {
    proxy: { "/api": { target: "http://127.0.0.1:4173", changeOrigin: false } },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    license: { fileName: "assets/chorus-LICENSES.md" },
  },
});
