// Coordinates are cell centres. Y grows down. All authoritative time is in ticks.
export const W = 76,
  H = 48,
  N = W * H,
  HZ = 20,
  END = 1800 * HZ;
export const X = (i: number) => i % W,
  Y = (i: number) => Math.floor(i / W);
export const cell = (x: number, y: number) => (x >= 0 && y >= 0 && x < W && y < H ? y * W + x : -1);
export const near = (a: number, b: number) => Math.abs(X(a) - X(b)) + Math.abs(Y(a) - Y(b));
export const around = (i: number) =>
  [i - 1, i + 1, i - W, i + W].filter((j) => j >= 0 && j < N && near(i, j) === 1);
export const air = 0,
  soil = 1,
  basalt = 2,
  coal = 3,
  iron = 4,
  copper = 5,
  gold = 6,
  diamond = 7,
  heart = 8,
  lake = 9,
  seal = 10,
  unknown = 11;
export const value = [0, 0, 0, 15, 24, 38, 77, 145, 360, 0, 0, 0, 3000, 5000, 8000];
export const hues = [
  '#36353b',
  '#716354',
  '#514c53',
  '#98a8c9',
  '#f08752',
  '#48daa9',
  '#ffca45',
  '#5de2ff',
  '#e394ff',
  '#2991cd',
  '#a494b3',
  '#3d3633',
  '#ff7798',
  '#ff7798',
  '#ff7798',
];
export const paints = ['#ffaf32', '#5ae3ef', '#fc7668', '#ad99ff', '#85d56b', '#ff9bcf'];
export const metals = [
  ['Пусто', 'Tunnel'],
  ['Сланец', 'Shale'],
  ['Базальт', 'Basalt'],
  ['Уголь', 'Coal'],
  ['Железо', 'Iron'],
  ['Медь', 'Copper'],
  ['Золото', 'Gold'],
  ['Алмаз', 'Diamond'],
  ['Аметист', 'Amethyst'],
  ['Вода', 'Water'],
  ['Запечатано', 'Sealed'],
  ['Неизвестно', 'Unknown'],
  ['Сердце I', 'Core I'],
  ['Сердце II', 'Core II'],
  ['Сердце III', 'Core III'],
];
export type Mode = 'rivals' | 'crew' | 'pairs';
export type Pilot = { name: string; bot?: 'easy' | 'normal' | 'hard' };
export type Tool = 'scan' | 'blast' | 'grab' | 'brace' | 'pump';
export type Command = { act: 'go' | 'stop' | 'home' | 'buy' | 'drop' | Tool; at: number };
export const tools: Tool[] = ['scan', 'blast', 'grab', 'brace', 'pump'];
export const rates = { scan: 24, blast: 20, grab: 15, brace: 9, pump: 18 };
export const unlocks = [480, 1020, 1500];
export const core = (q: Rig) => q.ore.find((o) => o >= 12) ?? 0;
export const capacity = (p: Rig) => 4 + 2 * p.gear[1];
export const bill = (p: Rig, i: number) => [85, 285, 690][p.gear[i]] ?? Infinity;
export const offer = (tick: number) =>
  [copper, iron, coal, gold, copper, diamond, iron, copper, gold, diamond][
    Math.min(9, Math.floor(tick / (180 * HZ)))
  ];
