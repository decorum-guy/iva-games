import { build } from "vite";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
const root = fileURLToPath(new URL("../../../../", import.meta.url));
await build({
  root,
  configFile: false,
  logLevel: "error",
  ssr: { noExternal: ["@chess-2/engine-sdk"] },
  build: {
    ssr: root + "games/chess/wildcard/src/engine/balance.ts",
    outDir: root + ".qa/wildcard-balance",
    emptyOutDir: true,
    rollupOptions: { output: { entryFileNames: "balance.mjs" } },
  },
});
execFileSync(process.execPath, [root + ".qa/wildcard-balance/balance.mjs"], {
  cwd: root,
  stdio: "inherit",
});
