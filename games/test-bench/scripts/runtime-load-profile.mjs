/** Private combined load: six real browser hosts, thirty labelled server bots,
 * actual built production workers, PlatformService HTTP/WS and on-disk SQLite.
 * No injected gameplay state, manual ticks, replaced sends or production writes.
 */
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync, fork } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, writeFile, appendFile, symlink } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { availableParallelism, cpus, platform as osPlatform, release, totalmem } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { build } from 'vite';
import { chromium, expect } from '@playwright/test';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const args = process.argv.slice(2), option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
if (!args.includes('--run')) {
  process.stdout.write('Explicit --run measures 15 real seconds of six racing six-seat rooms, six actual Chromium 2D/low hosts and thirty labelled bots.\nOptions: --source-ref SHA --label combined-6x6 --port 4391 --browser /usr/bin/chromium\n');
  process.exit(0);
}
const acceptedSource = option('--source-ref', 'HEAD'), label = option('--label', 'combined-6x6'), port = Number(option('--port', '4391'));
const browserPath = option('--browser', null), sampleMs = 15000;
assert.match(label, /^[a-zA-Z0-9_-]+$/); assert.ok(Number.isInteger(port) && port > 1024 && port < 65536);
const sourcePaths = ['games/test-bench/src', 'games/test-bench/public', 'games/test-bench/assets-manifest.json', 'games/test-bench/package.json',
  'apps/platform/src', 'apps/portal/src', 'packages/session-kit/src', 'packages/game-registry/src', 'packages/game-registry/games.json',
  'packages/telegram-transport/src', 'package.json', 'package-lock.json', 'vite.platform.config.ts', 'apps/portal/vite.config.ts'];
execFileSync('git', ['diff', '--exit-code', acceptedSource, '--', ...sourcePaths], { cwd: ROOT, stdio: 'pipe' });
const dirtyFiles = execFileSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n').filter(Boolean);
assert.deepEqual(dirtyFiles, [], 'Commit the immutable profile candidate before measuring');
const base = join(ROOT, '.qa/test-bench-load'); await mkdir(base, { recursive: true, mode: 0o700 });
const directory = await mkdtemp(join(base, `${label}-`)), copied = join(directory, 'source'), portal = join(directory, 'portal'), built = join(directory, 'dist-platform');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const report = { label, classification: 'Automated combined server/browser load; six account controllers and thirty explicit bots; not human play, completed cups, 3D FPS, consumer-device or VPS capacity',
  humanPlaytest: false, physicalDevice: false, actualListening: false, fullCups: 0, threeDFpsMeasured: false, productionCapacityMeasured: false,
  sourceSha: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(),
  acceptedProductSource: execFileSync('git', ['rev-parse', acceptedSource], { cwd: ROOT, encoding: 'utf8' }).trim(), productMatchesAcceptedSource: true, dirtyFiles,
  startedAt: new Date().toISOString(), settings: { rooms: 6, seats: 36, bots: 30, accounts: 6, browserProcesses: 3, browserContexts: 6,
    sampleMs, renderer: 'Actual Canvas2D', selectedQualityPreference: 'low (Canvas2D reports not-applicable)', network: 'Isolated loopback without latency injection', hostInput: 'Normal native Space/neutral brake on the starting pad; cargo remains at the loading rack', setupUsesNormalApi: true,
    manualTicks: 0, gameplayStateWritesFromInstrumentation: 0, replacedWebSocketSends: false,
    renderInstrumentation: 'Native Canvas2D full-background fillRect invocation counter; unchanged parameters/ordering, not completed GPU paints or device FPS' },
  sourceHashes: {}, buildHashes: {}, checks: [], failures: [], directory };
