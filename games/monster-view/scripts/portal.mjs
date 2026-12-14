// Run from this workspace after build:platform and build:portal.
// Uses the real platform and the built portal, including ordinary guest links.
// There is no outbound delivery. Local mail stays inside this private run.
import { access, cp, mkdir, mkdtemp, readdir, realpath, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../../',import.meta.url))
const host = '127.0.0.1'
const args = process.argv.slice(2)
const override = args.find(a => a.startsWith('--dist='))?.slice(7)
const chosen = Number(args.find(a => a !== '--temp' && !a.startsWith('--dist=')) ?? 0)
if (!Number.isInteger(chosen) || chosen < 0 || chosen > 65535 || (chosen && chosen < 1024)) throw Error('Invalid local port')
let entry = path.join(root,'dist-platform/main.js')
let dist = override ? path.resolve(override) : path.join(root,'apps/portal/dist')
await Promise.all([access(entry),access(path.join(dist,'index.html'))])
// A busy workspace disk can exhaust the platform's worker startup window.
// Copy the built code before starting the server and reserving the port.
// Large, unrelated games' media directories stay in the original build.
const temp = args.includes('--temp') ? await mkdtemp(path.join(tmpdir(),'iva-monster-view-')) : null
if (temp && !override) {
  console.log('Готовим локальную копию / Preparing local preview')
  const portal = path.join(temp,'portal')
  const server = path.join(temp,'dist-platform')
  const link = (source,dest) => symlink(source,dest,process.platform === 'win32' ? 'junction' : 'dir')
  await link(await realpath(path.join(root,'node_modules')),path.join(temp,'node_modules'))
  await cp(path.dirname(entry),server,{ recursive:true })
  await mkdir(portal)
  const files = await readdir(dist,{ withFileTypes:true })
  for (const file of files) {
    const source = path.join(dist,file.name), target = path.join(portal,file.name)
    if (file.isDirectory() && file.name !== 'assets') await link(source,target)
    else if (file.isFile() || file.isDirectory()) await cp(source,target,{ recursive:true })
  }
  // In production /play is mounted separately. The local catalogue
  // only needs these two static covers from the other public builds.
  if (!files.some(f => f.name.toLowerCase() === 'play')) {
    for (const [game,cover] of [['forpost','assets/forpost/cover.svg'],['tyaga','assets/tyaga/covers/valley.svg']]) {
      await cp(path.join(root,'games',game,'public',cover),path.join(portal,'play',game,cover))
    }
  }
  entry = path.join(server,'main.js')
  dist = portal
}
const probe = createServer()
await new Promise((ok,fail) => probe.once('error',fail).listen({ host, port:chosen, exclusive:true },ok))
const { port } = probe.address()
await new Promise((ok) => probe.close(ok))

const dir = path.join(root,'.qa','monster-view','runtime',String(port))
await mkdir(dir,{ recursive:true })
const data = temp ?? dir
const origin = 'http://' + host + ':' + port
const child = spawn(process.execPath,[entry],{
  cwd:root, windowsHide:true, stdio:['ignore','pipe','inherit'],
  env:{
    SystemRoot:process.env.SystemRoot, TEMP:process.env.TEMP, TMP:process.env.TMP, TMPDIR:process.env.TMPDIR,
    NODE_ENV:'development', PLATFORM_HOST:host, PLATFORM_PORT:String(port), PORTAL_ORIGIN:origin,
    PLATFORM_DATABASE_PATH:path.join(data,'players.sqlite'), PLATFORM_LAB_DATABASE_PATH:path.join(data,'matches.sqlite'),
    PORTAL_DIST_DIRECTORY:dist, MAIL_MODE:'file', MAIL_FILE_DIRECTORY:path.join(dir,'mail'),
    TELEGRAM_ENABLED:'false', TELEGRAM_AUTH_ENABLED:'false',
  },
})
let ready = false
child.stdout.setEncoding('utf8')
child.stdout.on('data', line => {
  process.stdout.write(line)
  if (!ready && line.includes('platform listening')) {
    ready = true
    console.log('Monster View · ' + origin + '/games · pid ' + child.pid)
    console.log('q + Enter · остановить тестовый сервер / stop the local server')
  }
})
const stop = () => { if (!child.killed && child.exitCode === null) child.kill('SIGTERM') }
process.once('SIGINT',stop)
process.once('SIGTERM',stop)
process.once('exit',stop)
child.once('exit',(code) => {
  process.exitCode = child.killed ? 0 : (code ?? 1)
  process.stdin.pause()
})
process.stdin.on('data',(data) => { if (data.toString().trim() === 'q') stop() })
