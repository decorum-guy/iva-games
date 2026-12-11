import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile, appendFile, chmod } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';
import { applyLoadChanges } from './realtime-load-view.mjs';
import { tyagaQaConfig } from './tyaga-qa-config.mjs';
// This runner starts its own local platform, realtime worker and two browser profiles.
// Commands reach the game exclusively through rendered controls and pointer/keyboard events.
// The WebSocket observer only reads the snapshots and receipts already received by each page.
const root = fileURLToPath(new URL('../', import.meta.url));
const environment = { ...process.env, TYAGA_QA_PROFILE: process.env.TYAGA_QA_PROFILE ?? 'tyaga-crew-delivery' };
const { qa, origin } = tyagaQaConfig(root, environment);
const run = environment.TYAGA_RUN_NAME ?? 'valley';
if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(run)) throw new Error('Invalid Tyaga acceptance run name');
const leg = Number(environment.TYAGA_LEG ?? 0);
if (![0, 1, 2].includes(leg) || (leg > 0 && !environment.TYAGA_RESUME)) throw new Error('Choose a saved leg from 0 to 2 when resuming');
const browserSeats = Number(environment.TYAGA_QA_BROWSER_SEATS ?? 2);
const helpers = Number(environment.TYAGA_QA_HELPERS ?? (browserSeats === 1 ? 1 : 0));
if (![1, 2].includes(browserSeats) || !Number.isInteger(helpers) || helpers < 0 || browserSeats + helpers < 2 || browserSeats + helpers > 6)
  throw new Error('Choose one or two browser seats and enough helpers for a crew of two to six');
