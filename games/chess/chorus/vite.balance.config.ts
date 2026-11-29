import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
export default defineConfig({
  build: {
    ssr: fileURLToPath(new URL("./src/engine/balance.ts", import.meta.url)),
    outDir: fileURLToPath(
      new URL("../../../.qa/chorus-balance", import.meta.url),
    ),
    emptyOutDir: true,
    minify: false,
    rolldownOptions: { output: { entryFileNames: "balance.mjs" } },
  },
  ssr: { noExternal: true },
});
