// Paired, loopback-only preview. Never load a filled .env or inherit delivery credentials.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { chessGames } from '../packages/game-registry/src/index.ts'

const portal = 'http://127.0.0.1:46521'
const chess = 'http://127.0.0.1:46522'
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) =>
  /^(path|systemroot|windir|comspec|pathext|tmp|temp|tmpdir|home|userprofile|localappdata|appdata|lang)$/i.test(name)))
if (process.argv.includes('--build')) {
  if (!process.env.npm_execpath) throw Error('Run npm run local:build')
  Object.assign(env, { VITE_IVA_LOCAL_PAIR: 'yes', RAYON_NUM_THREADS: '2', GOMAXPROCS: '2' })
  for (const game of chessGames) {
    env['VITE_' + game.gameId.toUpperCase().replaceAll('-', '_') + '_URL'] = chess + game.chess.route
  }
  for (const task of ['build:client', 'build:server', 'build:platform', 'build:portal', 'build:realtime-clients']) {
    const run = spawnSync(process.execPath, [process.env.npm_execpath, 'run', task], {env, stdio: 'inherit'})
    if (run.error) throw run.error
    if (run.status !== 0) process.exit(run.status || 1)
  }
  process.exit(0)
}

for (const path of ['dist-platform/main.js', 'apps/portal/dist/index.html', 'dist-server/main.js', 'dist/fms/index.html'])
  if (!existsSync(path)) throw Error('Run npm run local:build first')
const data = resolve('.runtime/portal-pair')
mkdirSync(data, {recursive:true})
const db = Object.fromEntries(chessGames.filter(g => g.chess.database)
  .map(g => [g.chess.database.environment, resolve(data, g.chess.database.file)]))
const children = []
let stopping = false
function stop() {
  stopping = true
  for (const child of children) if (child.exitCode === null && child.signalCode === null) child.kill()
}
function start(file, config) {
  const child = spawn(process.execPath, [file], {stdio:'inherit', env:{...env, ...config, NODE_ENV:'development'}})
  children.push(child)
  child.once('exit', code => {
    if (!stopping) {
      process.exitCode = code || 1
      stop()
    }
  })
  child.once('error', () => {process.exitCode = 1; stop()})
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
process.once('exit', stop)
start('dist-server/main.js', {...db, HOST:'127.0.0.1', PORT:new URL(chess).port, PUBLIC_ORIGIN:chess, STATIC_DIR:resolve('dist')})
start('dist-platform/main.js', {
  PLATFORM_HOST:'127.0.0.1', PLATFORM_PORT:new URL(portal).port, PORTAL_ORIGIN:portal,
  PLATFORM_DATABASE_PATH:resolve(data, 'portal.sqlite'), PLATFORM_LAB_DATABASE_PATH:resolve(data, 'games.sqlite'),
  PORTAL_DIST_DIRECTORY:resolve('apps/portal/dist'), TELEGRAM_ENABLED:'false', TELEGRAM_AUTH_ENABLED:'false',
  MAIL_MODE:'file', MAIL_FILE_DIRECTORY:resolve(data, 'mail'),
})
console.log('Local portal', portal + '/games', '· Chess', chess + '/fms/')
if (process.argv.includes('--check')) {
  try {
    const { checkPair } = await import('./portal-pair-check.mjs')
    await checkPair(portal, chess)
  } finally { stop() }
}
