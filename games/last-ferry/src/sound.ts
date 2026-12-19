import { clamp, dist, relative, tunnel } from './roads';
import type { Race } from './race';
import { specs } from './race';

// Cylinders numbered front to back, odd on the left. Values in crank degrees
// relative to firing TDC. Pipe lengths in metres, resonances in Hz.
export const motors = [
  {
    bank: 60,
    order: [1, 2, 5, 6, 3, 4],
    open: 137,
    intake: 350,
    close: 578,
    exit: 372,
    lengths: [0.51, 0.62, 0.57, 0.49, 0.64, 0.54],
    low: 174,
    high: 512,
    damping: 0.39,
  },
  {
    bank: 90,
    order: [1, 8, 4, 3, 6, 5, 7, 2],
    open: 131,
    intake: 345,
    close: 590,
    exit: 375,
    lengths: [0.88, 0.81, 0.72, 0.69, 0.61, 0.76, 0.66, 0.9],
    low: 103,
    high: 328,
    damping: 0.34,
  },
  {
    bank: 60,
    order: [1, 2, 9, 10, 5, 6, 11, 12, 3, 4, 7, 8],
    open: 141,
    intake: 341,
    close: 601,
    exit: 379,
    lengths: [0.46, 0.48, 0.43, 0.45, 0.41, 0.44, 0.42, 0.47, 0.49, 0.46, 0.45, 0.43],
    low: 256,
    high: 741,
    damping: 0.28,
  },
];
export function stroke(model: number, cylinder: number, phase: number) {
  const m = motors[model];
  const a = (phase + 720 - (720 * m.order.indexOf(cylinder)) / m.order.length) % 720;
  return {
    angle: a,
    stroke: ['power', 'exhaust', 'intake', 'compression'][Math.floor(a / 180)],
    inlet: a >= m.intake && a < m.close,
    outlet: a >= m.open && a < m.exit,
  };
}
export function signal(r: Race) {
  const q = r.grid[0];
  const voices = r.grid.map((c) => {
    const d = dist(c, q),
      pos = relative(q, c);
    const dx = c.x - q.x,
      dz = c.z - q.z;
    const radial =
      (dx * (c.v * Math.sin(c.a) - q.v * Math.sin(q.a)) + dz * (c.v * Math.cos(c.a) - q.v * Math.cos(q.a))) /
      Math.max(d, 1);
    return {
      model: c.model,
      rpm: c.rpm,
      load: c.load,
      cut: c.rpm > specs[c.model].limit * 0.996,
      gain: c.id ? (c.finish ? 0 : 0.34 / (1 + (d / 12) ** 2)) : 1,
      pan: clamp(pos.d / Math.max(4, d * 0.7), -1, 1),
      doppler: clamp(343 / (343 + radial), 0.76, 1.29),
    };
  });
  return {
    voices,
    speed: q.v / 75,
    skid: q.slip,
    boost: +!!q.boost,
    hit: q.hits,
    rub: +!!q.rub,
    left: (q.wet[0] + q.wet[2]) / 2,
    right: (q.wet[1] + q.wet[3]) / 2,
    tunnel: tunnel(q.road),
  };
}
export type Signal = ReturnType<typeof signal>;
type Voice = Signal['voices'][number];
class Bank {
  queue = new Float32Array(2048);
  pipe = 0;
  tail = 0;
  low = 0;
  high = 0;
  res = 0;
  ring = 0;
  sample(j: number, k: number, c: number, d: number, damping: number, load: number, intake: number) {
    this.pipe += this.queue[j];
    this.queue[j] = 0;
    this.pipe *= 1 - k * (630 + load * 720);
    this.tail += k * 4300 * (this.pipe - this.tail);
    this.low += c * this.res;
    this.res += c * (this.tail - this.low - damping * this.res);
    this.high += d * this.ring;
    this.ring += d * (this.tail + intake - this.high - 0.35 * this.ring);
    return 0.58 * this.res + (0.16 + load * 0.35) * this.ring;
  }
}
export class Motor {
  phase = 0;
  fires = 0;
  exhausts = 0;
  index = 0;
  seed = 2749;
  drive = 0;
  inlet = 0;
  mech = 0;
  left = new Bank();
  right = new Bank();
  previous?: Voice;
  render(l: Float32Array, r: Float32Array, sr: number, b: Voice, raw = false) {
    const a = this.previous ?? b,
      m = motors[b.model],
      step = 720 / m.order.length,
      k = 1 / sr;
    const low = 2 * Math.sin(Math.PI * m.low * k),
      high = 2 * Math.sin(Math.PI * m.high * k);
    for (let i = 0; i < l.length; i++) {
      const u = (i + 0.5) / l.length,
        rpm = a.rpm + (b.rpm - a.rpm) * u;
      const load = (this.drive += (b.load - this.drive) * Math.min(1, k * 96));
      const p = this.phase,
        end = p + 6 * rpm * k * (a.doppler + (b.doppler - a.doppler) * u),
        boundary = Math.round(end / step) * step,
        next = Math.abs(end - boundary) < 1e-8 ? boundary : end;
      const j = this.index++ & 2047;
      this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
      const noise = this.seed / 2147483648 - 1;
      if (Math.floor(next / step) > Math.floor(p / step)) {
        this.fires++;
        this.mech += 0.19 + load * 0.17;
      }
      // Exhaust valves open well after ignition. The corresponding cylinder
      // can be two firing intervals behind the current one.
      const slot = Math.floor((next - m.open) / step);
      if (slot > Math.floor((p - m.open) / step)) {
        const cyl = m.order[(slot + m.order.length) % m.order.length];
        this.exhausts++;
        const bank = cyl % 2 ? this.left : this.right;
        const cut = b.cut && this.exhausts % 5 < 3;
        const energy = (cut ? 0.04 : 0.165 + load * 0.82) * (1 + noise * 0.052 + cyl * 0.008);
        bank.queue[(j + Math.round((m.lengths[cyl - 1] / 510) * sr)) & 2047] += energy;
      }
      this.phase = next % 720;
      let lift = 0;
      for (let n = 0; n < m.order.length; n++) {
        const x = (p + 720 - n * step) % 720;
        if (x >= m.intake && x < m.close)
          lift += Math.sin((Math.PI * (x - m.intake)) / (m.close - m.intake)) * (1 + 0.035 * m.order[n]);
      }
      this.inlet += k * 3700 * (lift * (0.08 + load * 0.46) * (0.21 + noise * 0.35) - this.inlet);
      this.mech *= 1 - k * 1240;
      const left = this.left.sample(j, k, low, high, m.damping, load, this.inlet);
      const right = this.right.sample(j, k, low * 0.982, high * 1.018, m.damping, load, this.inlet);
      const gain = (a.gain + (b.gain - a.gain) * u) * [0.87, 1, 0.63][b.model];
      const pan = a.pan + (b.pan - a.pan) * u;
      const mech = this.mech * (0.17 + 0.08 * noise);
      l[i] += raw ? this.left.tail : gain * (0.59 * left + 0.41 * right + mech) * (1 - 0.7 * pan);
      r[i] += raw ? this.right.tail : gain * (0.59 * right + 0.41 * left + mech) * (1 + 0.7 * pan);
    }
    this.previous = b;
  }
}
export class Mix {
  engines = Array.from({ length: 7 }, () => new Motor());
  seed = 416;
  index = 0;
  impact = 0;
  boost = 0;
  air = 0;
  hiss = 0;
  room = 0;
  wetL = 0;
  wetR = 0;
  hits = 0;
  echo = new Float32Array(16384);
  render(l: Float32Array, r: Float32Array, sr: number, b: Signal, raw = false) {
    l.fill(0);
    r.fill(0);
    for (let j = 0; j < b.voices.length; j++) {
      const v = b.voices[j],
        m = this.engines[j];
      if (v.gain > 0.002 || (m.previous?.gain ?? 0) > 0.002) m.render(l, r, sr, v, raw);
    }
    if (raw) return;
    if (b.hit > this.hits) this.impact = 0.82;
    this.hits = b.hit;
    const k = 1 / sr;
    for (let i = 0; i < l.length; i++) {
      const j = this.index++;
      this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
      const n = this.seed / 2147483648 - 1;
      this.air += (n - this.air) * k * 1180;
      this.hiss += (n - this.hiss) * k * 9600;
      this.boost += (b.boost - this.boost) * k * 26;
      this.impact *= 1 - k * 14;
      this.room += (b.tunnel - this.room) * k * 9;
      this.wetL += (b.left - this.wetL) * k * 52;
      this.wetR += (b.right - this.wetR) * k * 52;
      const f =
        this.air * (b.speed * 0.36 + this.boost * 0.75) +
        this.hiss * (0.053 * b.speed + 0.36 * b.skid + 0.27 * b.rub + this.boost * 0.21) +
        this.impact * (this.air + this.hiss);
      const early = this.echo[(j - Math.round(sr * 0.041)) & 16383],
        late = this.echo[(j - Math.round(sr * 0.076)) & 16383];
      this.echo[j & 16383] = f + (l[i] + r[i]) * 0.5 + late * (0.14 + 0.34 * this.room);
      const water = this.hiss * b.speed * 1.25;
      l[i] =
        0.94 *
        Math.tanh(f + l[i] + early * (0.08 + this.room * 0.57) + water * (this.wetL + 0.14 * this.wetR));
      r[i] =
        0.94 *
        Math.tanh(f + r[i] + late * (0.08 + this.room * 0.57) + water * (this.wetR + 0.14 * this.wetL));
    }
  }
}
