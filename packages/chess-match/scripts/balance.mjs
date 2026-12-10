import { build } from 'vite'
import { execFile } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
const [game, pairsText = '96', nodesText = '100', limitText = '150', startText = '1', jobsText = '3'] = process.argv.slice(2)
if (!['market','seam','impostor'].includes(game)) throw Error('Expected market, seam or impostor')
const pairs = Number(pairsText), nodes = Number(nodesText), limit = Number(limitText), start = Number(startText)
const workers = Math.min(pairs, Number(jobsText))
if (![pairs, nodes, limit, start, workers].every(n => Number.isSafeInteger(n) && n > 0)) throw Error('Invalid series parameters')
const directory = await mkdtemp(join(tmpdir(), 'iva-match-series-'))
const entry = fileURLToPath(new URL('./series.ts', import.meta.url))
const run = promisify(execFile)
try {
  await build({ configFile: false, logLevel: 'error', ssr: { noExternal: ['@chess-2/engine-sdk'] },
    build: { ssr: entry, outDir: directory, emptyOutDir: true, rolldownOptions: { output: { entryFileNames: 'series.mjs' } } } })
  const results = await Promise.all(Array.from({ length: workers }, (_, index) => {
    const from = Math.floor(pairs * index / workers), to = Math.floor(pairs * (index + 1) / workers)
    return run(process.execPath, [join(directory, 'series.mjs'), game, String(start + from), String(to - from), nodesText, limitText])
  }))
  const counts = {}
  for (const result of results) for (const [k,v] of Object.entries(JSON.parse(result.stdout))) counts[k] = (counts[k] ?? 0) + v
  console.log(JSON.stringify({ runner: basename(entry), game, start, pairs, nodeBudget: nodes, limit, ...counts }))
} finally { await rm(directory, { recursive: true, force: true }) }
