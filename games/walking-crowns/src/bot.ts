import {
  HZ, MAX_ROW, TURN, elapsed, price, remaining, speed, stop, type Control,
  type House, type Point, type Street, type Valley,
} from './model';
import { add, dist, dist2, dot, length, point, sub, unit } from './geometry';
import { cloth, direction, threat } from './procession';
import { gatePoint, gates, nearest, network, peace, plaza, routesFrom, sight, walkable } from './valley';

export type Tactic = 'court' | 'gather' | 'hunt' | 'dash' | 'camp' | 'wander' | 'edge' | 'forecast' | 'blind' | 'carousel';
export type Mind = {
  tactic: Tactic;
  thinkAt: number;
  target: number;
  aim: Point;
  mode: 'wait' | 'home' | 'cut' | 'field' | 'patrol';
  since: number;
  rng: number;
  changes: number;
};
export function mind(seat: number, tactic: Tactic = 'court'): Mind {
  return { tactic, thinkAt: 0, target: -1, aim: point(0, 0), mode: 'wait', since: 0, rng: seat + 719, changes: 0 };
}
function random(m: Mind) {
  m.rng = (Math.imul(m.rng, 1664525) + 1013904223) >>> 0;
  return m.rng / 4294967296;
}

function extra(s: Street, h: House, canTurn: boolean) {
  const withIt = [...s.row, h];
  return Math.max(price(withIt), canTurn ? price(withIt, true) : 0) - price(s.row);
}

function intercept(w: Valley, seat: number, rival: number, loose = false) {
  const enemy = w.streets[rival], me = w.streets[seat], target = cloth(enemy);
  if (!target.length || peace(w, enemy.row[0])) return;
  const p = me.row[0];
  const seam = add(target[1], sub(target[2], target[1]), 0.5);
  const gap = dist(p, seam);
  const t = Math.min(gap / speed(me), 2.4);
  if (enemy.safeUntil > w.tick + (t - 0.15) * HZ) return;
  const heading = unit(sub(target[3], target[0]));
  const v = unit(heading, length(enemy.velocity));
  const relative = sub(seam, p);
  const A = speed(me) ** 2 - dot(v, v);
  const B = dot(relative, v), C = dot(relative, relative);
  const denom = Math.sqrt(Math.max(0, B * B + A * C)) - B;
  const catchTime = denom > 0.01 ? C / denom : 9;
  if (!loose && (catchTime > 3.8 || gap > 17)) return;
  const lead = Math.min(catchTime, 2.15);
  let aim = add(seam, v, lead);
  if (gap < 2.2) aim = add(aim, unit(sub(aim, p)), 1.15);
  if (!walkable(network(w).boxes, aim) || !sight(network(w).boxes, seam, aim)) aim = seam;
  return { aim, gap, catchTime };
}

