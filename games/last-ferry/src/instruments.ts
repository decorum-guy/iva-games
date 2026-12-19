import { cluster } from './dial';
import { angle, at, city, clamp, dist, relative, type Path, type Sample, type XY } from './roads';
import { order, place, specs, type Race } from './race';
export const clock = (sec: number) =>
  Math.floor(Math.round(sec * 1000) / 60000) +
  ':' +
  ((Math.round(sec * 1000) % 60000) / 1000).toFixed(3).padStart(6, '0');
type Turn = { start: number; end: number; delta: number; fork: boolean };
const cues = new WeakMap<Path, Turn[]>();
// Accumulate heading over a whole arc. A long gentle bend may never meet
// the turn threshold in any single short lookahead window.
function turns(path: Path) {
  const found = cues.get(path);
  if (found) return found;
  const out: Turn[] = [];
  let arc: Turn | undefined;
  for (let i = 1; i < path.p.length; i++) {
    const p = path.p[i - 1],
      q = path.p[i],
      delta = angle(q.a - p.a);
    if (p.id !== q.id) {
      arc = undefined;
      const node = [...p.id].find((k) => q.id.includes(k));
      if (!node) continue;
      const exits = Object.keys(city.direct).filter((key) => key[0] === node && !p.id.includes(key[1]));
      if (exits.length < 2) continue;
      // Shared tangents at B, E and G. Compare the outgoing branches farther
      // down the road so the chosen side is unambiguous at the split.
      const choices = exits
        .map((key) => {
          const v = relative(p, at(city.direct[key], 180));
          return { key, dir: Math.atan2(v.d, v.s) };
        })
        .sort((a, b) => a.dir - b.dir);
      const index = choices.findIndex((v) => q.id.includes(v.key[1]));
      if (index < 0) continue;
      const dir = choices[index].dir;
      const parallel = choices.length === 2 && choices[1].dir - choices[0].dir < 0.8;
      const side = parallel ? (index ? 1 : -1) : Math.abs(dir) > 0.38 ? Math.sign(dir) : 0;
      out.push({ start: q.s, end: q.s + 4, delta: side, fork: true });
    } else if (Math.abs(delta) > 0.00045 * (q.s - p.s)) {
      if (!arc || arc.end < p.s - 4 || delta * arc.delta < 0) {
        arc = { start: p.s, end: q.s, delta: 0, fork: false };
        out.push(arc);
      }
      arc.end = q.s;
      arc.delta += delta;
    }
  }
  const visible = out.filter((t) => t.fork || Math.abs(t.delta) > 0.105);
  cues.set(path, visible);
  return visible;
}
export function maneuver(path: Path, s: number) {
  const options = turns(path);
  const first = options.find((v) => v.end > s + (v.fork ? 0 : 10) && v.start < s + 350);
  const fork = options.find((v) => v.fork && v.end > s && v.start < s + 225);
  const turn = fork ?? first;
  if (!turn) return;
  return {
    fork: turn.fork,
    side: Math.sign(turn.delta),
    sharp: Math.abs(turn.delta) > 0.8,
    distance: Math.max(0, Math.round(turn.start - s)),
  };
}
// Place rivals in order of proximity, keeping their true anchors on the road.
export function markerPositions(points: { x: number; y: number }[]) {
  const placed = [{ x: 0, y: 0 }];
  return points.map(({ x, y }) => {
    let best = { x, y },
      cost = Infinity;
    for (let ring = 0; ring <= 4; ring++) {
      for (let i = 0; i < (ring ? 16 : 1); i++) {
        const u = x + Math.cos((i * Math.PI) / 8) * ring * 6,
          v = y + Math.sin((i * Math.PI) / 8) * ring * 6;
        if (Math.hypot(u, v + 43) > 83 || placed.some((p, j) => Math.hypot(u - p.x, v - p.y) < (j ? 10 : 15)))
          continue;
        const score = ring * 6 + (u * x < 0 ? 8 : 0) + (v * y < 0 ? 12 : 0) + Math.abs(v - y) * 0.25;
        if (score < cost) {
          cost = score;
          best = { x: u, y: v };
        }
      }
      if (cost <= (ring + 1) * 6) break;
    }
    placed.push(best);
    return best;
  });
}
export function chart(el: HTMLCanvasElement) {
  const ctx = el.getContext('2d')!;
  const w = el.width,
    h = el.height;
  const scale = Math.min(w / 3550, h / 2660);
  const xy = (p: XY) => [w / 2 + (p.x - 1390) * scale, h / 2 - (p.z + 510) * scale] as const;
  function stroke(r: Path, color: string, size: number) {
    ctx.beginPath();
    ctx.lineJoin = 'round';
    for (const p of r.p) ctx.lineTo(...xy(p));
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.stroke();
  }
  function dot(p: XY, color: string, r = 11) {
    ctx.beginPath();
    ctx.arc(...xy(p), r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  return {
    draw(r: Race, full = false) {
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      const f = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      f.addColorStop(0, '#ffffff2e');
      f.addColorStop(1, '#ffffff00');
      ctx.fillStyle = f;
      for (let x = 0; x < w; x += 32) for (let y = 0; y < h; y += 32) ctx.fillRect(x, y, 3, 3);
      ctx.lineCap = 'round';
      for (const road of Object.values(city.roads)) stroke(road, '#85919e83', 5);
      const line = full ? r.nav : r.route.lap;
      if (line) {
        ctx.shadowColor = '#ff973850';
        ctx.shadowBlur = 23;
        stroke(line, '#ffc075', 11);
        ctx.shadowBlur = 0;
        stroke(line, '#ffe7c0', 4);
      }
      for (const i of r.items) if (i.owner < 0) dot(i, '#56baff', 9);
      if (full && r.goal) dot(r.goal, '#ff874f', 13);
      dot(r.grid[0], '#121719', 20);
      dot(r.grid[0], '#fff', 13);
      ctx.restore();
    },
    pick(x: number, y: number) {
      const rect = el.getBoundingClientRect();
      const target = {
        x: 1390 + (((x - rect.left) / rect.width - 0.5) * w) / scale,
        z: -510 - (((y - rect.top) / rect.height - 0.5) * h) / scale,
      };
      let best = Infinity,
        out!: Sample;
      for (const road of Object.values(city.roads))
        for (const p of road.p) {
          const d = dist(target, p);
          if (d < best) {
            best = d;
            out = p;
          }
        }
      return out;
    },
  };
}
// Estimate the entry speed of the tightest upcoming bend. The distance
// budget includes time to lift and brake, then leaves grip for steering.
export function corner(path: Path, s: number, r: Race, direction = 1) {
  const q = r.grid[0],
    spec = specs[q.model];
  if (q.v < 16) return;
  const wet = q.wet.reduce((a, b) => a + b, 0) / 4;
  const grip = spec.grip * (1 - 0.23 * wet) * 0.79;
  let speed = Infinity;
  const reach = Math.min(295, (direction > 0 ? path.length - s : s) - 9);
  for (let d = 12; d < reach; d += 8) {
    const atDistance = s + direction * d;
    const curve = Math.abs(angle(at(path, atDistance + 9).a - at(path, atDistance - 9).a)) / 18;
    if (curve < 0.0033) continue;
    const goal = Math.sqrt(grip / curve);
    const stopDist = (q.v * q.v - goal * goal) / (2 * spec.stop * (1 - 0.23 * wet) * 0.83);
    if (q.v > goal + 2 && d <= stopDist + 1.16 * q.v && goal < speed) speed = goal;
  }
  if (speed < Infinity) return Math.max(15, Math.floor((speed * 3.6) / 5) * 5);
}
export function instruments(el: HTMLCanvasElement) {
  const c = el.getContext('2d')!,
    drawDial = cluster();
  const amber = '#ffcb82',
    gold = '#ffc278',
    white = '#fff';
  function text(
    s: string,
    x: number,
    y: number,
    size: number,
    color = white,
    align: CanvasTextAlign = 'center',
    weight = '700',
  ) {
    c.font = weight + ' ' + size + 'px "Roboto Condensed",sans-serif';
    c.fillStyle = color;
    c.textAlign = align;
    c.shadowColor = '#010509ef';
    c.shadowBlur = 5;
    c.shadowOffsetY = 1.5;
    c.fillText(s, x, y);
    c.shadowBlur = 0;
    c.shadowOffsetY = 0;
    c.shadowColor = 'transparent';
  }
  const dot = (x: number, y: number, r: number, col: string | CanvasGradient) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = col;
    c.fill();
  };
  return (r: Race, en: boolean, touch: boolean) => {
    const w = el.clientWidth,
      h = el.clientHeight,
      dpr = Math.min(2, devicePixelRatio);
    if (!w || !h) return;
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    const q = r.grid[0],
      isRace = r.mode === 'race',
      free = r.mode === 'free';
    const line = free ? r.nav : r.route.line,
      s = free ? 0 : q.s;
    const short = h < 500,
      small = w < 650;
    const tallPads = touch && w < 660 && h >= 500;
    const margin = short ? 9 : small ? 12 : Math.min(36, Math.round(w * 0.024));
    const rad = Math.max(47, Math.min(128, w * 0.104 + (small ? 13 : 0), h * 0.162));
    // Below 626 CSS pixels desktop hints use two rows. The dial and
    // route should leave the same clearance as the bumper.
    const keys = w <= 625 ? 70 : short ? 37 : 48;
    const bottom = h - (touch ? (tallPads ? 141 : short ? 69 : 94) : keys);
    const center = bottom - rad,
      scale = rad / 88;
    drawDial(c, q, w - rad - margin, center, rad, en);
    c.save();
    const mapX = rad + margin;
    c.translate(mapX, center);
    c.scale(scale, scale);
    const glass = c.createRadialGradient(-23, -53, 7, 0, 0, 91);
    glass.addColorStop(0, '#25323bbb');
    glass.addColorStop(0.63, '#0e161cbd');
    glass.addColorStop(1, '#080c0ed7');
    dot(0, 0, 87, glass);
    c.strokeStyle = '#e7e5d773';
    c.lineWidth = 0.76;
    c.stroke();
    c.clip();
    for (let i = 0; i < 60; i++) {
      const a = (i * Math.PI) / 30;
      c.beginPath();
      c.arc(0, 0, 82, a - 0.005, a + 0.005);
      c.lineWidth = i % 5 ? 2.1 : 5;
      c.strokeStyle = i % 5 ? '#b8c2c954' : '#e5e9e9a1';
      c.stroke();
    }
    c.translate(0, 43);
    const zoom = 0.58 - clamp(q.v / 70) * 0.24;
    function render(path: Path, col: string, width: number, selected = false) {
      c.beginPath();
      let pen = false;
      for (let j = 0; j < path.p.length; j += 2) {
        const p = path.p[j];
        if (
          Math.abs(p.x - q.x) > 450 ||
          Math.abs(p.z - q.z) > 450 ||
          (selected && (p.s < s - 10 || p.s > s + 460))
        ) {
          pen = false;
          continue;
        }
        const { d, s: f } = relative(q, p);
        if (pen) c.lineTo(d * zoom, -f * zoom);
        else c.moveTo(d * zoom, -f * zoom);
        pen = true;
      }
      c.lineJoin = 'round';
      c.lineWidth = width;
      c.strokeStyle = col;
      c.stroke();
    }
    for (const rd of Object.values(city.roads)) render(rd, '#89959b', 4);
    render(city.roads[q.road.id], '#dde0de', 5);
    if (line) {
      c.shadowColor = '#ff82385e';
      c.shadowBlur = 9;
      render(line, amber, 5.5, true);
      c.shadowBlur = 0;
      render(line, '#fff0c8', 1.2, true);
    }
    for (const i of r.items)
      if (i.owner < 0) {
        const v = relative(q, i);
        dot(v.d * zoom, -v.s * zoom, 5, '#092541');
        dot(v.d * zoom, -v.s * zoom, 3.6, '#53baff');
      }
    const nearby = r.grid
      .slice(1)
      .filter((v) => !v.finish)
      .map((v) => {
        const p = relative(q, v);
        return { x: p.d * zoom, y: -p.s * zoom, model: v.model };
      })
      .filter((p) => Math.hypot(p.x, p.y + 43) < 88)
      .sort((a, b) => a.x * a.x + a.y * a.y - b.x * b.x - b.y * b.y);
    const pins = markerPositions(nearby);
    pins.forEach(({ x, y }, i) => {
      c.beginPath();
      c.moveTo(nearby[i].x, nearby[i].y);
      c.lineTo(x, y);
      c.strokeStyle = '#fff8';
      c.lineWidth = 1.2;
      c.stroke();
    });
    pins.forEach(({ x, y }, i) => {
      dot(x, y, 5.4, '#160e22');
      dot(x, y, 4.1, [gold, '#ff7662', '#e7a4ff'][nearby[i].model]);
    });
    c.lineWidth = 2;
    c.strokeStyle = '#071324';
    c.beginPath();
    c.moveTo(0, -12);
    c.lineTo(8, 7);
    c.lineTo(0, 4);
    c.lineTo(-8, 7);
    c.closePath();
    c.stroke();
    c.fillStyle = white;
    c.fill();
    c.restore();
    let cue = '',
      remaining = '';
    if (line) {
      const turn = maneuver(line, s);
      const destination = free ? (en ? 'Target' : 'До цели') : en ? 'Finish' : 'До финиша';
      const left = Math.max(0, line.length - s);
      remaining =
        destination +
        ' ' +
        (left >= 1000
          ? (left / 1000).toLocaleString(en ? 'en' : 'ru', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            }) + (en ? ' km' : ' км')
          : Math.ceil(left) + (en ? ' m' : ' м'));
      if (turn) {
        const arrow =
          turn.side === 0
            ? '↑'
            : turn.side < 0
              ? turn.sharp && !turn.fork
                ? '↰'
                : '↖'
              : turn.sharp && !turn.fork
                ? '↱'
                : '↗';
        cue =
          (turn.fork ? (en ? 'Fork ' : 'Съезд ') : '') +
          arrow +
          ' ' +
          (turn.distance > 6 ? turn.distance + (en ? ' m' : ' м') : en ? 'Now' : 'Сейчас');
      }
      if (free && Math.cos(at(line, 0).a - q.a) < -0.2) cue = en ? 'Turn around' : 'Развернись';
    }
    if (q.wrong && !free)
      cue = touch
        ? en
          ? 'Missed gate · ↺'
          : 'Пропуск ворот · ↺'
        : en
          ? 'Missed gate · R'
          : 'Пропуск ворот · R';
    if (free && r.arrived) cue = en ? 'Arrived' : 'На месте';
    const alert =
      q.wrong || r.mode === 'lesson' || r.arrived
        ? undefined
        : line
          ? corner(line, s, r)
          : corner(city.roads[q.road.id], q.road.u, r, Math.cos(q.a - q.road.a) < 0 ? -1 : 1);
    if (cue || remaining || alert) {
      const compact = small && !short && h < 715;
      const x = Math.max(alert ? (short ? 85 : small ? 93 : 119) : small ? 75 : 92, mapX),
        y = compact ? 99 : center - rad - (short ? 12 : 17);
      const entry = alert ? (en ? 'Brake to ' : 'Тормози до ') + alert + (en ? ' km/h' : ' км/ч') : cue;
      const fail = q.wrong || !!alert;
      c.save();
      c.translate(x, y);
      const bg = c.createLinearGradient(-94, 0, 94, 0);
      bg.addColorStop(0, '#080e1100');
      bg.addColorStop(0.5, '#080e11d1');
      bg.addColorStop(1, '#080e1100');
      c.fillStyle = bg;
      c.fillRect(-94, -(short ? 34 : 43), 188, short ? 43 : 53);
      text(
        alert && cue ? cue : remaining,
        0,
        -(short ? 15 : 21),
        small || short ? 12 : 15,
        '#f1f3f5',
        'center',
        '500',
      );
      text(entry, 0, 2, short ? 14 : small ? 16 : 20, fail ? '#ffb890' : amber);
      c.restore();
    }
    if (isRace) {
      const rank = place(r, q),
        list = order(r),
        ahead = list[rank === 1 ? 1 : rank - 2];
      const tiny = small || short;
      const y = tiny ? 8 : 20;
      const x = margin;
      text(String(rank), x, y + (tiny ? 32 : 47), tiny ? 39 : 58, white, 'left', 'italic 900');
      text('/7', x + (tiny ? 22 : 34), y + (tiny ? 31 : 46), tiny ? 18 : 24, '#eeeeec', 'left', 'italic 800');
      c.fillStyle = gold;
      c.fillRect(x + (tiny ? 48 : 71), y + 5, 2, tiny ? 29 : 42);
      const lap = Math.min(r.route.laps, 1 + Math.floor(q.s / r.route.lap.length));
      text(
        (en ? 'Lap ' : 'Круг ') + lap + '/' + r.route.laps,
        x + (tiny ? 57 : 84),
        y + (tiny ? 16 : 22),
        tiny ? 13 : 17,
        white,
        'left',
      );
      text(
        (rank === 1 ? '+' : '−') + Math.round(Math.abs(ahead.s - q.s)) + (en ? ' m' : ' м'),
        x + (tiny ? 57 : 84),
        y + (tiny ? 33 : 44),
        tiny ? 14 : 17,
        gold,
        'left',
      );
      const cx = w < 465 ? Math.min(w - 146, x + 164) : w / 2;
      text(clock(r.time), cx, y + (tiny ? 25 : 34), tiny ? 17 : 24, white, 'center', 'italic 800');
    }
    if (r.count) {
      const y = h * (short ? 0.36 : 0.32);
      text(String(Math.ceil(r.count)), w / 2, y + 22, short ? 56 : 84, white, 'center', 'italic 900');
      for (let j = 0; j < 3; j++)
        dot(w / 2 + 21 * (j - 1), y + 41, 5, j < Math.ceil(r.count) ? '#ff6242' : '#21252a98');
    }
  };
}
