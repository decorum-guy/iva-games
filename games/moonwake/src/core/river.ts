export const GOAL = 6;
export const BANK = 4;
export const SPACING = 10;
export const REACH = 150;
export const ROUTE = [
  [0, 0, -2, -3, -1, 1, 3, 2, 0, -2, -3, 0],
  [1, 3, 1, -2, -3, 0, 3, 0, -3, -1, 2, 0],
  [-2, 1, 3, -1, -3, 1, 2, -2, 1, -3, 0, 3],
];
export const pace = [6.8, 8.15, 9.5];
export type Buoy = { x: number; at: number; kind: 'fire' | 'rock' };
export const course: Buoy[][] = ROUTE.map((lights, stage) =>
  lights.flatMap((x, i) => {
    const at = (i + 2) * SPACING;
    const items: Buoy[] = [{ x, at, kind: 'fire' }];
    if (stage > 0 || i >= 4) {
      const rock = x > 0 ? x - 3 : x < 0 ? x + 3 : i % 2 ? 3 : -3;
      items.push({ x: rock, at, kind: 'rock' });
      if (stage === 2 && !x) items.push({ x: -rock, at, kind: 'rock' });
    }
    return items;
  }),
);
export type Run = {
  stage: number; distance: number; x: number; vx: number;
  fires: number; carried: number; chain: number; longest: number;
  score: number; startScore: number; startChain: number; startLongest: number;
};
export function voyage(): Run {
  return { stage: 0, distance: 0, x: 0, vx: 0, fires: 0, carried: 0, chain: 0, longest: 0,
    score: 0, startScore: 0, startChain: 0, startLongest: 0 };
}
export function retry(r: Run): Run {
  return { ...r, distance: 0, x: 0, vx: 0, fires: 0, chain: r.startChain, longest: r.startLongest, score: r.startScore };
}
export type Signal = 'fire' | 'rock' | 'miss' | 'gate' | 'win' | 'short';
export const limit = (x: number) => Math.min(BANK, Math.max(-BANK, x));
export function advance(r: Run, seconds: number, direction: number, target: number | null, emit: (s: Signal) => void) {
  // Substep turns as well as collisions. A dropped frame must never skip a lantern.
  while (seconds > 0) {
    const dt = Math.min(seconds, 1 / 120);
    seconds -= dt;
    const speed = 8.5;
    const aim = target === null ? direction * speed : Math.max(-speed, Math.min(speed, (target - r.x) * 11));
    r.vx += (aim - r.vx) * (1 - Math.exp(-dt * 19));
    r.x = limit(r.x + r.vx * dt);
    if (Math.abs(r.x) === BANK) r.vx = 0;
    const from = r.distance;
    r.distance += pace[r.stage] * dt;
    for (const mark of course[r.stage]) {
      if (from >= mark.at || r.distance < mark.at) continue;
      const dx = Math.abs(r.x - mark.x);
      if (mark.kind === 'fire' && dx < 1.11) {
        r.fires++;
        r.chain++;
        r.longest = Math.max(r.chain, r.longest);
        r.score += 100 + 10 * Math.min(10, r.chain - 1);
        emit('fire');
      } else if (mark.kind === 'rock' && dx < 0.94) {
        r.fires = Math.max(0, r.fires - 1);
        r.chain = 0;
        emit('rock');
      } else if (mark.kind === 'fire') {
        r.chain = 0;
        emit('miss');
      }
    }
    if (r.distance >= REACH) {
      r.distance = REACH;
      if (r.fires < GOAL) { emit('short'); return; }
      if (r.stage === ROUTE.length - 1) { emit('win'); return; }
      r.carried += r.fires;
      r.startChain = r.chain;
      r.startLongest = r.longest;
      r.startScore = r.score;
      r.stage++;
      r.fires = 0;
      r.distance -= REACH;
      emit('gate');
    }
  }
}

export function restore(raw: string | null): Run | null {
  if (!raw) return null;
  try {
    const r = JSON.parse(raw);
    if (!r || Object.keys(voyage()).some(k => !Number.isFinite(r[k]))) return null;
    if (!Number.isInteger(r.stage) || r.stage < 0 || r.stage >= ROUTE.length || r.distance < 0 ||
        r.distance >= REACH || Math.abs(r.x) > BANK || Math.abs(r.vx) > 9) return null;
    for (const k of ['fires', 'carried', 'score', 'chain', 'longest', 'startScore', 'startChain', 'startLongest']) {
      if (!Number.isInteger(r[k]) || r[k] < 0 || r[k] > 7200) return null;
    }
    if (r.fires > 12 || r.carried > 12 * r.stage || r.longest > 36 || r.chain > r.longest) return null;
    return r;
  } catch { return null; }
}
