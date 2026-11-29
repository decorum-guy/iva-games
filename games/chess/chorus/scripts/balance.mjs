import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../../../../", import.meta.url));
execFileSync(
  process.execPath,
  [
    "node_modules/vite/bin/vite.js",
    "build",
    "--config",
    "games/chess/chorus/vite.balance.config.ts",
  ],
  { cwd: root, stdio: "inherit" },
);
execFileSync(process.execPath, [".qa/chorus-balance/balance.mjs"], {
  cwd: root,
  stdio: "inherit",
});
