import { build } from 'vite';
import { resolve, dirname } from 'node:path';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const target = resolve(process.argv[2] || '.qa/TIDEBREAK.html');
const entry = resolve(root, 'games/tidebreak/standalone.tsx');
const result = await build({
  configFile: false,
  root,
  publicDir: false,
  logLevel: 'error',
  plugins: [
    {
      name: 'tidebreak-offline',
      resolveId(id) {
        if (id === entry) return entry;
      },
      load(id) {
        if (id === entry)
          return `
        import { createRoot } from 'react-dom/client';
        import '@fontsource-variable/manrope';
        import Game from './src/Game';
        createRoot(document.querySelector('#root')).render(<Game/>);
      `;
      },
    },
  ],
  build: {
    write: false,
    assetsInlineLimit: 10000000,
    cssCodeSplit: false,
    reportCompressedSize: false,
    rolldownOptions: { input: entry, output: { format: 'iife', codeSplitting: false } },
  },
});
const output = result.output;
const js = output.filter((v) => v.type === 'chunk');
const assets = output.filter((v) => v.type === 'asset');
assert.equal(js.length, 1);
assert.equal(assets.length, 1);
assert.ok(assets[0].fileName.endsWith('.css'));
const licenses = await Promise.all(
  ['three', 'react', 'react-dom', 'scheduler', '@fontsource/roboto-condensed', '@fontsource-variable/manrope'].map(
    async (name) => name + '\n' + (await readFile(resolve(root, 'node_modules', name, 'LICENSE'), 'utf8')),
  ),
);
const html = `<!doctype html>
<html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#080e18">
<title>TIDEBREAK • Iva Games</title>
<style>body{margin:0;background:#080e18} ${assets[0].source}</style></head>
<body><div id="root"></div><script>${js[0].code.replaceAll('</script', '<\\/script')}</script>
<!-- Third-party notices
${licenses.join('\n\n')}
-->
</body></html>`;
await mkdir(dirname(target), { recursive: true });
await writeFile(target, html);
console.log(target, Buffer.byteLength(html));
