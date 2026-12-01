import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));
const output = resolve(process.argv[2] ?? '.qa/grass-demo/playable/Высота травы — демо.html');
const result = await build({
  root,
  configFile: false,
  build: { write: false, assetsInlineLimit: Number.MAX_SAFE_INTEGER, modulePreload: false },
});
const { output: files } = result;
const html = files.find(file => file.fileName === 'index.html');
const scripts = files.filter(file => file.type === 'chunk');
const styles = files.filter(file => file.fileName.endsWith('.css'));
if (!html || files.length !== 3 || scripts.length !== 1 || !scripts[0].isEntry ||
    scripts[0].imports.length || scripts[0].dynamicImports.length || styles.length !== 1)
  throw new Error('Expected one HTML page, one self-contained script and one stylesheet');
const script = /<script type="module"[^>]* src="[^"]+"><\/script>/;
const stylesheet = /<link rel="stylesheet"[^>]* href="[^"]+">/;
const original = String(html.source);
if (!script.test(original) || !stylesheet.test(original)) throw new Error('Missing Vite entry tags');
const license = await readFile(new URL('../../../node_modules/three/LICENSE', import.meta.url), 'utf8');
const page = original
  .replace('<!doctype html>', () => '<!doctype html>\n<!-- Three.js\n' + license + '\n-->')
  .replace(script, () => '<script type="module">\n' + scripts[0].code.replace(/<\/script/gi, '<\\/script') + '\n</script>')
  .replace(stylesheet, () => '<style>\n' + styles[0].source + '\n</style>');
await mkdir(dirname(output), { recursive: true });
await writeFile(output, page);
console.log(output, Buffer.byteLength(page) + ' bytes');
