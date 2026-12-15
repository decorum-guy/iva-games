// Local test entry for Node 24 and 26. Anchor every rule to this checkout.
// Its parent directory may itself be named walking-crowns. In particular,
// never reinterpret a CommonJS dependency's require('./database') as TS.
import { readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const kit = new URL('../../../packages/session-kit/src/', import.meta.url).href;
const folders = [kit, new URL('../src/', import.meta.url).href, new URL('../tests/', import.meta.url).href];
const require = createRequire(import.meta.url);
registerHooks({
  resolve(name, context, next) {
    const parent = context.parentURL;
    if (parent?.endsWith('.ts') && folders.some(root => parent.startsWith(root)) &&
        /^\.{1,2}\//.test(name) && !/\.[a-z]+$/i.test(name)) {
      return next(name + '.ts', context);
    }
    return next(name, context);
  },
  load(url, context, next) {
    if (!url.startsWith(kit) || !url.endsWith('.ts')) return next(url, context);
    // SessionError uses a parameter property. Native type stripping cannot
    // erase it, and Node 26 removed the transform CLI flag.
    const ts = require('typescript');
    const fileName = fileURLToPath(url);
    const { outputText } = ts.transpileModule(readFileSync(fileName, 'utf8'), {
      fileName,
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return { format: 'module', source: outputText, shortCircuit: true };
  },
});