export const price = (tick: number, o: number) => value[o] * (o === offer(tick) ? 3 : 1);
export const load = (p: Rig, tick: number) => p.ore.reduce((s, o) => s + price(tick, o), 0);
export type Rig = Pilot & {
  id: number;
  team: number;
  base: number;
  pos: number;
  next: number;
  face: number;
  progress: number;
  path: number[];
  trail: number[];
  ore: number[];
  score: number;
  cash: number;
  gear: number[];
  cool: Record<Tool, number>;
  guard: number;
  notice: string;
  amount: number;
  when: number;
  goal: number;
  wait: number;
  stolen: number;
  trips: number;
};
export type Mine = {
  seed: number;
  tick: number;
  mode: Mode;
  tiles: number[];
  seen: number[][];
  rigs: Rig[];
  braces: Record<number, number>;
  vaults: number[];
  fault: number[];
  quake: number;
  loose: Record<number, number[]>;
  pulse: number;
  flash: number;
};
export function random(seed: number) {
  let n = seed >>> 0;
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function circle(i: number, r: number) {
  const cells: number[] = [];
  for (let a = -r; a <= r; a++)
    for (let b = -r; b <= r; b++) {
      const j = cell(X(i) + a, Y(i) + b);
      if (j >= 0 && a * a + b * b <= r * r) cells.push(j);
    }
  return cells;
}
function reveal(m: Mine, p: Rig, r = 4) {
  const s = m.seen[p.team];
  for (const i of circle(p.pos, r)) s[i] = 1;
}
export function create(seed: number, players: Pilot[], mode: Mode = 'rivals'): Mine {
  const rand = random(seed),
    pick = (k: number) => Math.floor(rand() * k);
  const tiles: number[] = Array.from({ length: N }, (_, i) =>
    Y(i) < 2 ? air : rand() < Y(i) / 115 ? basalt : soil,
  );
  for (let n = 0; n < 45; n++) {
    const c = cell(3 + pick(W - 6), 6 + pick(H - 9)),
      r = 1 + pick(3);
    for (const i of circle(c, r)) tiles[i] = Y(i) >= Y(c) + r - 1 && n % 3 === 0 ? lake : air;
  }
  for (let n = 0; n < 330; n++) {
    let i = cell(pick(W), 3 + pick(H - 3));
    const o = Math.min(diamond, coal + pick(3) + Math.floor(Y(i) / 17));
    for (let a = pick(6) + 2; a > 0; a--) {
      if (tiles[i] === soil || tiles[i] === basalt) tiles[i] = o;
      const ar = around(i);
      i = ar[pick(ar.length)];
    }
  }
  const vaults = [cell(33 + pick(11), 13), cell(rand() < 0.5 ? 19 : 56, 30), cell(33 + pick(11), 42)];
  vaults.forEach((c) => circle(c, 2).forEach((i) => (tiles[i] = seal)));
  // Keep the lobby order for identities and teams. In a free-for-all
  // the centre is closer to two cores. Draw the lift assignment afresh
  // for every shaft so it is independent of who created the room.
  const positions = players.map((_, i) => i);
  if (mode === 'rivals' && players.length > 2) {
    for (let i = positions.length - 1; i > 0; i--) {
      const j = pick(i + 1);
      [positions[i], positions[j]] = [positions[j], positions[i]];
    }
  }
  const rigs: Rig[] = players.map((pilot, id) => {
    const team = mode === 'pairs' ? id % 2 : mode === 'crew' ? Number(!!pilot.bot) : id;
    const base = cell(Math.floor((W * (positions[id] + 0.5)) / players.length), 1);
    for (let j = 0; j < 4; j++) tiles[base + j * W] = j === 0 ? air : [0, copper, iron, copper][j];
    tiles[base + W + 1] = gold;
    tiles[base + 2 * W - 1] = coal;
    return {
      ...pilot,
      id,
      team,
      base,
      pos: base,
      next: -1,
      progress: 0,
      face: 1,
      path: [],
      trail: [],
      ore: [],
      score: 0,
      cash: 0,
      gear: [0, 0, 0, 0, 0],
      cool: { scan: 0, blast: 0, grab: 0, brace: 0, pump: 0 },
      guard: 0,
      notice: '',
      amount: 0,
      when: -400,
      goal: -1,
      wait: HZ * (2 + id),
      stolen: 0,
      trips: 0,
    };
  });
  const m: Mine = {
    seed,
    mode,
    tick: 0,
    tiles,
    rigs,
    seen: rigs.map(() => Array(N).fill(0)),
    braces: {},
    vaults,
    quake: HZ * 240,
    fault: [],
    loose: {},
    flash: -200,
    pulse: -1,
  };
  for (const p of rigs) {
    reveal(m, p, 5);
    for (const v of vaults) for (const j of circle(v, 2)) m.seen[p.team][j] = 1;
  }
  return m;
}
export const visible = (m: Mine, p: Rig, i: number) => (m.seen[p.team][i] ? m.tiles[i] : unknown);
export const canSee = (m: Mine, p: Rig, q: Rig) =>
  q.team === p.team ||
  !!core(q) ||
  m.rigs.some(
    (a) =>
      a.team === p.team &&
      near(a.pos, q.pos) <= (m.tick < a.cool.scan - (rates.scan - 7) * HZ ? 14 : 6 + a.gear[3]),
  );
export const totals = (m: Mine) =>
  m.rigs.reduce(
    (a, p) => {
      a[p.team] = (a[p.team] ?? 0) + p.score;
      return a;
    },
    {} as Record<number, number>,
  );
export const baseAt = (m: Mine, p: Rig, i: number) => m.rigs.some((q) => q.team === p.team && q.base === i);
export function duration(p: Rig, tile: number) {
  const travel = (0.26 + 0.023 * p.ore.length) / (1 + 0.27 * p.gear[2]);
  if (tile === air) return travel;
  if (tile === lake) return travel * 3.5;
  if (tile === seal) return Infinity;
  if (tile >= 12) return travel + 4 / (1 + 0.35 * p.gear[0]);
  return travel + ([0, 1.05, 3, 1, 1.2, 1.35, 1.9, 2.4, 2.9][tile] ?? 1.5) / (1 + 0.35 * p.gear[0]);
}
// Weighted shortest paths. Unknown rock has the same cost for all ores.
// This is also the only map available to the automatic return and bot planner.
export function route(m: Mine, p: Rig, to: number) {
  if (to === p.pos || to < W || to >= N || visible(m, p, to) === seal) return [];
  const cost = new Float64Array(N).fill(Infinity),
    prev = new Int32Array(N).fill(-1);
  const queue: [number, number][] = [];
  function push(i: number, c: number) {
    const item: [number, number] = [i, c + near(i, to) * duration(p, air)];
    let a = queue.length;
    while (a > 0) {
      const b = (a - 1) >> 1;
      if (queue[b][1] <= item[1]) break;
      queue[a] = queue[b];
      a = b;
    }
    queue[a] = item;
  }
  cost[p.pos] = 0;
  push(p.pos, 0);
  while (queue.length) {
    const [i, weight] = queue[0],
      last = queue.pop()!;
    if (queue.length) {
      let a = 0;
      while (a * 2 + 1 < queue.length) {
        let b = a * 2 + 1;
        if (b + 1 < queue.length && queue[b + 1][1] < queue[b][1]) b++;
        if (queue[b][1] >= last[1]) break;
        queue[a] = queue[b];
        a = b;
      }
      queue[a] = last;
    }
    if (i === to) break;
    if (weight > cost[i] + near(i, to) * duration(p, air) + 0.0001) continue;
    for (const j of around(i)) {
      if (j < W) continue;
      const c = cost[i] + duration(p, visible(m, p, j));
      if (c < cost[j]) {
        cost[j] = c;
        prev[j] = i;
        push(j, c);
      }
    }
  }
  const path: number[] = [];
  if (prev[to] >= 0) for (let i = to; i !== p.pos; i = prev[i]) path.push(i);
  return path.reverse();
}
function note(m: Mine, p: Rig, msg: string, n = 0) {
  p.notice = msg;
  p.amount = n;
  p.when = m.tick;
}
function halt(p: Rig) {
  p.path = [];
  p.goal = -1;
  p.next = -1;
  p.progress = 0;
}
function plan(m: Mine, p: Rig, to: number) {
  if (p.goal === to && p.path.length) return;
  const path = route(m, p, to);
  if (path[0] !== p.next) {
    p.progress = 0;
    p.next = -1;
  }
  p.goal = to;
  p.path = path;
}
export function command(m: Mine, p: Rig, { act, at }: Command) {
  if (m.tick >= END || !Number.isInteger(at) || at < 0 || at >= N) return;
  if (act === 'stop') {
    halt(p);
    return;
  }
  if (act === 'home') {
    const home = m.rigs
      .filter((q) => q.team === p.team)
      .sort((a, b) => near(p.pos, a.base) - near(p.pos, b.base))[0].base;
    plan(m, p, home);
    return;
  }
  if (act === 'go') {
    if (at < W) return;
    if (visible(m, p, at) === seal) {
      note(m, p, 'locked');
      return;
    }
    if (at === p.pos) halt(p);
    else plan(m, p, at);
    return;
  }
  if (act === 'buy') {
    if (at > 4) return;
    const cost = bill(p, at);
    if (p.cash < cost) {
      note(m, p, 'poor');
      return;
    }
    p.gear[at]++;
    p.cash -= cost;
    note(m, p, 'upgrade');
    return;
  }
  if (act === 'drop') {
    if (p.ore.length) (m.loose[p.pos] ??= []).push(p.ore.pop()!);
    return;
  }
  if (!tools.includes(act) || p.cool[act] > m.tick) return;
  if (act === 'scan') {
    reveal(m, p, 11 + 2 * p.gear[3]);
    note(m, p, 'scanned');
  }
  if (act === 'brace') {
    if (m.braces[p.pos] !== undefined) {
      note(m, p, 'safe');
      return;
    }
    if (Y(p.pos) < 2) {
      note(m, p, 'below');
      return;
    }
    m.braces[p.pos] = p.team;
    note(m, p, 'safe');
  }
  if (act === 'blast') {
    if (near(p.pos, at) !== 1 || Y(at) < 2 || m.tiles[at] === seal) {
      note(m, p, 'adjacent');
      return;
    }
    if (m.tiles[at] === air || m.tiles[at] === lake) {
      if (protectedAt(m, at) || m.rigs.some((q) => q.pos === at)) {
        note(m, p, 'protected');
        return;
      }
      m.tiles[at] = basalt;
      note(m, p, 'closed');
    } else {
      for (const i of [at, ...around(at)]) {
        const t = m.tiles[i];
        if (t === seal || t === lake || t === air) continue;
        if (value[t]) (m.loose[i] ??= []).push(t);
        m.tiles[i] = air;
      }
      note(m, p, 'open');
    }
    m.pulse = at;
    m.flash = m.tick;
  }
  if (act === 'pump') {
    if (near(p.pos, at) > 2 || ![air, lake].includes(m.tiles[at]) || Y(at) < 2) {
      note(m, p, 'water');
      return;
    }
    const t = m.tiles[at] === lake ? air : lake;
    const spots = circle(at, 2).filter(
      (i) =>
        Y(i) >= 2 &&
        m.tiles[i] !== t &&
        [air, lake].includes(m.tiles[i]) &&
        (!protectedAt(m, i) || t === air),
    );
    if (!spots.length) {
      note(m, p, 'protected');
      return;
    }
    for (const i of spots) m.tiles[i] = t;
    note(m, p, t ? 'flood' : 'dry');
  }
  if (act === 'grab') {
    // At two squares a cable needs a free intermediate tile. A blocked
    // corridor can cut a pursuit short, even with the core broadcasting.
    const d = near(p.pos, at);
    if (
      d > 2 ||
      (d === 2 && !around(p.pos).some((j) => near(j, at) === 1 && [air, lake].includes(m.tiles[j])))
    ) {
      note(m, p, d > 2 ? 'range' : 'blocked');
      return;
    }
    const rival =
      m.rigs.find((q) => q.team !== p.team && q.pos === at) ??
      m.rigs.find((q) => q.team !== p.team && canSee(m, p, q) && q.trail.slice(0, q.ore.length).includes(at));
    // Only the owner may give a load away. A blocked attempt on a rival
    // can never donate to a teammate occupying the same square.
    const ally =
      !rival && !p.bot ? m.rigs.find((q) => q !== p && q.team === p.team && q.pos === at) : undefined;
    if (ally) {
      if (!p.ore.length || ally.ore.length >= capacity(ally) || Y(ally.pos) < 2) {
        note(m, p, 'handoffMiss');
        return;
      }
      const o = takeLoad(p);
      ally.ore.push(o);
      note(m, ally, 'received', o);
      note(m, p, 'sent', o);
    } else {
      if (
        !rival ||
        !rival.ore.length ||
        rival.guard > m.tick ||
        Y(rival.pos) < 2 ||
        p.ore.length >= capacity(p)
      ) {
        note(m, p, 'miss');
        return;
      }
      const o = takeLoad(rival);
      p.ore.push(o);
      p.stolen++;
      note(m, rival, 'robbed', o);
      note(m, p, 'stole', o);
      rival.guard = m.tick + (10 + 6 * rival.gear[4]) * HZ;
    }
  }
  p.cool[act] = m.tick + rates[act] * HZ;
}
function takeLoad(p: Rig) {
  const special = core(p);
  return special ? p.ore.splice(p.ore.indexOf(special), 1)[0] : p.ore.pop()!;
}
function protectedAt(m: Mine, i: number) {
  return m.braces[i] !== undefined || around(i).some((j) => m.braces[j] !== undefined);
}
function advance(m: Mine, p: Rig) {
  if (!p.path.length) return;
  const j = p.path[0];
  if (near(p.pos, j) !== 1 || m.tiles[j] === seal) {
    halt(p);
    return;
  }
  p.next = j;
  p.face = j - p.pos;
  const tile = m.tiles[j];
  p.progress += 1 / (duration(p, tile) * HZ);
  if (p.progress < 1) return;
  p.trail.unshift(p.pos);
  p.trail.length = Math.min(10, p.trail.length);
  p.pos = j;
  p.progress = 0;
  p.next = -1;
  p.path.shift();
  if (tile !== lake) m.tiles[j] = air;
  if (value[tile]) (m.loose[j] ??= []).push(tile);
  const stash = m.loose[j];
  if (stash?.some((o) => o >= 12) && p.ore.length === capacity(p) && !core(p)) {
    const k = stash.findIndex((o) => o >= 12);
    const rare = stash.splice(k, 1)[0];
    stash.push(p.ore.pop()!, rare);
  }
  while (stash?.length && p.ore.length < capacity(p)) {
    const o = stash.pop()!;
    p.ore.push(o);
    note(m, p, p.ore.length === capacity(p) ? 'full' : 'found', o);
  }
  if (stash && !stash.length) delete m.loose[j];
  if (stash?.length) note(m, p, 'full');
  reveal(m, p, 4 + p.gear[3]);
  if (baseAt(m, p, j) && p.ore.length) {
    const amount = load(p, m.tick);
    p.score += amount;
    p.cash += amount;
    p.trips++;
    p.ore = [];
    note(m, p, 'sold', amount);
  }
  if (!p.path.length) p.goal = -1;
}

function botMove(m: Mine, p: Rig) {
  const hard = p.bot === 'hard',
    easy = p.bot === 'easy';
  if (hard && m.tick % 10 === p.id && p.path.length) {
    const j = p.path[0];
    if (m.tiles[j] === lake) command(m, p, { act: 'pump', at: j });
    else if (m.tiles[j] === basalt) command(m, p, { act: 'blast', at: j });
    if (m.fault.some((i) => near(i, p.pos) <= 1)) command(m, p, { act: 'brace', at: 0 });
  }
  if (!easy && m.tick % 10 === p.id && p.cool.grab <= m.tick) {
    const prey = m.rigs.find((q) => q.team !== p.team && q.ore.length && near(q.pos, p.pos) <= 2);
    if (prey) command(m, p, { act: 'grab', at: prey.pos });
  }
  if (!easy && m.tick % (HZ * 3) === p.id && !core(p) && p.ore.length < capacity(p)) {
    const target = m.rigs.find((q) => q.team !== p.team && core(q) && near(q.pos, p.pos) < (hard ? 15 : 8));
    if (target) {
      plan(m, p, target.pos);
      return;
    }
  }
  if (p.path.length || p.wait > m.tick) return;
  const rand = random((m.seed + p.id * 1109 + Math.imul(m.tick, 6741)) >>> 0);
  p.wait = m.tick + Math.floor(HZ * ((easy ? 6 : hard ? 1.5 : 3.3) + rand() * 2));
  const priorities = hard
    ? [0, 1, 2, 0, 1, 2, 3, 4, 0, 2, 1, 3, 3, 4, 4]
    : [1, 2, 0, 3, 0, 1, 2, 4, 1, 2, 0, 3, 4, 3, 4];
  const buy = priorities[p.gear.reduce((a, b) => a + b, 0)];
  if (bill(p, buy) <= p.cash) command(m, p, { act: 'buy', at: buy });
  if (!easy && p.cool.scan <= m.tick) command(m, p, { act: 'scan', at: 0 });
  const time = (END - m.tick) / HZ;
  if (
    p.ore.length &&
    (p.ore.length >= capacity(p) || time < near(p.pos, p.base) * 0.65 + 16 || load(p, m.tick) > 1100)
  ) {
    command(m, p, { act: 'home', at: 0 });
    return;
  }
  let best = 0,
    goal = -1;
  const known = m.seen[p.team];
  for (let j = 2 * W; j < N; j++) {
    if (!known[j]) continue;
    const o = m.loose[j]?.at(-1) ?? m.tiles[j];
    if (!value[o]) continue;
    const d = near(j, p.pos);
    const score =
      ((o >= 12 ? 1600 : easy ? 1 : (hard ? price(m.tick, o) : value[o]) ** 0.72) * (0.76 + rand() * 0.45)) /
      (2 + d + (m.rigs.some((q) => q.team === p.team && q.goal === j) ? 40 : 0));
    if (score > best) {
      best = score;
      goal = j;
    }
  }
  if (goal < 0) goal = cell(Math.floor(rand() * W), 5 + Math.floor(rand() * (H - 5)));
  plan(m, p, goal);
}
export function step(m: Mine) {
  if (m.tick >= END) return;
  m.tick++;
  const v = unlocks.indexOf(m.tick / HZ);
  if (v !== -1) for (const j of circle(m.vaults[v], 2)) m.tiles[j] = j === m.vaults[v] ? 12 + v : heart;
  if (m.tick === m.quake - 20 * HZ && m.quake < END) {
    const randomCell = random(m.seed ^ m.tick);
    const tunnels = m.tiles
      .map((_, j) => j)
      .filter((j) => Y(j) > 2 && m.tiles[j] === air && !protectedAt(m, j));
    const fault = new Set<number>();
    for (let k = 0; k < Math.min(14, Math.ceil(tunnels.length / 14)); k++) {
      const j = tunnels[Math.floor(randomCell() * tunnels.length)];
      for (const i of [j, ...around(j)])
        if (Y(i) >= 2 && m.tiles[i] === air && !protectedAt(m, i)) fault.add(i);
    }
    m.fault = [...fault];
  }
  if (m.tick === m.quake) {
    for (const i of m.fault)
      if (!protectedAt(m, i) && !m.rigs.some((q) => q.pos === i) && m.tiles[i] === air) m.tiles[i] = basalt;
    // Every shock exposes fresh pockets even in an exhausted six-player mine.
    const roll = random(m.seed ^ m.tick ^ 168562);
    const sites = m.tiles.map((_, i) => i).filter((i) => Y(i) > 10 && m.tiles[i] === air);
    for (let n = 0; n < m.rigs.length * 3 && sites.length; n++) {
      const center = sites[Math.floor(roll() * sites.length)];
      const mineral = roll() < 0.055 ? heart : roll() < 0.41 ? diamond : gold;
      for (const i of circle(center, 1)) {
        if (
          ![basalt, soil, air].includes(m.tiles[i]) ||
          protectedAt(m, i) ||
          m.rigs.some((q) => q.pos === i) ||
          m.loose[i]
        )
          continue;
        if (m.tiles[i] === air) {
          m.loose[i] = [mineral];
        } else m.tiles[i] = mineral;
      }
    }
    m.fault = [];
    m.quake += (m.tick < 1200 * HZ ? 210 : 95) * HZ;
  }
  for (let a = 0; a < m.rigs.length; a++) {
    const p = m.rigs[(m.tick + a) % m.rigs.length];
    if (p.bot) botMove(m, p);
    advance(m, p);
  }
}
// Send a personal cutaway. Other teams never receive the generator seed,
// unexplored rock, steering destination or the contents of hidden wagons.
export function snapshot(m: Mine, id: number) {
  const me = m.rigs[id],
    known = m.seen[me.team];
  const rigs = m.rigs.map((q) => {
    if (q === me)
      return {
        ...q,
        ore: [...q.ore],
        gear: [...q.gear],
        path: [...q.path],
        trail: [...q.trail],
        cool: { ...q.cool },
      };
    const visible = canSee(m, me, q);
    return {
      ...q,
      ore: visible ? q.ore.map((o) => (o >= 12 ? o : iron)) : [],
      trail: visible ? q.trail.slice(0, q.ore.length) : [],
      path: [],
      goal: -1,
      progress: visible ? q.progress : 0,
      next: visible ? q.next : -1,
      pos: visible ? q.pos : -1,
      face: visible ? q.face : 1,
      cool: { scan: 0, blast: 0, brace: 0, pump: 0, grab: 0 },
      gear: [0, 0, 0, 0, 0],
      when: -999,
      notice: '',
      amount: 0,
      cash: 0,
      wait: 0,
    };
  });
  const filter = (i: string) => !!known[+i];
  return {
    ...m,
    seed: 0,
    seen: [],
    rigs,
    tiles: m.tiles.map((t, i) => (known[i] ? t : unknown)),
    fault: m.fault.filter((i) => known[i]),
    braces: Object.fromEntries(Object.entries(m.braces).filter(([i]) => filter(i))),
    loose: Object.fromEntries(
      Object.entries(m.loose).filter(([i, os]) => filter(i) || os.some((o) => o >= 12)),
    ),
    pulse: known[m.pulse] ? m.pulse : -1,
    flash: known[m.pulse] ? m.flash : -200,
  };
}
