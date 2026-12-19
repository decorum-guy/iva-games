import {
  END,
  core,
  H,
  W,
  Y,
  X,
  cell,
  hues,
  paints,
  unlocks,
  near,
  air,
  lake,
  soil,
  basalt,
  unknown,
  HZ,
  type Mine,
  type Rig,
} from './mine';
import { type View, rigPoint } from './scene';
export const clock = (secs: number) =>
  [Math.floor(secs / 60), Math.floor(secs % 60)].map((n) => ('0' + n).slice(-2)).join(':');
export const atLift = (p: Rig) => p.pos === p.base && p.next === -1;
export const left = (m: Mine) => clock(Math.ceil((END - m.tick) / HZ));
function context(canvas: HTMLCanvasElement) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    d = Math.min(devicePixelRatio, 2);
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
  }
  const g = canvas.getContext('2d')!;
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, w, h);
  return { g, w, h };
}
export function chart(canvas: HTMLCanvasElement, m: Mine, me: number) {
  const { g, w, h } = context(canvas);
  const u = w / W,
    v = h / H;
  g.fillStyle = '#15191f';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < m.tiles.length; i++) {
    const t = m.loose[i]?.at(-1) ?? m.tiles[i];
    if (t === 11) continue;
    g.fillStyle = t === air ? '#08080b' : hues[t];
    g.fillRect(X(i) * u, Y(i) * v, u + 0.36, v + 0.36);
    if (t >= 12) {
      g.beginPath();
      g.arc((X(i) + 0.5) * u, (Y(i) + 0.5) * v, Math.max(3, 1.4 * u), 0, Math.PI * 2);
      g.fill();
    }
  }
  for (const i of m.fault) {
    g.fillStyle = '#ff544d';
    g.fillRect(X(i) * u, Y(i) * v, u + 1, v + 1);
  }
  for (const i of m.rigs[me].path) {
    g.fillStyle = '#fff7bd';
    g.fillRect(X(i) * u, Y(i) * v, u + 0.1, v + 0.1);
  }
  for (let i = 0; i < 3; i++) {
    const j = m.vaults[i];
    if (m.tick >= unlocks[i] * HZ) continue;
    const x = (X(j) + 0.5) * u,
      y = (Y(j) + 0.5) * v;
    g.strokeStyle = '#dfadff';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(x, y, Math.max(3, 2.4 * u), 0, Math.PI * 2);
    g.stroke();
    if (w > 245) {
      g.font = 'bold 12px monospace';
      g.fillStyle = '#0c0914';
      g.fillRect(x - 21, y - 8, 43, 16);
      g.fillStyle = '#e8ccff';
      g.fillText(clock(unlocks[i] - m.tick / HZ), x - 18, y + 4);
    }
  }
  for (const q of m.rigs) {
    g.fillStyle = paints[q.id % 6];
    g.fillRect(X(q.base) * u - u, 0, 3 * u, 1.6 * v);
    if (q.pos < 0) continue;
    g.beginPath();
    g.arc((X(q.pos) + 0.5) * u, (Y(q.pos) + 0.5) * v, Math.max(2.4, u * 0.83), 0, Math.PI * 2);
    g.lineWidth = q.id === me ? 2 : 1;
    g.strokeStyle = q.id === me ? 'white' : 'black';
    g.fill();
    g.stroke();
    if (core(q)) {
      g.strokeStyle = hues[12];
      g.lineWidth = 3;
      g.beginPath();
      g.arc((X(q.pos) + 0.5) * u, (Y(q.pos) + 0.5) * v, Math.max(5, u * 1.6), 0, Math.PI * 2);
      g.stroke();
    }
  }
}
export function overlay(
  canvas: HTMLCanvasElement,
  view: View,
  m: Mine,
  me: number,
  hover: number,
  focus: number,
  ru: boolean,
  time: number,
) {
  const { g, w, h } = context(canvas),
    p = m.rigs[me],
    s = view.scale();
  const xy = (j: number) => view.screen(X(j), Y(j));
  const label = (x: number, y: number, text: string, color: string) => {
    g.font = 'bold 12px "Manrope Variable", sans-serif';
    const bw = g.measureText(text).width + 14;
    x = Math.max(bw / 2 + 3, Math.min(w - bw / 2 - 3, x));
    g.fillStyle = '#0c0f13e0';
    g.beginPath();
    g.roundRect(x - bw / 2, y - 11, bw, 22, 6);
    g.fill();
    g.textAlign = 'center';
    g.fillStyle = color;
    g.fillText(text, x, y + 4);
  };
  function outline(i: number, color: string, pulse = false) {
    const [x, y] = xy(i),
      r = (pulse ? 0.37 + Math.sin(time * 5) * 0.045 : 0.44) * s;
    if (x < -s || x > w + s || y < -s || y > h + s) return;
    g.strokeStyle = color;
    g.lineWidth = pulse ? 3 : 1.55;
    g.beginPath();
    g.roundRect(x - r, y - r, r * 2, r * 2, Math.min(11, r * 0.4));
    g.stroke();
  }
  const pos = rigPoint(p, m),
    [x, y] = view.screen(pos.x, pos.y);
  if (p.path.length) {
    g.strokeStyle = '#ffdd83cc';
    g.lineWidth = 2;
    g.setLineDash([4, 7]);
    g.lineDashOffset = -time * 15;
    g.beginPath();
    g.moveTo(x, y);
    for (const j of p.path.slice(0, 25)) {
      const [a, b] = xy(j);
      g.lineTo(a, b);
    }
    g.stroke();
    g.setLineDash([]);
    outline(p.goal, '#ffe5a0');
  }
  for (const i of m.fault) outline(i, '#ff553f', true);
  if (hover >= 0) outline(hover, '#ffffffaa');
  if (focus >= 0) outline(focus, '#ffce57', true);
  const scan = (m.tick - (p.cool.scan - 24 * HZ)) / HZ;
  if (scan >= 0 && scan < 1.6) {
    g.beginPath();
    g.arc(x, y, s * scan * 6, 0, 2 * Math.PI);
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(68,234,255,' + (1 - scan / 1.6) + ')';
    g.stroke();
  }
  for (const q of m.rigs) {
    if (q.pos < 0 || q.id === me) continue;
    const point = rigPoint(q, m),
      [a, b] = view.screen(point.x, point.y);
    if (a >= 0 && a < w && b >= 0 && b < h)
      label(
        a,
        b - 0.66 * s,
        (core(q) ? '★ ' : p.team === q.team ? '◆ ' : '') + q.name.slice(0, 15),
        paints[q.id % 6],
      );
  }
  if (p.next >= 0 && ![air, lake].includes(m.tiles[p.next])) {
    const [a, b] = xy(p.next);
    g.beginPath();
    g.arc(a, b, 0.33 * s, -Math.PI / 2, p.progress * 2 * Math.PI - Math.PI / 2);
    g.lineWidth = 3;
    g.strokeStyle = '#ffc143';
    g.stroke();
  }
  g.fillStyle = paints[me % 6];
  g.beginPath();
  g.moveTo(x - 6, y - s * 0.57 - 6);
  g.lineTo(x + 6, y - s * 0.57 - 6);
  g.lineTo(x, y - s * 0.57 + 1);
  g.fill();
  if (p.guard > m.tick) outline(p.pos, '#64d6ff');
  if (p.ore.length && p.next === -1 && near(p.base, p.pos) < 5 && p.base !== p.pos) {
    const [a, b] = xy(p.base);
    if (b > 70 && a > 0 && a < w) label(a, b - s * 0.67, ru ? 'Сдать' : 'Unload', '#ffdc7f');
  }
}
export function selectOnMap(canvas: HTMLCanvasElement, x: number, y: number, m: Mine) {
  const box = canvas.getBoundingClientRect();
  const cx = ((x - box.left) / box.width) * W,
    cy = ((y - box.top) / box.height) * H;
  // Match the disc that marks an exposed core, including its extra area
  // outside the cell on a phone. An adjacent ordinary ore stays selectable.
  const target = cell(Math.floor(cx), Math.floor(cy));
  if (target >= 0 && [air, soil, basalt, unknown].includes(m.tiles[target]) && !m.loose[target]) {
    for (const j of [...m.vaults, ...Object.keys(m.loose).map(Number)]) {
      if ((m.loose[j]?.at(-1) ?? m.tiles[j]) >= 12 && Math.hypot(X(j) + 0.5 - cx, Y(j) + 0.5 - cy) < 1.4)
        return j;
    }
  }
  return target;
}
