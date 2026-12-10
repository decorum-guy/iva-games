import { build } from "vite";
import { cp, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL(".", import.meta.url));
const portal = process.argv.includes("--portal");
const dist = portal
  ? join(root, "../../apps/portal/dist/playtests/a-bell-for-two")
  : join(root, "dist");
const mime = {
  webp: "image/webp",
  png: "image/png",
  woff: "font/woff",
  ogg: "audio/ogg",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  glb: "model/gltf-binary",
  svg: "image/svg+xml",
};
await build({
  root,
  configFile: false,
  base: "./",
  publicDir: false,
  build: {
    target: "es2022",
    cssCodeSplit: false,
    assetsInlineLimit: 0,
    outDir: dist,
    emptyOutDir: true,
    rollupOptions: { input: join(root, "index.html") },
  },
});
await cp(join(root, "assets"), join(dist, "assets"), { recursive: true });
await cp(join(root, "music.html"), join(dist, "music.html"));
await cp(join(root, "music-page.js"), join(dist, "music-page.js"));
await cp(join(root, "assets/ui/bell.ico"), join(dist, "favicon.ico"));
const revision = process.env.BELL_BUILD_REVISION;
if (revision) {
  if (!/^[0-9a-f]{40}$/.test(revision)) throw new Error("Invalid game commit");
  await writeFile(
    join(dist, "build.json"),
    JSON.stringify({ game: "a-bell-for-two", revision }, null, 2) + "\n",
  );
}
// The standalone download embeds all media. The hosted game streams the same assets.
if (!portal) await buildPortable();

async function buildPortable() {
  const embedded = {};
  async function gather(dir, prefix = "") {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const key = prefix + entry.name,
        file = join(dir, entry.name);
      if (entry.isDirectory()) await gather(file, key + "/");
      else if (mime[entry.name.split(".").pop()]) {
        embedded[key] =
          "data:" +
          mime[entry.name.split(".").pop()] +
          ";base64," +
          (await readFile(file)).toString("base64");
      }
    }
  }
  await gather(join(root, "assets"));
  let html = await readFile(join(dist, "index.html"), "utf8");
  const jsTag = html.match(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/);
  const cssTag = html.match(
    /<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/,
  );
  const js = await readFile(join(dist, jsTag[1]), "utf8");
  const css = await readFile(join(dist, cssTag[1]), "utf8");
  html = html
    .replace(jsTag[0], "")
    .replace(cssTag[0], () => "<style>" + css + "</style>");
  const inline = (s) => s.replace(/<\/script/gi, "<\\/script");
  html = html.replace(
    "</body>",
    () =>
      "<script>globalThis.BELL_ASSETS=" +
      JSON.stringify(embedded) +
      '</script><script type="module">' +
      inline(js) +
      "</script></body>",
  );
  const downloads = join(root, ".qa", "portable");
  await mkdir(downloads, { recursive: true });
  await writeFile(join(downloads, "A Bell for Two.html"), html);
  console.log(
    "Portable edition written to",
    join(downloads, "A Bell for Two.html"),
  );
}
