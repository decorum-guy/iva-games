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
      for (const road of Object.values(city.roads)) stroke(road, '#657389', 7);
      const line = full ? r.nav : r.route.lap;
      if (line) stroke(line, '#61ffdc', 11);
      for (const i of r.items) if (i.owner < 0) dot(i, '#56baff', 9);
      if (full && r.goal) dot(r.goal, '#ff874f', 13);
      dot(r.grid[0], '#fff', 14);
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
export function instruments(el: HTMLCanvasElement) {
  const c = el.getContext('2d')!;
  const mint = '#69ffdf',
    gold = '#ffb452',
    white = '#fff';
  function text(
    s: string,
    x: number,
    y: number,
    size: number,
    color = white,
    align: CanvasTextAlign = 'center',
  ) {
    c.font = 'italic 700 ' + size + 'px "Roboto Condensed",sans-serif';
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(s, x, y);
  }
  const dial = (p: number, r: number) => [Math.cos(p) * r, Math.sin(p) * r] as const;
  const dot = (x: number, y: number, r: number, col: string) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = col;
    c.fill();
  };
  return (r: Race, en: boolean, touch: boolean) => {
    const w = el.clientWidth,
      h = el.clientHeight,
      dpr = Math.min(2, devicePixelRatio);
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    const q = r.grid[0],
      spec = specs[q.model],
      isRace = r.mode === 'race',
      free = r.mode === 'free';
    const line = free ? r.nav : r.route.line,
      s = free ? 0 : q.s;
    const short = h < 500,
      small = w < 650;
    const scale = Math.min(1.2, w / 820, h / 575) + (small && !short ? 0.21 : 0);
    const margin = short ? 5 : 12,
      rad = 88 * scale;
    const bottom = h - (touch ? (short ? 79 : 94) : 42);
    const center = bottom - rad;
    c.save();
    c.translate(w - rad - margin, center);
    c.scale(scale, scale);
    dot(0, 0, 88, '#071324e0');
    c.lineWidth = 8;
    const rpm = q.rpm / spec.limit;
    for (let i = 0; i < 52; i++) {
      const a = 2.48 + i * 0.087;
      c.beginPath();
      c.arc(0, 0, 79, a, a + 0.071);
      c.strokeStyle = i >= 49 ? '#ff4531' : i / 52 <= rpm ? (q.boost ? mint : gold) : '#44505f';
      c.stroke();
      if (i % 6 === 0) {
        c.beginPath();
        c.moveTo(...dial(a, 68));
        c.lineTo(...dial(a, 73));
        c.strokeStyle = white;
        c.lineWidth = 1.6;
        c.stroke();
        c.lineWidth = 8;
      }
    }
    text(Math.round(q.v * 3.6).toString(), -7, 18, 59);
    text('' + q.gear, 51, 12, 26, rpm > 0.92 ? '#ff6345' : gold);
    text(en ? 'km/h' : 'км/ч', 0, 38, 16, '#bdcbd7');
    text(Math.round(q.rpm / 100) * 100 + ' RPM', 0, -34, 15, rpm > 0.91 ? '#ff6441' : white);
    for (let i = 0; i < 3; i++) {
      c.fillStyle = i < q.charge ? mint : '#526572';
      c.fillRect(-47 + 33 * i, 50, 29, 9);
    }
    if (q.boost) {
      c.fillStyle = mint;
      c.fillRect(-45, 65, (90 * q.boost) / 2.45, 4);
    }
    c.restore();
    c.save();
    const mapX = rad + margin;
    c.translate(mapX, center);
    c.scale(scale, scale);
    dot(0, 0, 88, '#071324df');
    c.clip();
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
    for (const rd of Object.values(city.roads)) render(rd, '#718198', 6);
    render(city.roads[q.road.id], '#b1bbca', 6);
    if (line) render(line, mint, 4, true);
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
    if (cue || remaining) {
      const labelWidth = small ? 137 : 172;
      const mid = Math.max(margin + labelWidth / 2, mapX);
      const compact = small && !short && h < 680;
      const top = compact ? (isRace || free ? margin + 57 : margin) : center - rad - (short ? 40 : 46);
      c.fillStyle = q.wrong ? '#942d1e' : '#071324ed';
      c.fillRect(mid - labelWidth / 2, top, labelWidth, short ? 41 : 47);
      text(remaining, mid, top + (short ? 14 : 16), small ? 13 : 15, white);
      text(cue, mid, top + (short ? 34 : 39), small ? 15 : 18, q.wrong ? white : mint);
    }
    if (isRace) {
      const rank = place(r, q),
        list = order(r),
        ahead = list[rank === 1 ? 1 : rank - 2];
      c.fillStyle = '#071324df';
      c.fillRect(margin, margin, small ? 147 : 198, 53);
      text(rank + '/7', margin + 29, margin + 36, 30, gold);
      text(
        (en ? 'Lap ' : 'Круг ') +
          Math.min(r.route.laps, 1 + Math.floor(q.s / r.route.lap.length)) +
          '/' +
          r.route.laps,
        margin + 63,
        margin + 22,
        17,
        white,
        'left',
      );
      text(
        (rank === 1 ? '+' : '−') + Math.round(Math.abs(ahead.s - q.s)) + (en ? ' m' : ' м'),
        margin + 63,
        margin + 42,
        16,
        mint,
        'left',
      );
      c.fillStyle = '#071324df';
      const x = small ? margin + 203 : w / 2;
      c.fillRect(x - 50, margin, 100, 35);
      text(clock(r.time), x, margin + 25, 20);
    }
    if (r.count) {
      dot(w / 2, h * 0.35, 42, '#071324e6');
      text(String(Math.ceil(r.count)), w / 2, h * 0.35 + 22, 62, gold);
    }
  };
}
