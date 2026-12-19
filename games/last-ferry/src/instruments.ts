import { angle, at, city, clamp, dist, relative, type Path, type Sample, type XY } from './roads';
import { order, place, specs, type Race } from './race';
export const clock = (sec: number) =>
  Math.floor(Math.round(sec * 1000) / 60000) +
  ':' +
  ((Math.round(sec * 1000) % 60000) / 1000).toFixed(3).padStart(6, '0');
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
    for (const p of [...r.items.filter((i) => i.owner < 0), ...r.grid.slice(1).filter((v) => !v.finish)]) {
      const v = relative(q, p);
      dot(v.d * zoom, -v.s * zoom, 4, 'owner' in p ? '#53baff' : gold);
    }
    c.beginPath();
    c.moveTo(0, -12);
    c.lineTo(8, 7);
    c.lineTo(0, 4);
    c.lineTo(-8, 7);
    c.closePath();
    c.fillStyle = white;
    c.fill();
    c.restore();
    let cue = '';
    if (line) {
      for (let d = 0; d < 280 && s + d + 18 < line.length; d += 8) {
        const a = angle(at(line, s + d + 39).a - at(line, s + d).a);
        if (Math.abs(a) > 0.165) {
          cue = (a > 0 ? '↱' : '↰') + ' ' + Math.max(0, d) + ' ' + (en ? 'm' : 'м');
          break;
        }
      }
      if (free && Math.cos(at(line, 0).a - q.a) < -0.2) cue = en ? 'Turn around' : 'Развернись';
      if (!cue) cue = '↑ ' + Math.round(line.length - s) + ' ' + (en ? 'm' : 'м');
    }
    if (q.wrong && !free) cue = en ? 'Missed gate · R' : 'Пропуск ворот · R';
    if (free && r.arrived) cue = en ? 'Arrived' : 'На месте';
    if (cue) {
      c.fillStyle = q.wrong ? '#ad321e' : '#071324e6';
      c.fillRect(Math.max(margin, mapX - 65), center - rad - 25, 130, 28);
      text(cue, Math.max(margin + 65, mapX), center - rad - 4, 17, mint);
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
