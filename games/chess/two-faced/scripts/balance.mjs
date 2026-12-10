import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { isMainThread, Worker, workerData } from 'node:worker_threads'
import { build } from 'vite'

const root = fileURLToPath(new URL('../../../..', import.meta.url))
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()

async function executeJobs({ bundle, jobs, out }) {
  const { playGame } = await import(bundle)
  for (const { series, pair } of jobs) {
    for (const leg of [0, 1]) {
      const result = playGame(series, pair, leg)
      await writeFile(path.join(out, `${series}-${pair}-${leg}.json`), JSON.stringify(result), { flag: 'wx' })
    }
  }
}

function add(target, counts) {
  for (const [k, n] of Object.entries(counts)) target[k] = (target[k] ?? 0) + n
}

function summarize(games) {
  const tally = { white: 0, black: 0, draw: 0, limit: 0 }
  const reasons = {}, depths = {}, matrix = {}, promotionOptions = {}, whiteByPolicy = {}
  let nodes = 0, plies = 0, earlyGames = 0
  const pairs = new Map()
  for (const game of games) {
    tally[game.outcome]++
    nodes += game.nodes
    plies += game.plies
    earlyGames += Number(game.firstCheck !== null && game.firstCheck <= 16)
    add(reasons, { [game.reason]: 1 })
    add(depths, game.depths)
    add(promotionOptions, game.promotionOptions)
    add(whiteByPolicy[game.whitePolicy] ??= {}, { [game.outcome]: 1 })
    for (const [key, metrics] of Object.entries(game.matrix)) add(matrix[key] ??= {}, metrics)
    const pair = pairs.get(game.pair) ?? []
    pair.push(game.outcome)
    pairs.set(game.pair, pair)
  }
  // Estimate uncertainty at the experimental unit (pair). Both legs must end
  // under the rules; show all excluded stops separately in the series tally.
  const completed = [...pairs.values()].filter(p => p.length === 2 && !p.includes('limit'))
  const scores = completed.map(p => p.reduce((n, o) => n + (o === 'white' ? 1 : Number(o === 'draw') / 2), 0) / 2)
  const mean = scores.length ? scores.reduce((a, b) => a + b) / scores.length : null
  let rng = 7331
  const draw = () => { rng = (Math.imul(1664525, rng) + 1013904223) >>> 0; return rng / 4294967296 }
  const boot = []
  if (scores.length) {
    for (let b = 0; b < 4000; b++) {
      let sum = 0
      for (let j = 0; j < scores.length; j++) sum += scores[Math.floor(draw() * scores.length)]
      boot.push(sum / scores.length)
    }
    boot.sort((a, b) => a - b)
  }
  return { games: games.length, replayed: games.filter(g => g.replayed).length, tally, reasons, whiteByPolicy,
    completePairs: completed.length, pairedScore: mean, paired95: boot.length ? [boot[99], boot[3899]] : null,
    plies, nodes, depths, earlyGames, matrix, promotionOptions }
}

async function main() {
  const destination = process.argv[2]
  if (!destination) throw Error('Use: node games/chess/two-faced/scripts/balance.mjs OUTPUT_DIRECTORY [workers]')
  const out = path.resolve(destination)
  const workers = Number(process.argv[3] ?? 3)
  if (!Number.isInteger(workers) || workers < 1 || workers > 32) throw Error('Workers must be 1–32')
  if (out === root || out.startsWith(root + path.sep)) throw Error('Choose an output directory outside the checkout')
  await mkdir(out, { recursive: true })
  if ((await readdir(out)).length) throw Error('Choose an empty output directory')
  const core = 'games/chess/two-faced/src/core'
  const sourceFiles = [core + '/rules.ts', core + '/engine.ts', 'packages/engine-sdk/src']
  const changes = git('status', '--porcelain', '--', ...sourceFiles)
  if (changes) throw Error('Commit the tested core and adapter before measuring:\n' + changes)
  const revision = git('rev-parse', 'HEAD')
  const sources = Object.fromEntries(sourceFiles.map(f => [f, git('rev-parse', revision + ':' + f)]))
  const buildDir = await mkdtemp(path.join(os.tmpdir(), 'two-faced-balance-'))
  await build({ root, configFile: false, logLevel: 'error', build: {
    outDir: buildDir, emptyOutDir: false, target: 'node22', minify: false,
    lib: { entry: 'games/chess/two-faced/scripts/balance-runner.ts', formats: ['es'], fileName: () => 'runner.mjs' },
  } })
  const bundle = pathToFileURL(path.join(buildDir, 'runner.mjs')).href
  const { plan, pairedControls, probeQueenFinishes } = await import(bundle)
  const manifest = { revision, sources, plan, rules: 'two-faced@1', start: new Date().toISOString(),
    command: 'node games/chess/two-faced/scripts/balance.mjs OUTPUT_DIRECTORY ' + workers,
    decision: 'Investigate colour score outside 40–60% in both budgets for completed pairs, or repeatable one-piece tactic at both budgets in both policies. Exclude experimental stops from score. Report 95% pair bootstrap and per-policy results.' }
  await writeFile(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2), { flag: 'wx' })
  const controls = pairedControls()
  await writeFile(path.join(out, 'controls.json'), JSON.stringify(controls, null, 2))
  const jobs = []
  for (const series of ['main', 'deep']) for (let pair = 0; pair < plan[series].pairs; pair++) jobs.push({ series, pair })
  const threads = Array.from({ length: workers }, (_, index) => {
    const data = { bundle, jobs: jobs.filter((_, n) => n % workers === index), out }
    return new Worker(new URL(import.meta.url), { workerData: data })
  })
  try {
    await Promise.all(threads.map(thread => new Promise((resolve, reject) => {
      thread.once('error', reject)
      thread.once('exit', code => code === 0 ? resolve() : reject(Error('Worker exit ' + code)))
    })))
  } finally { await Promise.all(threads.map(t => t.terminate())) }
  const results = []
  for (const { series, pair } of jobs) for (const leg of [0, 1]) {
    const file = path.join(out, `${series}-${pair}-${leg}.json`)
    results.push(JSON.parse(await readFile(file, 'utf8')))
  }
  const summary = Object.fromEntries(['main', 'deep'].map(s => [s, summarize(results.filter(g => g.series === s))]))
  summary.mainOnDeepSeeds = summarize(results.filter(g => g.series === 'main' && g.pair < plan.deep.pairs))
  await writeFile(path.join(out, 'summary.json'), JSON.stringify(summary, null, 2))
  const probes = probeQueenFinishes(results)
  await writeFile(path.join(out, 'queen-probe.json'), JSON.stringify(probes, null, 2))
  for (const [series, s] of Object.entries(summary)) console.log(series, s.games, s.tally, 'replays', s.replayed)
}

if (isMainThread) await main()
else await executeJobs(workerData)
