import {
  FOLD, HZ, MAX_ROW, ROUND, body, price, record, remaining, stop,
  type Body, type Control, type Family, type Gate, type House, type Point, type World,
} from './model';
import { dist2, lerp, point, pos, touch } from './geometry';
import { arriving, bridgeAt, open, network, peace, sight, spans, walkable, WATER } from './valley';
import { cloth, join, move, shorten, street, sweep, turn } from './procession';
import { market, queue, release, sail, start } from './market';
import { matchesCargo, rememberAt } from './film';

// Cycle the physical starting roads between festivals, never the seats
// or their scores. With three entrants no one gets the solo bank all day.
// The first two base-three digits already choose the crown and valley.
function launch(layout:number,seat:number,count:number,seed:number,round:number) {
  const offset=Math.floor((seed>>>0)/9)+round-1;
  return start(layout,(seat+offset)%count,count);
}
export function createWorld(count: number, seed: number, layout = Math.floor((seed >>> 0) / 3) % 3): World {
  if (![2, 3, 4].includes(count) || !Number.isInteger(layout) || layout < 0 || layout > 2) throw new RangeError();
  const family = ((seed >>> 0) % 3) as Family;
  const w: World = {
    seed: seed >>> 0, rng: (seed ^ 0x7d2c4a31) >>> 0, layout, tick: 0, until: 4 * HZ,
    phase: 'start', round: 1, bridges: spans(layout), pending: [], next: [], free: [], bag: [],
    streets: Array.from({ length: count }, (_, seat) =>
      street({ id: 1 + seat, family }, launch(layout, seat, count, seed, 1), Math.PI)),
    serialHouse: count, priority: (seed >>> 0) % count, events: [], serial: 0, districts: [],
    onBridge: Array(count).fill(0), highlight: null,
  };
  market(w);
  return w;
}
export function ready(w: World, i: number) {
  if (w.phase === 'rest') w.streets[i].ready = true;
}

function begin(w: World) {
  w.round++;
  w.phase = 'start';
  w.until = w.tick + 4 * HZ;
  w.highlight = null;
  w.onBridge.fill(0);
  w.streets.forEach((s, i) => {
    const king = s.row[0];
    const p = launch(w.layout, i, w.streets.length, w.seed, w.round);
    Object.assign(king, body(king, p, Math.PI));
    s.wake = [];
    s.bends = [];
    s.velocity = point(0, 0);
    s.ready = false;
    s.safeUntil = s.turnAt = 0;
    s.roundStart = s.score;
    s.night = 0;
  });
  market(w);
  record(w, -1, { kind: 'change' });
}

function endRound(w: World) {
  for (const s of w.streets) {
    s.night = shorten(s, 1).length;
    s.velocity = point(0, 0);
    s.ready = false;
  }
  w.phase = w.round === 5 ? 'result' : 'rest';
  w.until = w.tick + HZ * (w.round === 5 ? 20 : 25);
  record(w, -1, { kind: w.phase === 'result' ? 'finish' : 'change' });
}

const identify = (h: House) => ({ id: h.id, family: h.family });

function deliver(w: World, i: number, g: Gate) {
  const s = w.streets[i];
  const value = price(s.row);
  if (!value) return;
  const sold = shorten(s, 1);
  const completed = (value - sold.length) / 3;
  s.score += value;
  s.returns++;
  s.sets += completed;
  // A turn may trade the original king into the set. Follow the actual
  // stolen house to this street's next gate, never a later trip.
  for(const b of w.bridges) {
    const m=b.story;
    if(!m||m.seat!==i||m.round!==w.round||m.paidAt||m.ended||w.tick-m.tick>HZ*25)continue;
    if(!matchesCargo(m,s.row[0],sold)){
      m.ended=true;
      continue;
    }
    m.paid=value;
    m.paidAt=w.tick;
  }
  let district = w.districts.find(d => d.gate === g && d.seat === i);
  if (!district) {
    district = { gate: g, seat: i, counts: [0, 0, 0] };
    w.districts.push(district);
  }
  for (const h of sold) district.counts[h.family]++;
  let span = -1;
  if (completed && g !== 2) {
    const b = w.bridges[(w.round - 1) * 2 + g];
    // Multiple winners of the same tick share the founding arch.
    if (b.started === -1 || b.started === w.tick) {
      span = b.index;
      b.started = w.tick;
      b.opens = w.tick + FOLD;
      b.authors.push({ seat: i, houses: [0, 1, 2].map(f => identify(sold.find(h => h.family === f)!)) });
    }
  }
  record(w, i, { kind: 'deliver', gate: g, king: identify(s.row[0]), value, sold, span });
}