const log = data => process.stdout.write(JSON.stringify({ label, ...data }) + '\n');
const check = (name, details = {}) => { report.checks.push({ name, ...details }); log({ check: name, ...details }); };
async function hashPath(path, target, root, key = path) {
  for (const entry of (await readdir(join(root, path), { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.isDirectory()) await hashPath(`${path}/${entry.name}`, target, root, `${key}/${entry.name}`);
    else if (entry.isFile()) target[`${key}/${entry.name}`] = hash(await readFile(join(root, path, entry.name)));
  }
}
for (const path of sourcePaths) {
  if (/\.(json|ts)$/.test(path)) report.sourceHashes[path] = hash(await readFile(join(ROOT, path)));
  else await hashPath(path, report.sourceHashes, ROOT);
}
for (const path of ['games/test-bench/src', 'apps/platform/src', 'packages/session-kit/src', 'packages/game-registry/src', 'packages/game-registry/games.json', 'packages/telegram-transport/src']) {
  await cp(join(ROOT, path), join(copied, path), { recursive: true });
}
// Resolve the game's actual nested Rapier dependency, never root Rapier0.12.
const nested = join(ROOT, 'games/test-bench/node_modules'), rapier = join(nested, '@dimforge/rapier3d-compat');
const rapierPackage = JSON.parse(await readFile(join(rapier, 'package.json'), 'utf8'));
assert.equal(rapierPackage.version, '0.19.3', 'Private source copy must resolve the pinned game physics package');
await symlink(nested, join(copied, 'games/test-bench/node_modules'), 'dir');
const rapierEntry = join(rapier, rapierPackage.module ?? rapierPackage.main);
report.pinnedRapier = { version: rapierPackage.version, entry: rapierEntry, sha256: hash(await readFile(rapierEntry)), copiedTreeResolution: 'Private game node_modules symlink plus explicit exact package alias' };
await cp(join(ROOT, 'apps/portal/dist'), portal, { recursive: true, dereference: true });
await cp(join(ROOT, 'dist-platform'), built, { recursive: true, dereference: true });
await hashPath('portal', report.buildHashes, directory, 'apps/portal/dist'); await hashPath('dist-platform', report.buildHashes, directory);
report.sourceTreeSha256 = hash(JSON.stringify(report.sourceHashes)); report.builtTreeSha256 = hash(JSON.stringify(report.buildHashes));
report.environment = { node: process.version, os: `${osPlatform()} ${release()}`, availableParallelism: availableParallelism(), cpuModel: cpus()[0]?.model,
  logicalCpus: cpus().length, totalMemoryBytes: totalmem(), cpuMax: await readFile('/sys/fs/cgroup/cpu.max', 'utf8').catch(() => null), memoryMax: await readFile('/sys/fs/cgroup/memory.max', 'utf8').catch(() => null) };
const scriptDir = dirname(fileURLToPath(import.meta.url));
let entryText = await readFile(join(scriptDir, 'runtime-load-entry.ts.template'), 'utf8');
for (const [token, path] of Object.entries({ __PLATFORM_SERVICE__: 'apps/platform/src/service.ts', __PLATFORM_HTTP__: 'apps/platform/src/http.ts', __PLATFORM_CONFIG__: 'apps/platform/src/config.ts', __BENCH_RUNTIME__: 'games/test-bench/src/runtime.ts' })) entryText = entryText.replace(token, join(copied, path));
const entry = join(directory, 'server-entry.ts'), out = join(directory, 'compiled'); await writeFile(entry, entryText);
const aliases = [{ find: '@iva-games/session-kit/http', replacement: join(copied, 'packages/session-kit/src/http.ts') },
  { find: '@iva-games/session-kit', replacement: join(copied, 'packages/session-kit/src/index.ts') },
  { find: '@iva-games/game-registry', replacement: join(copied, 'packages/game-registry/src/index.ts') },
  { find: '@iva-games/telegram-transport', replacement: join(copied, 'packages/telegram-transport/src/index.ts') },
  { find: /^@dimforge\/rapier3d-compat$/, replacement: rapierEntry }];
await build({ root: ROOT, configFile: join(ROOT, 'vite.platform.config.ts'), logLevel: 'error', resolve: { alias: aliases },
  build: { ssr: entry, outDir: out, emptyOutDir: true, minify: false, rollupOptions: { input: entry, output: { entryFileNames: 'server.mjs' } } } });
report.measurementEntrypointSha256 = hash(await readFile(join(out, 'server.mjs')));
report.harnessHashes = { runner: hash(await readFile(fileURLToPath(import.meta.url))), entryTemplate: hash(await readFile(join(scriptDir, 'runtime-load-entry.ts.template'))) };
let child, childExit, requestId = 0, measuring = false; const pendingIpc = new Map(), browserServers = [], peers = [];
let readyResolve, readyReject; const ready = new Promise((resolveReady, rejectReady) => { readyResolve = resolveReady; readyReject = rejectReady; });
function bounded(promise, name, timeout = 15000) {
  let timer; return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`Timed out: ${name}`)), timeout); })]).finally(() => clearTimeout(timer));
}
function ipc(type, values = {}) {
  const id = ++requestId;
  return bounded(new Promise((resolveReply, reject) => { pendingIpc.set(id, { resolve: resolveReply, reject }); child.send({ id, type, ...values }); }), `private ${type}`).finally(() => pendingIpc.delete(id));
}
async function until(predicate, name, timeout = 20000) {
  const deadline = performance.now() + timeout;
  while (performance.now() < deadline) { const value = await predicate(); if (value) return value; for (const peer of peers) if (peer.failure) throw peer.failure; await delay(30); }
  throw new Error(`Timed out: ${name}`);
}
let origin = '', mailbox = '';
class Account {
  cookie = ''; csrf = ''; user;
  async request(path, body) {
    const response = await fetch(origin + '/api/platform/v1' + path, { method: body === undefined ? 'GET' : 'POST', signal: AbortSignal.timeout(10000),
      headers: { Cookie: this.cookie, ...(body === undefined ? {} : { Origin: origin, 'Content-Type': 'application/json', 'X-CSRF-Token': this.csrf }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const cookie = response.headers.getSetCookie().find(value => value.startsWith('iva_dev_session=')); if (cookie) this.cookie = cookie.split(';')[0];
    const result = await response.json(); assert.ok(response.ok, `${path}: HTTP${response.status} ${result.error?.code ?? ''}`);
    if (path === '/session') this.csrf = result.csrfToken; return result;
  }
  async register(handle) {
    await this.request('/session'); const email = `${handle}@example.test`;
    const created = await this.request('/auth/register', { email, handle, displayName: handle, password: 'Isolated combined Test Bench load fixture' }); await this.request('/session');
    let token;
    for (const file of await readdir(mailbox)) { const text = await readFile(join(mailbox, file), 'utf8'); if (!text.startsWith(`To: ${email}\n`)) continue;
      const url = text.match(/https?:\/\/[^\s]+\/verify\?token=[^\s]+/)?.[0]; if (url) token = new URL(url).searchParams.get('token'); }
    assert.ok(token, 'Use only the isolated file mailbox'); await this.request('/auth/verify', { token });
    const session = await this.request('/session'); assert.equal(session.user.emailVerified, true); this.user = created.user;
  }
}
function displayInstrumentation() {
  // Only isolated presentation preferences are seeded. No account, room,
  // gameplay state, clocks or WebSocket methods are modified in the page.
  localStorage.setItem('iva.test-bench.preferences.v1', JSON.stringify({ locale: 'ru', renderer: '2d', quality: 'low', volume: 0, music: 0, reducedMotion: true, effects: false, textScale: 100 }));
  const metrics = { drawInvocations: 0, firstDrawAt: null, lastDrawAt: null };
  window.__benchLoadRendering = metrics;
  const fill = CanvasRenderingContext2D.prototype.fillRect;
  CanvasRenderingContext2D.prototype.fillRect = function (...parameters) {
    if (this.canvas.classList.contains('tb-scene-canvas') && parameters[0] === 0 && parameters[1] === 0 && parameters[2] === Number(this.canvas.dataset.cssWidth) && parameters[3] === Number(this.canvas.dataset.cssHeight)) {
      metrics.drawInvocations++; metrics.firstDrawAt ??= performance.now(); metrics.lastDrawAt = performance.now();
    }
    return fill.apply(this, parameters);
  };
}
function observe(page, room, account, index) {
  const peer = { page, room, account, label: `M${index + 1}`, snapshot: null, receivedAt: 0, snapshots: 0, bytes: 0, inputs: 0, lastSentSeq: -1,
    lastSent: null, inputTimes: [], ackDelays: [], pendingInputs: new Map(), sockets: 0, closes: 0, failure: null, errors: [] };
  const fail = error => { peer.failure ??= error instanceof Error ? error : new Error(String(error)); };
  page.on('pageerror', fail); page.on('response', response => { if (new URL(response.url()).pathname.startsWith('/api/platform/') && response.status() >= 400) fail(`${peer.label} HTTP${response.status()} ${new URL(response.url()).pathname}`); });
  page.on('requestfailed', request => { if (request.failure()?.errorText !== 'net::ERR_ABORTED') fail(`${peer.label} request failed ${new URL(request.url()).pathname}: ${request.failure()?.errorText}`); });
  page.on('console', message => { if (message.type() === 'error') peer.errors.push(message.text().slice(0, 1200)); });
  page.on('websocket', socket => {
    if (!socket.url().includes('/live')) return; peer.sockets++; const connection = peer.sockets;
    try { assert.equal(new URL(socket.url()).pathname, `/api/platform/v1/rooms/${room.roomId}/live`); } catch (error) { fail(error); }
    socket.on('framereceived', event => { try {
      const frame = JSON.parse(String(event.payload)); assert.equal(frame.protocol, 'iva-live@1'); assert.equal(frame.roomId, room.roomId); assert.equal(frame.wireVersion, 'test-bench-wire@1');
      if (frame.type === 'error') throw new Error(`${peer.label} ${frame.code}`);
      if (frame.type !== 'snapshot') return;
      assert.equal(frame.view.roomId, room.roomId); assert.equal(frame.view.matchId, frame.matchId); assert.equal(frame.view.players.length, 6); assert.equal(frame.view.players.filter(player => player.controller.kind === 'bot').length, 5);
      if (measuring) { assert.equal(frame.matchId, peer.measuredMatchId); assert.equal(frame.epoch, peer.measuredEpoch); assert.equal(frame.view.phase, 'racing'); }
      if (connection !== peer.sockets) return;
      peer.snapshot = frame; peer.receivedAt = Date.now(); peer.snapshots++; peer.bytes += Buffer.byteLength(String(event.payload));
      const sent = peer.pendingInputs.get(frame.epoch + ':' + frame.lastAcceptedSeq); if (sent !== undefined) peer.ackDelays.push(performance.now() - sent);
      for (const key of peer.pendingInputs.keys()) { const seq = Number(key.slice(key.lastIndexOf(':') + 1)); if (!key.startsWith(frame.epoch + ':') || seq <= frame.lastAcceptedSeq) peer.pendingInputs.delete(key); }
    } catch (error) { fail(error); } });
    socket.on('framesent', event => { try {
      const frame = JSON.parse(String(event.payload)); if (frame.type !== 'input') return;
      assert.equal(frame.protocol, 'iva-live@1'); assert.equal(frame.roomId, room.roomId); assert.equal(frame.wireVersion, 'test-bench-wire@1'); assert.ok(Number.isSafeInteger(frame.seq));
      peer.inputs++; peer.lastSentSeq = frame.seq; peer.lastSent = frame; peer.inputTimes.push(performance.now()); peer.pendingInputs.set(frame.epoch + ':' + frame.seq, performance.now());
      if (measuring) { assert.equal(frame.matchId, peer.measuredMatchId); assert.equal(frame.epoch, peer.measuredEpoch);
        assert.deepEqual({ throttle: frame.payload.throttle, steering: frame.payload.steering, brake: frame.payload.brake }, { throttle: 0, steering: 0, brake: true }); }
    } catch (error) { fail(error); } });
    socket.on('close', () => { peer.closes++; if (measuring) fail(`${peer.label} socket closed during measurement`); }); socket.on('socketerror', fail);
  });
  peers.push(peer); return peer;
}
const counters = peer => ({ atMs: performance.now(), snapshots: peer.snapshots, bytes: peer.bytes, inputs: peer.inputs, inputTimes: peer.inputTimes.length, ackDelays: peer.ackDelays.length,
  tick: peer.snapshot?.tick, laneTick: peer.snapshot?.view.you.lane?.tick, phase: peer.snapshot?.view.phase, lastAcceptedSeq: peer.snapshot?.lastAcceptedSeq,
  lastSentSeq: peer.lastSentSeq, sockets: peer.sockets, closes: peer.closes });
function timing(values) { const sorted = [...values].sort((a, b) => a - b), at = p => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : null;
  return { count: sorted.length, p50Ms: at(.5), p95Ms: at(.95), p99Ms: at(.99), maxMs: at(1) }; }
async function renderMetrics(peer) { return peer.page.evaluate(() => { const canvas = document.querySelector('canvas.tb-scene-canvas'); return { ...window.__benchLoadRendering, now: performance.now(), visibility: document.visibilityState,
  renderer: canvas?.getAttribute('data-renderer'), quality: canvas?.dataset.quality, bufferWidth: canvas?.width, bufferHeight: canvas?.height, race: !!document.querySelector('.tb-race') }; }); }
try {
  const data = join(directory, 'private'); await mkdir(data, { recursive: true, mode: 0o700 }); mailbox = join(data, 'mail');
  child = fork(join(out, 'server.mjs'), [data, String(port), portal, join(built, 'test-bench-worker.js')], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  childExit = new Promise(resolveExit => child.once('exit', (code, signal) => resolveExit({ code, signal })));
  for (const stream of [child.stdout, child.stderr]) stream.on('data', bytes => { void appendFile(join(data, 'server.log'), bytes, { mode: 0o600 }); });
  child.on('message', message => { if (message.type === 'ready') readyResolve(message); else { const pending = pendingIpc.get(message.id); if (pending) { if (message.ok) pending.resolve(message.result); else pending.reject(new Error(message.error)); } } });
  child.on('error', readyReject); child.on('exit', (code, signal) => { const error = new Error(`Private server exit ${code}/${signal}`); readyReject(error); for (const pending of pendingIpc.values()) pending.reject(error); });
  const fixture = await bounded(ready, 'private production-worker/HTTP readiness'); assert.equal(fixture.normalAutoTick, true); origin = fixture.origin;
  const accounts = [], rooms = [], suffix = randomUUID().slice(0, 6);
  for (let index = 0; index < 6; index++) { const account = new Account(); await account.register(`benchload_${suffix}_${index}`); accounts.push(account);
    let room = (await account.request('/rooms', { gameId: 'test-bench', capacity: 6, title: `Private combined load ${index + 1}`, settings: { cup: 'standard' } })).room;
    for (let bot = 0; bot < 5; bot++) room = (await account.request(`/rooms/${room.roomId}/bots`, { expectedRevision: room.revision, difficulty: 'normal' })).room;
    assert.equal(room.members.filter(member => member.controller.kind === 'bot').length, 5);
    room = (await account.request(`/rooms/${room.roomId}/ready`, { expectedRevision: room.revision, ready: true })).room; rooms.push(room);
  }
  check('Six ordinary verified accounts and six prepared six-seat lobbies with thirty explicit bots');
  const browsers = [];
  for (let index = 0; index < 3; index++) { const server = await chromium.launchServer({ headless: true, host: '127.0.0.1', ...(browserPath ? { executablePath: resolve(ROOT, browserPath) } : {}),
    args: ['--mute-audio', '--disable-dev-shm-usage', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'] }); browserServers.push(server); browsers.push(await chromium.connect(server.wsEndpoint())); }
  report.chromiumVersion = browsers[0].version();
  // Start all rooms before navigating. Briefing/building clocks remain normal;
  // all six Ready actions below start the actual four-second countdowns.
  await Promise.all(rooms.map(async (room, index) => { rooms[index] = (await accounts[index].request(`/rooms/${room.roomId}/start`, { expectedRevision: room.revision })).room; }));
  await Promise.all(rooms.map(async (room, index) => {
    const context = await browsers[Math.floor(index / 2)].newContext({ viewport: { width: 1024, height: 768 }, locale: 'ru-RU' }); await context.addInitScript(displayInstrumentation);
    const cookie = accounts[index].cookie, separator = cookie.indexOf('='); await context.addCookies([{ name: cookie.slice(0, separator), value: cookie.slice(separator + 1), url: origin }]);
    const page = await context.newPage(); page.setDefaultTimeout(15000); const peer = observe(page, room, accounts[index], index);
    await page.goto(`${origin}/rooms/${room.roomId}`, { waitUntil: 'domcontentloaded' });
    await page.locator('.tb-briefing').getByRole('button', { name: /^К сборке/ }).click(); await expect(page.locator('.tb-builder')).toBeVisible();
    await until(() => peer.snapshot?.view.phase === 'building', `${peer.label} actual workshop`);
  }));
  peers.sort((a, b) => a.label.localeCompare(b.label));
  await Promise.all(peers.map(peer => peer.page.locator('.tb-builder-actions').getByRole('button', { name: /^Готов/ }).click()));
  await until(() => peers.every(peer => peer.snapshot?.view.phase === 'racing'), 'Six normal four-second countdowns complete');
  await Promise.all(peers.map(async peer => { await expect(peer.page.locator('canvas.tb-scene-canvas')).toHaveAttribute('data-renderer', '2d'); await expect(peer.page.locator('.tb-reset')).toBeEnabled();
    await peer.page.locator('canvas.tb-scene-canvas').click({ position: { x: 500, y: 300 } }); await peer.page.keyboard.down('Space'); }));
  await until(() => peers.every(peer => peer.snapshot?.lastAcceptedSeq >= 2 && peer.lastSent?.payload.brake === true && peer.snapshot.view.you.lane?.cargo.every(item => item.status === 'at-dock')), 'Six actual brake streams acknowledged on the starting pads');
  const beforeRender = await Promise.all(peers.map(renderMetrics));
  for (const metrics of beforeRender) { assert.equal(metrics.renderer, '2d'); assert.equal(metrics.race, true); assert.equal(metrics.visibility, 'visible'); assert.ok(metrics.drawInvocations > 0); }
  const before = peers.map(counters), records = peers.map(peer => ({ matchId: peer.snapshot.matchId, playerId: peer.account.user.playerId, epoch: peer.snapshot.epoch }));
  report.begin = await ipc('begin', { records });
  for (const [index, peer] of peers.entries()) { peer.measuredMatchId = records[index].matchId; peer.measuredEpoch = records[index].epoch; }
  measuring = true; const started = performance.now();
  check('Combined measurement began with six actual pages/sockets, sixty-Hz production workers and six racing rooms', { sampleMs });
  while (performance.now() - started < sampleMs) { await delay(Math.min(250, Math.max(1, sampleMs - (performance.now() - started)))); for (const peer of peers) if (peer.failure) throw peer.failure; }
  report.measurement = await ipc('end'); measuring = false; const after = peers.map(counters), afterRender = await Promise.all(peers.map(renderMetrics));
  report.clients = peers.map((peer, index) => { const b = before[index], a = after[index], inputTimes = peer.inputTimes.slice(b.inputTimes, a.inputTimes), intervals = inputTimes.slice(1).map((time, i) => time - inputTimes[i]);
    return { label: peer.label, matchId: records[index].matchId, observedWindowMs: a.atMs - b.atMs, initialTick: b.tick, finalTick: a.tick, finalPhase: a.phase,
      snapshots: a.snapshots - b.snapshots, payloadBytes: a.bytes - b.bytes, inputFrames: a.inputs - b.inputs, inputsPerSecond: (a.inputs - b.inputs) * 1000 / (a.atMs - b.atMs),
      initialLastSentSeq: b.lastSentSeq, initialLastAcceptedSeq: b.lastAcceptedSeq, lastSentSeq: a.lastSentSeq, lastAcceptedSeq: a.lastAcceptedSeq,
      acceptedInputSequenceAdvanced: a.lastAcceptedSeq - b.lastAcceptedSeq, ackGap: a.lastSentSeq - a.lastAcceptedSeq,
      inputReceiptIntervalsMs: timing(intervals), inputToAcknowledgedSnapshotMs: timing(peer.ackDelays.slice(b.ackDelays, a.ackDelays)),
      canvasDrawInvocations: afterRender[index].drawInvocations - beforeRender[index].drawInvocations, renderBefore: beforeRender[index], renderAfter: afterRender[index], renderer: afterRender[index].renderer, visibility: afterRender[index].visibility,
      initialSocketCloses: b.closes, initialSocketsOpened: b.sockets, socketCloses: a.closes - b.closes, socketsOpened: a.sockets - b.sockets, consoleErrors: peer.errors, failure: peer.failure?.message ?? null }; });
  const m = report.measurement;
  assert.ok(m.complete && m.elapsedMs >= sampleMs, 'All six rooms must remain racing at every observation throughout the actual fifteen-second sample');
  assert.equal(m.workerErrors.length, 0); assert.ok(m.parentEventLoopP95Ms < 20, 'Parent event-loop p95 must remain below20ms');
  for (const owner of m.owners) { assert.equal(owner.activeMatches, 3); assert.ok(owner.pump.samples > 300); assert.ok(owner.pump.p95Ms < 12.525, `Owner${owner.owner} whole-pump p95 ${owner.pump.p95Ms} exceeds12.525ms`);
    assert.equal(owner.overloadPauseMs, 0); assert.ok(owner.checkpoint.samples > 0 && owner.sqlite.samples > 0); }
  assert.ok(m.tickAdvancement.every(room => room.phase === 'racing' && room.lagTicks <= 6), 'Every real room must advance at60Hz without growing debt');
  assert.ok(m.maximumSampledLagTicks <= 6, 'The observed one-second tick series must also stay within six ticks of debt');
  for (const client of report.clients) { assert.ok(client.inputFrames > client.observedWindowMs / 1000 * 25, `${client.label} native input publication must exceed25packets/s`);
    assert.ok(client.snapshots > 0 && client.canvasDrawInvocations > 0); assert.ok(client.ackGap <= 3, `${client.label} current input ACK gap exceeds3`);
    assert.ok(client.acceptedInputSequenceAdvanced > 0 && client.inputToAcknowledgedSnapshotMs.count > 0); assert.equal(client.finalPhase, 'racing');
    assert.equal(client.renderer, '2d'); assert.equal(client.visibility, 'visible'); assert.equal(client.socketCloses, 0); assert.equal(client.socketsOpened, 0); assert.equal(client.failure, null); assert.deepEqual(client.consoleErrors, []); }
  report.complete = true; report.passed = true;
  check('Combined profile passed unchanged pump/parent/tick/overload gates', { elapsedMs: m.elapsedMs, pumpP95Ms: m.owners.map(owner => owner.pump.p95Ms), parentP95Ms: m.parentEventLoopP95Ms,
    maximumFinalLagTicks: Math.max(...m.tickAdvancement.map(room => room.lagTicks)), maximumSampledLagTicks: m.maximumSampledLagTicks, clientInputsPerSecond: report.clients.map(client => client.inputsPerSecond) });
} catch (error) {
  report.passed = false; report.complete = false; report.failures.push(error.stack ?? String(error));
  if (measuring) { report.measurement = await ipc('end').catch(endError => ({ error: String(endError) })); measuring = false; }
  log({ failed: error.message });
} finally {
  measuring = false; report.browserCleanup = [];
  for (const server of browserServers) { try { await bounded(server.kill(), 'official BrowserServer cleanup'); report.browserCleanup.push('killed-by-official-api'); } catch (error) { report.browserCleanup.push(error.message); report.passed = false; } }
  if (child?.connected) { try { report.serverCleanup = await ipc('stop'); } catch (error) { report.serverCleanup = { error: error.message }; report.passed = false; child.kill('SIGTERM'); } }
  if (child) { try { report.serverExit = await bounded(childExit, 'private server process exit'); assert.equal(report.serverExit.code, 0); }
    catch (error) { report.serverExitFailure = error.message; report.passed = false; child.kill('SIGKILL'); await bounded(childExit, 'forced private server cleanup').catch(() => {}); } }
  report.finishedAt = new Date().toISOString(); await writeFile(join(directory, 'report.json'), JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
  await writeFile(join(base, `${label}-evidence.json`), JSON.stringify(report, null, 2) + '\n', { mode: 0o600 }); log({ report: join(directory, 'report.json'), passed: report.passed, complete: report.complete });
}
if (!report.passed) process.exitCode = 1;
