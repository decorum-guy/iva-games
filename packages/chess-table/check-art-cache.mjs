import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { build } from 'vite'
import { chromium } from 'playwright'

// Optional argument: checkout with a built pre-migration chess server and client.
const root = process.cwd()
const previous = process.argv[2] && resolve(process.argv[2])
const scratch = await mkdtemp(join(tmpdir(), 'iva-chess-warm-cache-'))
const game = join(root, 'games/chess/wildcard')
const bare = '/assets/wildcard/atelier/'
const files = ['w-king.webp', 'pieces.glb']
const hash = (b) => createHash('sha256').update(b).digest('hex')
const holder = createServer().listen(0, '127.0.0.1')
await once(holder, 'listening')
const port = holder.address().port
await new Promise((resolve) => holder.close(resolve))
const origin = 'http://127.0.0.1:' + port
let running
async function stop() {
  if (running && running.exitCode === null) {
    const exited = once(running, 'exit')
    running.kill('SIGTERM')
    await exited
  }
}
async function start(checkout, dist) {
  await stop()
  running = spawn(process.execPath, [join(checkout, 'dist-server/main.js')], {
    cwd: scratch,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      HOST: '127.0.0.1',
      PORT: String(port),
      PUBLIC_ORIGIN: origin,
      STATIC_DIR: dist,
      DATABASE_PATH: join(scratch, 'rooms.sqlite'),
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  for (let i = 0; i < 100; i++) {
    if (running.exitCode !== null) throw Error('server failed')
    try {
      const health = await fetch(origin + '/api/health')
      if (!health.ok) throw Error('chess server health returned ' + health.status)
      return
    } catch (error) {
      if (error.cause?.code !== 'ECONNREFUSED') throw error
    }
    await delay(100)
  }
  throw Error('server did not start')
}
const browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio', '--disable-quic'] })
try {
  const ctx = await browser.newContext({ locale: 'ru-RU', viewport: { width: 1280, height: 800 } })
  await ctx.addInitScript(() => {
    if (location.protocol !== 'http:') return
    // Replay the same board entry without touching the HTTP cache.
    localStorage.clear()
    localStorage.setItem('iva.wildcard.preferences.v1', JSON.stringify({ lang: 'ru', view: '3d', volume: 0, level: 1 }))
  })
  const page = await ctx.newPage()
  const network = await ctx.newCDPSession(page)
  await network.send('Network.enable')
  const served = new Set(),
    requests = new Map(),
    disk = new Set()
  network.on('Network.requestWillBeSent', (e) => requests.set(e.requestId, e.request.url))
  network.on('Network.requestServedFromCache', (e) => served.add(e.requestId))
  network.on('Network.responseReceived', (e) => {
    if (e.response.fromDiskCache || e.response.fromPrefetchCache) disk.add(e.response.url)
  })
  const resources = new Map()
  page.on('response', (response) => {
    const path = new URL(response.url()).pathname
    for (const name of files) if (path === bare + name) resources.set(name, response)
  })
  async function observe(label, expected, { versioned, cached = false, policy }) {
    await page.goto('about:blank')
    served.clear()
    requests.clear()
    disk.clear()
    resources.clear()
    await page.goto(origin + '/wildcard/')
    await page.getByRole('button', { name: 'С другом', exact: true }).click()
    await page.getByRole('button', { name: 'На одном устройстве', exact: true }).click()
    await page.getByRole('button', { name: 'Показать мою руку', exact: true }).click()
    await page.locator('.wc-board-3d[data-model=sculpted] canvas').waitFor()
    await page.locator('.view-switch').click()
    const icon = page.locator('.board-wrap>.wc-board-2d img[src*="w-king.webp"]').first()
    await icon.evaluate((im) => im.decode())
    const pixels = await icon.evaluate(async (im) => {
      const el = document.createElement('canvas')
      el.width = el.height = 64
      const g = el.getContext('2d')
      g.drawImage(im, 0, 0, 64, 64)
      return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', g.getImageData(0, 0, 64, 64).data)))
    })
    const observed = []
    for (const [i, name] of files.entries()) {
      const r = resources.get(name)
      assert(r, name + ' missing on ' + label)
      const url = new URL(r.url()),
        sha = hash(await r.body())
      assert.equal(sha, expected[i])
      assert.equal(url.searchParams.get('v'), versioned ? sha : null)
      assert.equal(r.headers()['cache-control'], policy)
      const hit = disk.has(r.url()) || [...served].some((id) => requests.get(id) === r.url())
      if (cached) assert(hit, 'uncached ' + url.href)
      observed.push({ file: files[i], url: r.url(), sha, hit })
    }
    console.log(JSON.stringify({ label, observed, pixels: Buffer.from(pixels).toString('hex') }))
    await page.goto('about:blank')
    return Buffer.from(pixels).toString('hex')
  }
  const original = await Promise.all(files.map((name) => readFile(join(game, 'public', bare, name))))
  const first = original.map(hash)
  if (previous) {
    await start(previous, join(previous, 'dist'))
    const old = await Promise.all(files.map(async (name) => hash(await readFile(join(previous, 'dist', bare, name)))))
    await observe('previous immutable bare paths', old, {
      versioned: false,
      policy: 'public, max-age=31536000, immutable',
    })
  }
  await start(root, join(root, 'dist'))
  const firstPixels = await observe('first revision', first, {
    versioned: true,
    policy: 'public, max-age=31536000, immutable',
  })
  await observe('same edition from warm browser', first, {
    versioned: true,
    cached: true,
    policy: 'public, max-age=31536000, immutable',
  })
  // Rebuild real artwork in a temporary public directory. Keep both game modes playable.
  const painting = join(scratch, 'repainted-public')
  await cp(join(game, 'public'), painting, { recursive: true })
  await cp(join(painting, bare, 'b-king.webp'), join(painting, bare, files[0]))
  const mesh = original[1]
  const size = mesh.readUInt32LE(12)
  // Add legal glTF metadata without changing the model nodes expected by the game.
  const gltf = JSON.parse(mesh.toString('utf8', 20, 20 + size))
  gltf.asset.extras = { warmCacheComparison: true }
  const json = Buffer.from(JSON.stringify(gltf))
  const chunk = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)])
  const changed = Buffer.concat([mesh.subarray(0, 20), chunk, mesh.subarray(20 + size)])
  changed.writeUInt32LE(changed.length, 8)
  changed.writeUInt32LE(chunk.length, 12)
  await writeFile(join(painting, bare, files[1]), changed)
  const dist = join(scratch, 'new')
  await build({
    root: game,
    configFile: join(game, 'vite.config.ts'),
    publicDir: painting,
    build: { outDir: dist, emptyOutDir: true },
    logLevel: 'error',
  })
  const second = await Promise.all(files.map(async (name) => hash(await readFile(join(painting, bare, name)))))
  assert(second.every((v, i) => v !== first[i]))
  await start(root, dist)
  const changedPixels = await observe('repainted edition using the same profile', second, {
    versioned: true,
    policy: 'public, max-age=31536000, immutable',
  })
  assert.notEqual(changedPixels, firstPixels)
  for (const [i, name] of files.entries()) {
    for (const suffix of ['', '?v=' + first[i]])
      assert.equal(
        (await fetch(origin + bare + name + suffix, { method: 'HEAD' })).headers.get('cache-control'),
        'no-cache',
      )
  }
  await observe('repainted edition from warm browser', second, {
    versioned: true,
    cached: true,
    policy: 'public, max-age=31536000, immutable',
  })
} finally {
  await browser.close()
  await stop()
  await rm(scratch, { recursive: true, force: true })
}