function passage(w: World, seat: number, old: Point) {
  const s = w.streets[seat], now = s.row[0];
  const inDeck = bridgeAt(w, now);
  const last = w.onBridge[seat];
  if (last) {
    const b = w.bridges[Math.abs(last) - 1];
    if (last * (now.z - b.z) < 0 && Math.abs(now.z - b.z) > WATER) {
      // A late seat may make the first crossing. Sparse array holes turn
      // into nulls on the wire and in SQLite. Fill older saves as well.
      for (let i = 0; i < w.streets.length; i++) b.passages[i] ??= 0;
      b.passages[seat]++;
      record(w, seat, { kind: 'cross', span: b.index });
      w.onBridge[seat] = 0;
    } else if (!inDeck) w.onBridge[seat] = 0;
  }
  if (!last && inDeck && Math.abs(old.z - inDeck.z) > WATER) {
    w.onBridge[seat] = (inDeck.index + 1) * Math.sign(old.z - inDeck.z);
    if (!inDeck.story && price(s.row) >= 3)
      inDeck.story = { tick:w.tick, seat, opponent:-1, kind:'risk', value:price(s.row),
        round:w.round, king:identify(s.row[0]) };
  }
}

type Claim = { seat: number; target: number; time: number };
function priority(w: World, a: Claim, b: Claim) {
  const n = w.streets.length;
  const rank = (i: number) => (n + i - w.priority) % n;
  return Math.abs(a.time - b.time) > 1e-8 ? a.time - b.time : rank(a.seat) - rank(b.seat) || a.target - b.target;
}

/** Assemble immutable nominations. In an A ↔ B exchange, both original
 * tails leave first. No street can lose a house it just won. */
function steal(w: World, old: Point[], ribbons: Point[][]) {
  const list: Claim[] = [];
  const streets = w.streets;
  for (let target = 0; target < streets.length; target++) {
    const victim = streets[target];
    if (!ribbons[target].length || w.tick < victim.safeUntil || victim.row.length <= 1 ||
        peace(w, victim.row[0])) continue;
    const tail = victim.row[victim.row.length - 1];
    const ends = cloth(victim);
    for (let seat = 0; seat < streets.length; seat++) {
      const seeker = streets[seat], crown = seeker.row[0];
      if (seat === target || seeker.row.length >= MAX_ROW || dist2(tail, crown) > 9) continue;
      const time = sweep(old[seat], crown, ribbons[target], ends);
      if (time === Infinity) continue;
      const p = lerp(old[seat], crown, time);
      if (peace(w, p) || !sight(network(w).boxes, p, tail)) continue;
      list.push({ target, seat, time });
    }
  }
  if (!list.length) return;
  const taken = new Set<number>(), winners = new Set<number>();
  const exchange: { seat: number; friend: Body }[] = [];
  for (const { target, seat, time } of list.sort((a, b) => priority(w, a, b))) {
    if (taken.has(target) || winners.has(seat)) continue;
    const victim = streets[target], thief = streets[seat];
    const before = price(victim.row);
    const [friend] = shorten(victim, victim.row.length - 1);
    // A second theft breaks custody. Even taking it back later would
    // be a new encounter with its own owner and bridge.
    for(const b of w.bridges) {
      const m=b.story;
      if(m?.seat===target&&!m.paidAt&&m.caught?.id===friend.id)m.ended=true;
    }
    const at = lerp(old[seat], thief.row[0], time);
    thief.taken++;
    victim.lost++;
    victim.safeUntil = thief.safeUntil = w.tick + 5 * HZ;
    record(w, seat, { kind: 'cut', opponent: target, at, house: { ...friend }, before, after: price(victim.row) });
    const deck = bridgeAt(w, at);
    // A saving turn can immediately become a counter on the exit ramp.
    // Keep the initiating span, old owner and the transferred house linked.
    const flip=w.events.find(e=>e.kind==='flip'&&e.seat===seat&&e.opponent===target&&
      w.tick-e.tick<=HZ*2&&e.to.id===thief.row[0].id);
    const save=flip?.kind==='flip'&&(bridgeAt(w,flip.to)??bridgeAt(w,flip.from));
    if(flip?.kind==='flip'&&save&&dist2(at,save)<81){
      // A less expensive rescue may have been passed over by the editor
      // earlier. The actual counter-steal gives it a new story of its own.
      rememberAt(save,{kind:'save',seat,opponent:target,tick:flip.tick,round:w.round,
        value:flip.value,before:flip.before,king:identify(flip.to),turned:true,caught:identify(friend),
        ...(flip.relief?{relief:true}:{}),...(flip.opponentRelief?{opponentRelief:true}:{})});
    }else if(deck)rememberAt(deck,{kind:'steal',seat,opponent:target,tick:w.tick,round:w.round,
      value:before-price(victim.row),before,king:identify(thief.row[0]),caught:identify(friend)});
    exchange.push({ seat, friend });
    taken.add(target);
    winners.add(seat);
  }
  for (const { seat, friend } of exchange) join(w, streets[seat], friend);
}

