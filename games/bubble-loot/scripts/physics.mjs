// Public, deterministic grey-box checks. Run with node --import ./games/bubble-loot/scripts/ts.mjs games/bubble-loot/scripts/physics.mjs.
import assert from 'node:assert/strict';
import { HZ, contacts, body, span, local, point } from '../src/contact.ts';
import { scene, DURATION, MOUTH, HALF_NET, COOLDOWN } from '../src/resort.ts';
import { voyage, load, embark, still, cleat, listStock } from '../src/voyage.ts';
import { step, intake } from '../src/dive.ts';
import { target } from '../src/swimmer.ts';

const seats = [{ name: 'I', bot: false }, { name: 'II', bot: false }];
function fixture() {
  const w = voyage(seats, 223);
  embark(w, 2, 1, false);
  w.cargo = [load({ id: 201, kind: 'piano' }, 0, 0.5)];
  w.stock = [];
  w.remaining = 1;
  for (const d of w.crew) Object.assign(d, { x: d.seat ? 1.37 : -1.37, y: 1.06 });
  return w;
}
const idle = () => seats.map(still);
const round = v => Math.round(v * 1000) / 1000;
const pose = b => [b.x, b.y, b.a * 180 / Math.PI].map(round);
function buoyancy(count, tide, warm) {
  const w = fixture(), b = w.cargo[0];
  const s = scene(w);
  s.walls = s.walls.slice(0, 3);
  s.walls[0].y=-0.5;
  s.floor=0;
  s.tide = 0;
  s.streams = [{ style: 'wash', x: 0, y: 4, rx: 100, ry: 100, dx: tide, dy: 0 }];
  if (warm) for (const d of w.crew.slice(0, count)) {
    d.hook = { id: b.id, hand: d.seat }; d.since = -80; d.x *= 3;
  }
  for (let t = 0; t < 20 * HZ; t++) {
    step(w, seats.map((_, i) => ({ ...still(), fish: !warm && t === 0 && i < count })), s);
    if (w.bank || b.y >= MOUTH - 0.017) break;
  }
  console.log('rise', count, tide, warm ? 'inflated' : 'from input', round(w.tick / HZ), pose(b), w.bank);
  return w;
}
function opera(delay) {
  const w = fixture(), b = w.cargo[0];
  const record = [];
  for (let t = 0; t < HZ * 15; t++) {
    const o = idle();
    if (t === 0) o[0].fish = true;
    if (t === delay) o[1].fish = true;
    if (delay > 0 && t < delay) {
      const p = cleat(b, 1), d = w.crew[1];
      o[1] = { x: (p.x + 0.88 - d.x) * 2, y: (Math.max(0.52, p.y) - d.y) * 2 };
    }
    step(w, o);
    if (t % 30 === 0) record.push([round(t / HZ), ...pose(b)]);
    if (w.bank) break;
  }
  console.log('opera', delay, pose(b), w.bank, 'open', w.open, 'hooks', w.cues.filter(c => c.type === 'hook').length);
  if (process.argv.includes('--trace')) console.table(record);
  return w;
}
for (const n of [2,3,4]) {
  const w = voyage(Array.from({ length:n }, (_, i) => ({ name: String(i), bot: false })), 222);
  for (let l = 0; l < 6; l++) {
    embark(w, l, 1, false);
    assert.equal(w.cargo.length + w.stock.length, 8 * n);
    assert.equal(new Set(listStock(n, l, w.seed).map(x => x.id)).size, 8 * n);
    assert.ok(w.cargo.length >= n + 1);
    assert.equal(w.cargo[0].id, w.gateId);
  }
}
const w = fixture(), b = w.cargo[0], s = scene(w);
const door = s.walls.slice(-2);
assert.equal(Math.round((door[1].x - door[1].hx) * 200) / 100, 1.7);
for (const deg of [0,30,45,60,70,75,80,85,90]) {
  const p = { ...b, a: deg * Math.PI / 180, y: 3.87 };
  const full = span(p, 1, 0) * 2;
  const blocked = door.some(d => !!contacts(p,d));
  console.log('width', deg, round(full), 'touch at midpoint', blocked);
  for (let h=0;h<2;h++) assert.ok(Math.abs(local(p, cleat(p, h)).x) < p.hx);
  if (deg === 90) assert.ok(!blocked);
  if (deg === 0) assert.ok(blocked);
  assert.ok(Math.abs(local(p,point(p,0.2,0.4)).y-0.4)<1e-8);
}
assert.equal(COOLDOWN,1.4*HZ);
assert.equal(DURATION.reduce((x,y)=>x+y),1440);
const before = body(0,MOUTH,0.5,0.5);
assert.equal(intake(s,0,8,before,false),0);
assert.equal(intake(s,0,8,before,true),undefined);
assert.equal(intake(s,HALF_NET,8,{...before,x:HALF_NET},false),undefined);
assert.equal(intake(s,0,MOUTH,before,false),undefined);
w.crew[1].x = -1.37;
assert.equal(target(w,s,w.crew[1],still()).hand,0);
step(w,[{...still(),fish:true},{...still(),fish:true}]);
assert.equal(w.crew.filter(d=>d.hook).length,1);
assert.ok(w.cues.some(x=>x.type==='busy'));
for (const warm of [true,false]) {
  for (const [n,v,bank] of [[1,0,0],[2,0,7],[2,0.45,0],[2,0.12,7]]) {
    const result = buoyancy(n,v,warm);
    assert.equal(result.bank,bank);
    if(n===2) assert.equal(result.tick, warm ? 430 : 450);
  }
}
assert.equal(opera(0).bank,0);
for(const delay of [70,90,110,130,150,180,210,270,330]) {
  const result=opera(delay);
  assert.equal(result.bank, delay < 130 ? 0 : 7);
  assert.equal(result.cues.filter(c=>c.type==='open').length,1);
}
