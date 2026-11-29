import { build } from "vite";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
const game = fileURLToPath(new URL("../", import.meta.url));
const out = fileURLToPath(
  new URL("../../../../.qa/chimera-balance/", import.meta.url),
);
await build({
  configFile: false,
  root: game,
  build: {
    ssr: true,
    outDir: out,
    emptyOutDir: true,
    rollupOptions: {
      input: game + "src/engine/balance.ts",
      output: { entryFileNames: "run.mjs" },
    },
    minify: false,
  },
});
const result = spawnSync(process.execPath, [out + "run.mjs"], {
  stdio: "inherit",
});
process.exitCode = result.status ?? 1;