const out = resolve(qa, run);
await mkdir(out, { recursive: true, mode: 0o700 });
const journal = async (event, details = {}) => {
  const entry = JSON.stringify({ time: new Date().toISOString(), event, ...details });
  console.log(entry);
  await appendFile(resolve(out, 'route.jsonl'), entry + '\n', { mode: 0o600 });
};
const server = spawn(process.execPath, ['scripts/dev-tyaga.mjs', '--no-build'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe'],
  env: environment,
});
let serviceReady = false;
server.stdout.on('data', (data) => {
  if (data.toString().includes('Ctrl+C drains')) serviceReady = true;
});
server.stderr.on('data', (data) => console.error('runner', data.toString().slice(0, 200)));
let browser;
const clients = [];
const cancellation = new AbortController();
let stopping;
function stop() {
  cancellation.abort();
  stopping ??= (async () => {
    await browser?.close().catch(() => {});
    if (server.exitCode !== null || server.signalCode !== null) return;
    const exited = new Promise((done) => server.once('exit', done));
    server.kill('SIGTERM');
    await exited;
  })();
  return stopping;
}
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    process.exitCode = 1;
    void stop();
  });
}
async function until(test, description, limit = 18000) {
  const begin = Date.now();
  while (Date.now() - begin < limit) {
    cancellation.signal.throwIfAborted();
    if (await test()) return;
    await sleep(75);
  }
  throw new Error('Timed out: ' + description);
}
async function client(name, viewport, permissions = []) {
  const context = await browser.newContext({
    viewport,
    permissions,
    deviceScaleFactor: 1,
    ...(process.env.TYAGA_RESUME ? { storageState: resolve(out, name + '-storage.json') } : {}),
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const c = { name, page, context, snap: null, view: null, bases: new Map(), errors: [], actions: [], closed: 0 };
  clients.push(c);
  page.on('pageerror', (err) => c.errors.push(err.message));
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) {
      c.snap = null;
      c.view = null;
      c.socket = null;
      c.bases.clear();
    }
  });
  page.on('websocket', (socket) => {
    const bases = new Map();
    c.bases = bases;
    c.socket = socket;
    socket.on('close', () => c.closed++);
    socket.on('framesent', (frame) => {
      try {
        const m = JSON.parse(frame.payload.toString());
        if (m.type === 'input') c.lastInput = m.payload;
        if (m.type === 'action') void journal('sent-action', { who: c.name, action: m.payload?.type, tick: c.view?.tick });
      } catch (error) {
        c.errors.push('Invalid outgoing frame: ' + error.message);
      }
    });
    socket.on('framereceived', (f) => {
      if (c.socket !== socket) return;
      try {
        const m = JSON.parse(f.payload.toString());
        if (m.type === 'error') {
          c.lastWireError = m;
          void journal('wire-error', { who: c.name, code: m.code });
        }
        if (m.type === 'actionAck') {
          void journal('received-action', { who: c.name, code: m.result?.code, tick: c.view?.tick });
          c.actions.push({ tick: c.view?.tick, result: m.result?.code });
          if (c.actions.length > 40) c.actions.shift();
          return;
        }
        if (m.type === 'full') {
          c.view = m.view;
          c.snap = m;
          bases.set(m.snapshotSeq, c.view);
        } else if (
          m.type === 'delta' &&
          bases.has(m.baselineSnapshotSeq) &&
          m.matchId === c.snap?.matchId &&
          m.epoch === c.snap?.epoch
        ) {
          c.view = applyLoadChanges(bases.get(m.baselineSnapshotSeq), m.changes);
          c.snap = { ...m, view: c.view };
          bases.set(m.snapshotSeq, c.view);
        } else return;
        if (bases.size > 96) {
          for (const key of bases.keys())
            if (key !== m.baselineSnapshotSeq && key !== m.snapshotSeq) {
              bases.delete(key);
              break;
            }
        }
        c.seen = Date.now();
      } catch (error) {
        c.errors.push('Invalid observed snapshot: ' + error.message);
      }
    });
  });
  return c;
}
const el = (c, name, role = 'button') => c.page.getByRole(role, { name, exact: true });
const myself = (c) => c.view?.participants.find((p) => p.participantId === c.view.participantId);
const body = (c, id) => c.view?.entities.find((e) => e.id === id);
const actor = (c) => body(c, myself(c)?.entityId);
const truck = (c) => body(c, 'truck');
const d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const point = ([x, z]) => ({ x, z });
const xy = (p) => p && [p.x, p.z].map((n) => Math.round(n * 100) / 100);
const active = (c) => c.snap?.phase === 'running' && c.snap?.hasControl && Date.now() - c.seen < 2500;
const cap = (n, a, b) => Math.max(a, Math.min(b, n));
async function proof(c, name) {
  await c.page.screenshot({ path: resolve(out, name + '.png'), timeout: 22000 }).catch(() => {});
  await writeFile(
    resolve(out, name + '-ui.txt'),
    (await c.page.locator('body').innerText()).replace(/#[\w-]{15,}/g, '#redacted'),
  );
  const view = c.view;
  if (view)
    await writeFile(
      resolve(out, name + '-view.json'),
      JSON.stringify({
        snapshot: { matchId: c.snap.matchId, epoch: c.snap.epoch, tick: view.tick, phase: c.snap.phase },
        view,
        errors: c.errors,
        actions: c.actions,
        closed: c.closed,
      }),
    );
  await journal(name, {
    phase: c.snap?.phase,
    match: c.snap?.matchId,
    tick: view?.tick,
    crew: view?.participants.length,
    truck: xy(truck(c)?.position),
    self: xy(actor(c)?.position),
    errors: c.errors,
  });
}
async function jump(c, reason) {
  const minId = c.view.events.at(-1)?.id ?? 0;
  let sent = 0;
  await until(
    async () => {
      if (c.view?.events.some((e) => e.id > minId && e.type === 'jump' && e.participantId === c.view.participantId)) return true;
      if (active(c) && Date.now() - sent > 1500) {
        sent = Date.now();
        const btn = el(c, 'Прыгнуть');
        if ((await btn.isVisible()) && (await btn.isEnabled())) await btn.click();
        else {
          await c.page.locator('.ty-world canvas').focus();
          await c.page.keyboard.press('Space');
        }
      }
      return false;
    },
    reason,
    35000,
  );
}
async function createCrew(driver) {
  const a = JSON.parse(await readFile(resolve(qa, 'accounts.json'), 'utf8'))[0];
  await journal('login');
  await driver.page.goto(origin + '/login?returnTo=%2Fplay%2Ftyaga%2F');
  await driver.page.locator('input[type=email]').fill(a.email);
  await driver.page.locator('input[type=password]').fill(a.password);
  await driver.page.locator('form').getByRole('button', { name: 'Войти', exact: true }).click();
  await driver.page.waitForURL(origin + '/play/tyaga/');
  await driver.page.getByLabel('Помощники').selectOption(String(helpers));
  await el(driver, 'Настройки').click();
  await driver.page.getByLabel('Графика').selectOption('low');
  await driver.page.keyboard.press('Escape');
  await el(driver, 'Собрать команду').click();
}
async function inviteGuest(driver, mate) {
  await el(driver, 'Позвать друга').click();
  await el(driver, 'Скопировать ссылку').click();
  const input = driver.page.getByLabel('Ссылка в команду');
  await input.waitFor();
  const copied = await driver.page.evaluate(() => navigator.clipboard.readText());
  const link = new URL(copied);
  if (link.origin !== origin || link.pathname !== '/join' || !link.hash || copied !== (await input.inputValue()))
    throw new Error('Copied link does not match the shown room invitation');
  await journal('clipboard-copied');
  await mate.page.goto(copied);
  await mate.page.getByLabel('Ваше имя').fill('Штурман QA');
  await el(mate, 'Войти гостем').click();
  await el(mate, 'Открыть команду', 'link').click();
  await journal('guest-joined');
  await el(mate, 'Готов к дороге').click();
  await driver.page.keyboard.press('Escape');
}
async function startCrew(driver, mate) {
  await createCrew(driver);
  if (mate) await inviteGuest(driver, mate);
  await el(driver, 'Готов к дороге').click();
  await el(driver, 'Отправиться').click();
  await Promise.all(clients.map((c) => until(() => active(c), 'initial world ' + c.name, 35000)));
  if (
    clients.some(c => c.snap.matchId !== driver.snap.matchId) ||
    driver.view.participants.length !== browserSeats + helpers ||
    driver.view.participants.filter((p) => p.bot).length !== helpers ||
    new Set(clients.map(c => c.view.participantId)).size !== browserSeats
  ) throw new Error('The active room must contain the selected people and helpers');
  await journal('crew-confirmed', { browserSeats, helpers });
  await Promise.all(clients.map((c) => jump(c, 'initial jump ' + c.name)));
  await proof(driver, mate ? '01-host-and-guest' : '01-driver-and-helper');
  if (mate) await recoverGuest(driver, mate);
  const resume = { match: driver.snap.matchId };
  for (const c of clients) {
    resume[c.name] = c.page.url();
    const storage = resolve(out, c.name + '-storage.json');
    await c.context.storageState({ path: storage });
    await chmod(storage, 0o600);
  }
  await writeFile(resolve(out, 'resume.json'), JSON.stringify(resume), { mode: 0o600 });
}
async function recoverGuest(driver, mate) {
  await proof(mate, '02-guest-start');
  const room = mate.snap.matchId,
    closed = mate.closed,
    returnTo = mate.page.url(),
    participant = mate.view.participantId;
  await mate.context.setOffline(true);
  await mate.page.reload({ waitUntil: 'domcontentloaded', timeout: 4500 }).catch(() => {});
  await until(
    () =>
      mate.closed > closed ||
      (!mate.snap && new URL(mate.page.url()).protocol === 'chrome-error:') ||
      driver.snap.controls.some((c) => c.participantId === participant && !c.connected),
    'old guest connection lost',
  );
  await journal('guest-offline', { hostTick: driver.view.tick });
  await mate.context.setOffline(false);
  await mate.page.goto(returnTo, { waitUntil: 'domcontentloaded' });
  await until(
    () => active(mate) && mate.snap.matchId === room && mate.view.participantId === participant,
    'guest recovery',
    35000,
  );
  await jump(mate, 'guest action after recovery');
  await proof(mate, '03-guest-recovery');
}
function track(corners) {
  const pts = [corners[0]];
  for (let i = 1; i < corners.length - 1; i++) {
    const a = corners[i - 1],
      m = corners[i],
      b = corners[i + 1],
      incoming = d(a, m),
      outgoing = d(m, b),
      ux = (m.x - a.x) / incoming,
      uz = (m.z - a.z) / incoming,
      vx = (b.x - m.x) / outgoing,
      vz = (b.z - m.z) / outgoing;
    const angle = Math.acos(cap(ux * vx + uz * vz, -1, 1));
    if (angle < 0.08) {
      pts.push(m);
      continue;
    }
    const sign = Math.sign(ux * vz - uz * vx),
      cut = Math.min(6.5 * Math.tan(angle / 2), incoming * 0.85, outgoing * 0.85),
      radius = cut / Math.tan(angle / 2);
    const x = m.x - ux * cut,
      z = m.z - uz * cut,
      cx = x - uz * radius * sign,
      cz = z + ux * radius * sign,
      start = Math.atan2(z - cz, x - cx),
      steps = Math.ceil(angle * radius);
    for (let n = 0; n <= steps; n++) {
      const q = start + (angle * sign * n) / steps;
      pts.push({ x: cx + Math.cos(q) * radius, z: cz + Math.sin(q) * radius });
    }
  }
  pts.push(corners.at(-1));
  return pts;
}
function steering(pts, seg, entity, speed, cargoMass) {
  const p = entity.position,
    q = entity.rotation,
    remaining = d(p, pts.at(-1));
  const fraction = (a, b) => ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / d(a, b) ** 2;
  while (seg < pts.length - 2 && (fraction(pts[seg], pts[seg + 1]) > 0.95 || d(p, pts[seg + 1]) < 1.6)) seg++;
  let i = seg,
    len = d(pts[i], pts[i + 1]),
    offset = cap(fraction(pts[i], pts[i + 1]), 0, 1) * len,
    look = 2.5;
  while (i < pts.length - 2 && offset + look > len) {
    look -= len - offset;
    i++;
    offset = 0;
    len = d(pts[i], pts[i + 1]);
  }
  const k = cap((offset + look) / len, 0, 1);
  const target = { x: pts[i].x + (pts[i + 1].x - pts[i].x) * k, z: pts[i].z + (pts[i + 1].z - pts[i].z) * k };
  const yaw = Math.atan2(2 * (q.w * q.y - q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z)),
    h = -Math.atan2(target.z - p.z, target.x - p.x) - yaw,
    error = Math.atan2(Math.sin(h), Math.cos(h));
  const forwardY = 2 * (q.x * q.y + q.w * q.z);
  const climbing = forwardY > 0.065 && remaining > 2.5;
  const steer = climbing
    ? cap(error * 2, -1, 1)
    : cap(Math.atan2(7.2 * Math.sin(error), d(target, p)) / ((32 * Math.PI) / 180), -1, 1);
  let desired = climbing ? 1.6 : Math.abs(steer) > 0.3 ? 0.7 : Math.abs(steer) > 0.15 ? 1.2 : 2.3;
  // Hold a loaded climb with steady engine torque. The dashboard exposes
  // the payload, and the vehicle model pitches with the actual road grade.
  const holdingThrottle = climbing ? 0.08 + ((entity.mass + cargoMass) * 9.81 * forwardY) / 8000 : 0.08;
  if (seg === pts.length - 2) desired = Math.min(desired, remaining * 0.7);
  const stop = seg === pts.length - 2 && remaining < 0.7,
    brake = stop || speed > desired + 0.25;
  return {
    seg,
    steer,
    throttle: brake ? 0 : cap((desired - speed) * (climbing ? 2 : 1.4) + holdingThrottle, 0, 1),
    brake,
    done: stop && Math.abs(speed) < 0.19,
  };
}
async function joystick(c) {
  await c.page.setViewportSize({ width: 840, height: 440 });
  await c.page.locator('.ty-stick').waitFor();
  let held = false,
    lastBrake = false,
    lastGas = false;
  const p = c.page;
  const rect = await p.locator('.ty-stick').boundingBox();
  if (!rect) throw new Error('No visible movement stick');
  const cx = rect.x + rect.width / 2,
    cy = rect.y + rect.height / 2;
  async function neutral() {
    if (held) {
      await p.mouse.up();
      held = false;
    }
    if (lastBrake) {
      await p.keyboard.up('Space');
      lastBrake = false;
    }
    if (lastGas) {
      await p.keyboard.up('w');
      lastGas = false;
    }
  }
  return {
    neutral,
    async set(x, y, brake = false, gas = false) {
      if (gas !== lastGas) {
        if (gas) await p.keyboard.down('w');
        else await p.keyboard.up('w');
        lastGas = gas;
      }
      if (!held) {
        await p.mouse.move(cx, cy);
        await p.mouse.down();
        held = true;
      }
      await p.mouse.move(cx + 42 * x, cy + 42 * y);
      if (brake !== lastBrake) {
        if (brake) await p.keyboard.down('Space');
        else await p.keyboard.up('Space');
        lastBrake = brake;
      }
    },
  };
}
async function walk(c, waypoints, reason, destination) {
  const stick = await joystick(c);
  let lastLog = Date.now(),
    i = 0;
  const start = Date.now();
  try {
    while (i < waypoints.length && Date.now() - start < 210000) {
      cancellation.signal.throwIfAborted();
      if (!active(c)) {
        await stick.neutral();
        await sleep(200);
        continue;
      }
      const p = actor(c).position,
        t = waypoints[i],
        dx = t.x - p.x,
        dz = t.z - p.z,
        l = Math.hypot(dx, dz);
      const last = i === waypoints.length - 1;
      const inDestination = destination && last &&
        Math.abs(p.x - destination.position.x) < destination.size.x / 2 - 0.8 &&
        Math.abs(p.z - destination.position.z) < destination.size.z / 2 - 0.8 &&
        Math.abs(p.y - destination.position.y) < destination.size.y / 2;
      if (inDestination || l < (last ? 0.35 : 1.2)) {
        i++;
        continue;
      }
      const gain = Math.min(1, l / 1.1);
      await stick.set((((dx - dz) * Math.SQRT1_2) / l) * gain, (((dx + dz) * Math.SQRT1_2) / l) * gain);
      if (l < 2) {
        await sleep(Math.min(140, l * 90));
        await stick.neutral();
        await sleep(300);
      }
      if (Date.now() - lastLog > 12000) {
        lastLog = Date.now();
        await journal('walking', { why: reason, i, position: xy(p), target: xy(t) });
      }
      await sleep(95);
    }
    if (i !== waypoints.length) throw new Error('Timed out walking ' + reason + ' ' + JSON.stringify(xy(actor(c).position)));
  } finally {
    await stick.neutral();
  }
}
async function operate(c) {
  if (myself(c)?.controlling === 'truck') {
    const park = el(c, 'Стояночный');
    if ((await park.getAttribute('aria-pressed')) === 'true') await park.click();
    await c.page.locator('.ty-world canvas').focus();
    return;
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    const cab = truck(c)
      .sockets.filter((s) => s.id === 'cab-right' || s.id === 'cab-left')
      .sort((a, b) => d(a.world, actor(c).position) - d(b.world, actor(c).position))[0];
    const q = truck(c).rotation;
    const yaw = Math.atan2(2 * (q.w * q.y - q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z));
    const side = cab.id === 'cab-right' ? 1 : -1;
    const target = { x: cab.world.x + Math.sin(yaw) * 0.65 * side, z: cab.world.z + Math.cos(yaw) * 0.65 * side };
    await walk(c, [target], 'cab');
    await sleep(450);
    await journal('cab-approach', { attempt, current: xy(actor(c).position), target: xy(target) });
    await el(c, 'Крепления').click();
    await c.page.locator('#attach-from').selectOption('truck');
    const take = el(c, 'Сесть за руль');
    if (await take.isEnabled()) {
      await take.click();
      break;
    }
    await c.page.keyboard.press('Escape');
  }
  await until(() => myself(c)?.controlling === 'truck', 'drive action');
  if (await c.page.locator('dialog[open]').count()) await c.page.keyboard.press('Escape');
  const park = el(c, 'Стояночный');
  if ((await park.getAttribute('aria-pressed')) === 'true') await park.click();
  await c.page.locator('.ty-world canvas').focus();
}
async function drive(c, points, name) {
  const path = track(points),
    stick = await joystick(c);
  let seg = 0,
    last = 0,
    pressedAt = 0,
    stuckAt = c.view.tick,
    lastP = truck(c).position;
  const start = Date.now();
  // After a real service restart the truck can be partway up a hill.
  if (d(lastP, path[0]) > 4) {
    let best = Infinity;
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i],
        b = path[i + 1],
        dx = b.x - a.x,
        dz = b.z - a.z,
        l = dx * dx + dz * dz,
        m = cap(((lastP.x - a.x) * dx + (lastP.z - a.z) * dz) / l, 0, 1),
        distance = Math.hypot(lastP.x - a.x - m * dx, lastP.z - a.z - m * dz);
      if (distance < best) {
        best = distance;
        seg = i;
      }
    }
  }
  try {
    while (Date.now() - start < 500000) {
      cancellation.signal.throwIfAborted();
      if (c.view?.phase === 'failed') throw new Error('Expedition failed ' + name);
      if (!active(c)) {
        await stick.neutral();
        await sleep(160);
        continue;
      }
      if (myself(c)?.controlling !== 'truck') throw new Error('Driver lost the cab');
      const e = truck(c),
        v = c.view.truck.speed,
        s = steering(path, seg, e, v, c.view.truck.load);
      seg = s.seg;
      if (s.done) {
        await stick.neutral();
        await c.page.keyboard.down('Space');
        await sleep(750);
        await c.page.keyboard.up('Space');
        const park = el(c, 'Стояночный');
        if ((await park.getAttribute('aria-pressed')) === 'false') await park.click();
        await journal('parked', { name, position: xy(e.position), tick: c.view.tick });
        return;
      }
      // Use the physical stick for steering and fine throttle, with W for traction on climbs.
      const useGas = s.throttle > 0.5;
      if (Date.now() - pressedAt > 3500) {
        await stick.neutral();
        pressedAt = Date.now();
      }
      await stick.set(-s.steer, (useGas ? 1 : 0) - s.throttle, s.brake, useGas);
      if (d(lastP, e.position) > 0.32) {
        lastP = e.position;
        stuckAt = c.view.tick;
      }
      if (c.view.tick - stuckAt > 850)
        throw new Error('Truck stopped making progress ' + name + ' ' + JSON.stringify(xy(e.position)));
      if (Date.now() - last > 7000) {
        last = Date.now();
        await journal('driving', {
          name,
          seg,
          position: xy(e.position),
          speed: +v.toFixed(2),
          tick: c.view.tick,
          steer: +s.steer.toFixed(2),
          sent: c.lastInput,
          wheels: e && c.view.truck.wheels.map((w) => w.grounded),
          height: e.position.y,
        });
      }
      await sleep(83);
    }
    throw new Error('Timed out driving ' + name);
  } finally {
    await stick.neutral();
  }
}
const roads = [
  [
    [12, 32],
    [33.05, 32],
    [36, 50],
    [61.5, 51],
    [64.7, 43],
    [68, 32],
    [76, 32],
  ],
  [
    [76, 32],
    [90, 32],
    [90.6, 19.0],
    [100, 16],
    [122, 16],
    [126, 32],
    [132, 32],
  ],
  [
    [132, 32],
    [140, 32],
    [147, 43],
    [156, 43],
    [161, 32],
    [168, 32],
  ],
].map((a) => a.map(point));
async function deliver(driver, mate) {
  for (const [i, points] of roads.entries()) {
    if (i < leg) continue;
    await operate(driver);
    await proof(driver, '04-driver-leg-' + i);
    // Start the pedestrian on the outside of the parked full truck. Both seats use normal DOM input all the way.
    const walkPoints =
      i === 0
        ? [
            { x: 7, z: 29.3 },
            { x: 7, z: 36.4 },
            { x: 17.2, z: 36.4 },
            ...points.slice(1, -1),
            { x: points.at(-1).x - 2, z: points.at(-1).z + 3 },
          ]
        : [...points.slice(1, -1), { x: points.at(-1).x - 2, z: points.at(-1).z + 3 }];
    const destination = driver.view.map.checkpoints[i] ?? driver.view.map.finish;
    await Promise.all([
      drive(driver, points, 'leg-' + i),
      mate && d(actor(mate).position, walkPoints.at(-1)) >= 1 ? walk(mate, walkPoints, 'partner-' + i, destination) : undefined,
    ]);
    for (let attempt = 0; myself(driver)?.controlling && attempt < 3; attempt++) {
      await until(() => active(driver), 'driver controls available after parking', 35000);
      const previousError = driver.lastWireError;
      await el(driver, 'Выйти').click();
      await until(() => !myself(driver)?.controlling ||
        (previousError !== driver.lastWireError && driver.lastWireError?.code === 'MATCH_PAUSED'), 'driver leaves the cab');
      if (myself(driver)?.controlling) await sleep(1000);
    }
    if (myself(driver)?.controlling) throw new Error('Driver could not leave the cab after the simulation resumed');
    const finish = i === roads.length - 1;
    const gatheringStarted = driver.view.tick;
    await until(
      () => {
        if (finish ? driver.view?.finishReady : driver.view?.checkpoint.ready) return true;
        if (driver.view?.tick - gatheringStarted >= 60 * 60) throw new Error('Crew did not assemble after a minute of simulation in zone ' + i);
        return false;
      },
      'crew and cargo still in zone ' + i,
      120000,
    );
    await el(driver, finish ? 'Завершить доставку' : 'Сохранить стоянку').click();
    if (mate) await el(mate, 'Да').click();
    if (finish) {
      await until(() => clients.every(c => c.view?.outcome?.success), 'delivery result on every client', 25000);
    } else
      await until(
        () =>
          !driver.view?.vote && driver.view?.events.some((e) => e.type === 'checkpoint' && e.entityId === destination.id),
        'saved checkpoint',
      );
    await proof(driver, finish ? '09-driver-delivery' : '05-host-camp-' + i);
    if (mate) await proof(mate, finish ? '10-guest-delivery' : '06-guest-camp-' + i);
  }
}
try {
  await until(() => serviceReady, 'local runner', 45000);
  browser = await chromium.launch({
    headless: true,
    channel: 'chromium',
    args: [
      ...(process.platform === 'darwin' ? ['--enable-gpu', '--use-angle=metal'] : []),
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--mute-audio',
    ],
  });
  const driver = await client('driver', { width: 840, height: 440 }, ['clipboard-read', 'clipboard-write']);
  const mate = browserSeats === 2 ? await client('guest', { width: 840, height: 440 }) : null;
  if (process.env.TYAGA_RESUME) {
    const resume = JSON.parse(await readFile(resolve(out, 'resume.json'), 'utf8'));
    for (const c of clients) await c.page.goto(resume[c.name]);
    await Promise.all(
      clients.map((c) => until(() => active(c) && c.snap.matchId === resume.match, 'rejoin ' + c.name, 55000)),
    );
    if (process.env.TYAGA_REWIND) {
      await sleep(800);
      await el(driver, 'Вернуться').click();
      if (mate) await el(mate, 'Да').click();
      await Promise.all(
        clients.map((c) =>
          until(
            () => active(c) && d(truck(c).position, roads[leg][0]) < 2,
            'rewind ' + c.name,
            40000,
          ),
        ),
      );
    }
  } else await startCrew(driver, mate);
  await deliver(driver, mate);
  if (
    driver.view.outcome.cargo.length !== 3 ||
    clients.some(c => c.view.outcome.outcomeId !== driver.view.outcome.outcomeId || c.errors.length)
  )
    throw new Error('All clients must agree on one full delivery without page errors');
  await journal('delivery-complete', {
    outcome: driver.view.outcome.outcomeId,
    rewinds: driver.view.rewinds,
    cargo: driver.view.outcome.cargo.map((e) => [e.id, e.integrity]),
    truck: driver.view.outcome.truckIntegrity,
  });
} catch (e) {
  console.error(e.message);
  for (const c of clients) {
    await proof(c, 'failure-' + c.name).catch(() => {});
  }
  process.exitCode = 1;
} finally {
  await stop();
}
