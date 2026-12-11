import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { isMainThread, Worker, workerData } from 'node:worker_threads'
import { build } from 'vite'

const root = fileURLToPath(new URL('../../../../', import.meta.url))
const runner = 'games/chess/right-of-passage/scripts/exit-balance-runner.ts'
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()

async function execute({ bundle, jobs, out }) {
  const { play } = await import(bundle)
  for (const job of jobs) {
    const result = play(job)
    await writeFile(join(out, [job.sample, job.profile, job.id].join('.') + '.json'), JSON.stringify(result), { flag: 'wx' })
  }
}

async function start() {
  const [baselinePath, destination, workerCount = '5', suite = 'initial'] = process.argv.slice(2)
  if (!baselinePath || !destination || !['initial', 'fresh'].includes(suite)) {
    throw Error('Usage: exit-balance.mjs BASELINE_DIRECTORY NEW_OUTPUT_DIRECTORY [WORKERS] [initial|fresh]')
  }
  const count = Number(workerCount)
  if (!Number.isInteger(count) || count < 1 || count > 10) throw Error('Worker count must be between 1 and 10')
  const out = resolve(destination)
  await mkdir(out, { recursive: true })
  if ((await readdir(out)).length) throw Error('Output directory must be empty')
  const baseline = resolve(baselinePath)
  const files = await readdir(baseline)
  const traces = await Promise.all(files.filter(file => /^deeper(?:Race)?-\d+-[01]\.json$/.test(file)).sort().map(async file =>
    JSON.parse(await readFile(join(baseline, files.includes('extension-' + file) ? 'extension-' + file : file), 'utf8'))))
  if (traces.length !== 72) throw Error('The comparison uses all 72 of the original 768-node traces')
  const temp = await mkdtemp(join(tmpdir(), 'diplomat-exit-study-'))
  try {
    await build({ root, configFile: false, logLevel: 'error', build: {
      target: 'node22', outDir: temp, minify: false,
      lib: { entry: runner, formats: ['es'], fileName: () => 'study.mjs' },
    } })
    const bundle = pathToFileURL(join(temp, 'study.mjs')).href
    const { checkBaseline, controls, diagnose, jobs, confirmationJobs, profiles } = await import(bundle)
    checkBaseline(traces)
    const diagnosis = diagnose(traces)
    const plan = suite === 'fresh' ? confirmationJobs(profiles) : jobs(traces, profiles)
    const sourceNames = ['src/core/rules.ts', 'src/core/engine.ts', 'scripts/exit-balance-diagnosis.ts',
      'scripts/exit-balance-variants.ts', 'scripts/exit-balance-runner.ts', 'scripts/exit-balance.mjs']
    const sources = Object.fromEntries(await Promise.all(sourceNames.map(async name => [
      name, createHash('sha256').update(await readFile(join(root, 'games/chess/right-of-passage', name))).digest('hex'),
    ])))
    await writeFile(join(out, 'manifest.json'), JSON.stringify({
      baseRevision: git('rev-parse', 'HEAD'), suite, sources, profiles, controls: controls(), baseline: traces.length,
      jobs: plan.length, series: suite === 'initial'
        ? { openingNodes: 768, openingLimit: 440, stalledNodes: 1536, stalledLimit: 160 }
        : { openingNodes: 1536, openingLimit: 440 },
    }, null, 2))
    await writeFile(join(out, 'diagnosis.json'), JSON.stringify(diagnosis, null, 2))
    const results = traces.map(trace => Object.fromEntries(Object.entries(trace).filter(([field]) => field !== 'tape')))
    await writeFile(join(out, 'baseline.json'), JSON.stringify(results))
    console.log('Verified baseline and scheduled', plan.length, 'games:', out)
    const workers = Array.from({ length: count }, (_, n) =>
      new Worker(new URL(import.meta.url), { workerData: { bundle, jobs: plan.filter((_, i) => i % count === n), out } }))
    try {
      await Promise.all(workers.map(worker => new Promise((ok, reject) => {
        worker.once('error', reject)
        worker.once('exit', code => code === 0 ? ok() : reject(Error('Worker exited ' + code)))
      })))
    } finally { await Promise.all(workers.map(worker => worker.terminate())) }
    console.log('Completed', plan.length, 'replayed games')
  } finally { await rm(temp, { recursive: true, force: true }) }
}

await (isMainThread ? start() : execute(workerData))