function collect(w: World, old: Point[]) {
  const list: Claim[] = [];
  const boxes = network(w).boxes;
  for (let seat = 0; seat < w.streets.length; seat++) {
    const s = w.streets[seat], p = s.row[0];
    if (s.row.length >= MAX_ROW) continue;
    for (let target = 0; target < w.free.length; target++) {
      const h = w.free[target];
      if (dist2(h, p) > 3) continue;
      const from = h.boat ? point(h.x - h.boat * 3 / HZ, h.z) : h;
      const time = touch(old[seat], p, from, h, 1.16);
      if (time === Infinity || !walkable(boxes, h) || !sight(boxes, p, h)) continue;
      list.push({ target, seat, time });
    }
  }
  if (!list.length) return;
  const taken = new Set<number>();
  for (const { seat, target } of list.sort((a, b) => priority(w, a, b))) {
    const s = w.streets[seat];
    if (taken.has(target) || s.row.length >= MAX_ROW) continue;
    const h = w.free[target];
    join(w, s, body(h, h));
    record(w, seat, { kind: 'take', house: { ...h } });
    taken.add(target);
  }
  const ordinary = [...taken].filter(i => !w.free[i].boat);
  w.free = w.free.filter((_, i) => !taken.has(i));
  for (let i = 0; i < ordinary.length; i++) queue(w);
}

/** One and only rule step, shared by lessons, solo, server and replay. */
export function step(w: World, controls: ReadonlyArray<Control | undefined>) {
  if (w.phase === 'result') return;
  w.tick++;
  for (const b of w.bridges) if (b.opens === w.tick) record(w, -1, { kind: 'open', span: b.index });
  if (w.phase === 'start') {
    if (w.tick === w.until) {
      w.phase = 'run';
      w.until = w.tick + ROUND;
    }
    return;
  }
  if (w.phase === 'rest') {
    for (let i = 0; i < controls.length; i++) if (controls[i]?.ready && w.streets[i]) ready(w, i);
    if (w.tick >= w.until || w.streets.every(s => s.ready)) begin(w);
    return;
  }
  if (remaining(w) === 20 * HZ) record(w, -1, { kind: 'last' });
  if (w.round === 5 && remaining(w) === 60 * HZ) record(w, -1, { kind: 'neutral' });
  if (w.round === 4 && remaining(w) === 150 * HZ) record(w, -1, { kind: 'bell' });
  if (w.round === 4 && remaining(w) === 140 * HZ) record(w, -1, { kind: 'turnWind' });
  release(w);
  for (let i = 0; i < w.streets.length; i++) {
    if (!controls[i]?.flip || !turn(w, i)) continue;
    const flip = w.events[w.events.length - 1];
    if (flip.kind !== 'flip') continue;
    const deck = bridgeAt(w, flip.to) ?? bridgeAt(w, flip.from);
    if (deck && flip.opponent >= 0)
      rememberAt(deck,{kind:'save',seat:i,opponent:flip.opponent,tick:w.tick,round:w.round,
        value:flip.value,before:flip.before,king:identify(flip.to),turned:true});
    // A transfer alone cannot finish a river crossing.
    w.onBridge[i] = 0;
  }
  const ribbons = w.streets.map(s => s.row.length > 1 && s.safeUntil <= w.tick ? cloth(s) : []);
  const old = w.streets.map((s, i) => move(w, s, controls[i] ?? stop));
  sail(w);
  for (let i = 0; i < w.streets.length; i++) {
    passage(w, i, old[i]);
    const g = arriving(w, old[i], w.streets[i].row[0]);
    if (g !== -1) deliver(w, i, g as Gate);
  }
  steal(w, old, ribbons);
  collect(w, old);
  // Slow enough to follow the priority flag while lining up a claim.
  if ((w.until-w.tick) % (4*HZ) === 0) w.priority = (w.priority + 1) % w.streets.length;
  if (w.tick >= w.until) endRound(w);
}

export function valid(w: World) {
  const ids = new Set<number>(), boxes = network(w).boxes;
  for (const h of [...w.free, ...w.pending, ...w.streets.flatMap(s => s.row)]) {
    if (!Number.isFinite(h.x + h.z) || ids.has(h.id)) return false;
    if (!('boat' in h && h.boat) && !walkable(boxes, pos(h))) return false;
    ids.add(h.id);
  }
  return w.streets.every(s => s.row.length >= 1 && s.row.length <= MAX_ROW &&
    s.bends.length === s.row.length - 1 && s.score >= 0) &&
    w.bridges.every(b => !open(w, b) || b.authors.length);
}