function decide(w: Valley, i: number, m: Mind) {
  const s = w.streets[i], p = s.row[0], row = s.row, n = row.length - 1;
  const route = routesFrom(w, p);
  const home = nearest(w, p, route);
  const points = price(row), turned = price(row, true);
  const charged = n > 0 && w.tick + 1 >= s.turnAt;
  const style = m.tactic;
  const skilled = ['court', 'gather', 'hunt', 'edge'].includes(style);
  const danger = threat(w, i, 3.3);
  const time = remaining(w) / HZ;
  const close = time < home.distance / speed(s) + 5;
  let flip = false;
  if (charged) {
    const onAlert = danger >= 0 && skilled;
    const escape = skilled && (close || points > n) && turned >= points &&
      dist2(row[n], gatePoint(home.gate)) + 36 < dist2(p, gatePoint(home.gate));
    flip = (turned > points && (skilled || style === 'forecast')) || escape ||
      (onAlert && (turned >= points || dist(p, w.streets[danger].row[0]) < 2.5));
  }
  const go = (mode: Mind['mode'], aim: Point, target = -1) => {
    if (mode !== m.mode || target !== m.target) {
      m.since = w.tick;
      m.changes++;
    }
    m.mode = mode;
    m.target = target;
    m.aim = aim;
  };
  if (style === 'wander') {
    m.thinkAt = w.tick + HZ * 3;
    const a = random(m) * 2 * Math.PI;
    go('patrol', add(p, point(Math.sin(a), Math.cos(a)), 20));
    return random(m) < 0.3;
  }
  if (style === 'carousel' && i < 2 && elapsed(w) > 180 && !close) {
    const other = w.streets[1 - i];
    const approach = intercept(w, i, 1 - i, true);
    go('patrol', route(approach?.aim ?? (other.row.length > 1 ? other.row[0] : point(i ? -5 : 5, 9))).via);
    return false;
  }
  if (n && (n === MAX_ROW - 1 || close || style === 'dash' || style === 'camp' ||
      (skilled && (points > n || (turned > n && charged) || n >= (style === 'hunt' ? 4 : 5))) ||
      (!skilled && n >= 3))) {
    go('home', home.via, home.gate);
    return flip;
  }

  let best = Infinity;
  let mode: Mind['mode'] = 'wait', id = -1, aim: Point = p;
  if (style !== 'camp') {
    for (const h of w.free) {
      if (h.boat && !walkable(network(w).boxes, h)) continue;
      const r = route(h);
      const improvement = extra(s, h, s.turnAt < w.tick + 4 * HZ);
      const novel = !s.row.slice(1).some(x => x.family === h.family);
      const bias = skilled ? (improvement > 1 ? 18 : (novel && n >= 1 ? 7 : 0)) : 0;
      const far = style === 'edge' && (Math.abs(h.x) < 31 && h.z < 24) ? 28 : 0;
      const d = r.distance - bias + far - Number(m.mode === 'field' && m.target === h.id) * 2.6;
      if (d < best) {
        best = d;
        aim = r.via;
        id = h.id;
        mode = 'field';
      }
    }
  }
  if (style === 'court' || style === 'hunt' || style === 'camp') {
    for (let j = 0; j < w.streets.length; j++) {
      if (i === j) continue;
      const rival = w.streets[j];
      const loose = style !== 'court';
      const target = intercept(w, i, j, loose);
      if (!target || (style === 'camp' && Math.abs(target.aim.z + 7) > 5)) continue;
      const r = route(target.aim);
      const gain = extra(s, rival.row[rival.row.length - 1], charged);
      const continuous = m.mode === 'cut' && m.target === j;
      const cost = style === 'hunt' ? -60 + r.distance : r.distance + 1.7 * target.catchTime
        - (gain > 1 ? 18 : 0) - (price(rival.row) >= 6 ? 9 : 3)
        - Number(continuous) * 3 + (rival.turnAt <= w.tick ? 4 : 0);
      if (cost < best && (loose || (r.distance < target.gap + 3 && (!continuous || w.tick - m.since < HZ * 4)))) {
        best = cost;
        aim = r.via;
        id = j;
        mode = 'cut';
      }
    }
  }
  if (mode === 'wait') {
    const x = gates[(Math.floor(w.tick / (6 * HZ)) + i) % 2];
    go('patrol', route(point(x, -6.5)).via);
  } else go(mode, aim, id);
  return flip;
}

/** Bots only see public positions and issue normal steering and button edges. */
export function drive(w: Valley, seat: number, m: Mind): Control {
  if (w.phase !== 'run') return w.phase === 'rest' ? { ...stop, ready: true } : stop;
  if (m.tactic === 'blind') return { ...stop, flip: true };
  const s = w.streets[seat], p = s.row[0];
  let flip = false;
  if (w.tick >= m.thinkAt || (m.tactic !== 'wander' && dist2(p, m.aim) < 0.25)) {
    // A seat number must not decide how quickly the driver can react.
    m.thinkAt = w.tick + 6;
    flip = decide(w, seat, m);
    if (flip) m.thinkAt = w.tick + 1;
  }
  const input = direction(p, m.aim);
  if (m.mode === 'home' && plaza(p) && s.row.length <= 1) m.thinkAt = 0;
  return flip && s.turnAt - w.tick <= 1 && TURN > 0 ? { ...input, flip } : input;
}
