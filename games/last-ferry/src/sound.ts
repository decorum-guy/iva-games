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
    damping: 0.51,
    collector: 1.16,
    blowdown: 0.00103,
    bore: 1610,
    throat: 940,
    balance: 0.18,
    trim: 0.94,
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
    damping: 0.45,
    collector: 1.64,
    blowdown: 0.00163,
    bore: 1130,
    throat: 640,
    balance: 0.054,
    trim: 1.03,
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
    damping: 0.43,
    collector: 0.87,
    blowdown: 0.00072,
    bore: 2340,
    throat: 1330,
    balance: 0.32,
    trim: 0.82,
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
      // Rev matching briefly opens the throttle with the clutch out.
      load: Math.max(c.load, 0.59 * Math.sin((c.blip * Math.PI) / 0.13)),
      overrun: clamp(c.engineDrag / 2.9),
      cut: c.rpm > specs[c.model].limit * 0.996,
      shift: c.shift,
      gear: c.gear,
      nitrous: !!c.boost && !c.brake,
      distance: d,
      gain: c.id ? (c.finish ? 0 : 0.34 / (1 + (d / 12) ** 2)) : 1,
      pan: clamp(pos.d / Math.max(4, d * 0.7), -1, 1),
      doppler: clamp(343 / (343 + radial), 0.76, 1.29),
    };
  });
  return {
    voices,
    speed: q.v / 75,
    skid: q.slip,
    lock: q.lock,
    lateral: clamp(Math.abs(q.side) / 4.5),
    boost: +(!!q.boost && !q.brake),
    brake: +q.brake,
    force: q.hit,
    corner: clamp((q.yaw * q.v) / 18, -1, 1),
    hit: q.hits,
    rub: +!!q.rub,
    left: (q.wet[0] + q.wet[2]) / 2,
    right: (q.wet[1] + q.wet[3]) / 2,
    tunnel: tunnel(q.road),
  };
}
export type Signal = ReturnType<typeof signal>;
type Voice = Signal['voices'][number];
type Engine = (typeof motors)[number];

// Lift and piston draw for each bank over two revolutions. A table keeps the
// worklet cost per sample independent of the number of open intake valves.
const inlet = motors.map((m) =>
  [1, 0].map((side) =>
    Float32Array.from({ length: 1441 }, (_, i) => {
      let area = 0;
      for (let j = 0; j < m.order.length; j++) {
        const c = m.order[j];
        if (c % 2 !== side) continue;
        const x = (720 + i * 0.5 - (j * 720) / m.order.length) % 720;
        if (x < m.intake || x >= m.close) continue;
        const lift = Math.sin((Math.PI * (x - m.intake)) / (m.close - m.intake));
        const piston = Math.sin((Math.PI * (x - 360)) / 180);
        area += lift * (0.18 + 0.82 * Math.max(0, piston)) * (0.95 + 0.008 * c);
      }
      return area;
    }),
  ),
);

class Resonator {
  pos = 0;
  rate = 0;
  f = 0;
  tune(hz: number, sr: number) {
    this.f = 2 * Math.sin(Math.PI * Math.min(0.13, hz / sr));
  }
  band(x: number, damp: number) {
    this.pos += this.f * this.rate;
    this.rate += this.f * (x - this.pos - damp * this.rate);
    return this.rate;
  }
}

// A valve sends a pressure front to the collector. The negative wave from
// the expansion and a weaker return from the primary arrive independently.
class Bank {
  queue = new Float32Array(4096);
  pipe = 0;
  tail = 0;
  air = 0;
  low = new Resonator();
  high = new Resonator();
  rasp = new Resonator();
  throat = new Resonator();
  tune(m: Engine, sr: number, detune: number) {
    this.low.tune(m.low * detune, sr);
    this.high.tune(m.high / detune, sr);
    this.rasp.tune(m.bore * detune, sr);
    this.throat.tune(m.throat / detune, sr);
  }
  put(t: number, energy: number) {
    const n = Math.floor(t),
      f = t - n;
    this.queue[n & 4095] += (1 - f) * energy;
    this.queue[(n + 1) & 4095] += f * energy;
  }
  pulse(t: number, primary: number, secondary: number, energy: number) {
    this.put(t + primary, energy);
    this.put(t + primary * 3, -0.29 * energy);
    this.put(t + primary + 2 * secondary, -0.34 * energy);
    this.put(t + primary + 4 * secondary, 0.14 * energy);
  }
  sample(j: number, k: number, m: Engine, load: number, lift: number, n: number, rpm: number) {
    this.pipe += this.queue[j];
    this.queue[j] = 0;
    this.pipe -= this.pipe * Math.min(0.82, (k * (0.82 + 0.28 * load + rpm * 0.48)) / m.blowdown);
    this.tail += Math.min(0.94, k * (8900 + 5200 * load)) * (this.pipe - this.tail);
    const intake = lift * (0.027 + load * (0.15 + 0.15 * rpm));
    this.air += Math.min(0.92, k * 9500) * (intake * (1 + n * 0.68) - this.air);
    const jet = this.tail * (1 + n * (0.065 + 0.18 * load));
    const bass = this.low.band(this.tail, m.damping);
    const bark = this.high.band(jet + this.air * 0.46, 0.54);
    const edge = this.rasp.band(jet - this.tail * 0.36, 0.42);
    const breath = this.throat.band(this.air, 0.59);
    return 0.56 * bass + (0.21 + load * 0.32) * bark + (0.075 + rpm * 0.19) * edge + breath * 0.48;
  }
}

export class Motor {
  phase = 0;
  fires = 0;
  exhausts = 0;
  index = 0;
  charge = new Float32Array(12).fill(0.19);
  drive = 0;
  mech = 0;
  loadMemory = 0;
  residual = 0;
  shift = 0;
  farL = 0;
  farR = 0;
  block = new Resonator();
  left = new Bank();
  right = new Bank();
  previous?: Voice;
  constructor(public seed = 2749) {}
  render(l: Float32Array, r: Float32Array, sr: number, b: Voice, raw = false) {
    const a = this.previous ?? b,
      m = motors[b.model],
      step = 720 / m.order.length,
      k = 1 / sr;
    const [intakeL, intakeR] = inlet[b.model];
    this.left.tune(m, sr, 1);
    this.right.tune(m, sr, 0.978);
    this.block.tune(m.bore * 1.47, sr);
    const invLimit = 1 / specs[b.model].limit;
    const airLoss = Math.min(1, (k * 84000) / (1 + 0.098 * b.distance));
    if (b.gear !== a.gear) this.shift = b.gear > a.gear ? 1 : 0.53;
    if (a.load > 0.34 && b.load <= 0.34 && b.rpm > 3200) this.residual = this.loadMemory * b.rpm * invLimit;
    for (let i = 0; i < l.length; i++) {
      const u = (i + 0.5) / l.length,
        rpm = a.rpm + (b.rpm - a.rpm) * u;
      const speed = rpm * invLimit,
        load = (this.drive += (b.load - this.drive) * k * 147);
      this.loadMemory += (load - this.loadMemory) * k * 6;
      this.residual *= 1 - k * 7;
      this.shift *= 1 - k * 42;
      const p = this.phase,
        advance = 6 * rpm * k * (a.doppler + (b.doppler - a.doppler) * u);
      const end = p + advance,
        boundary = Math.round(end / step) * step;
      const next = Math.abs(end - boundary) < 1e-8 ? boundary : end;
      const j = this.index++ & 4095;
      this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
      const noise = this.seed / 2147483648 - 1;
      if (Math.floor(next / step) > Math.floor(p / step)) {
        this.fires++;
        const cylinder = m.order[Math.floor(next / step) % m.order.length];
        const cut = (b.cut && this.fires % 5 < 3) || b.shift > 0.115;
        // The valve releasing this charge can open several events later,
        // even on the opposite side of a gear change or the 720-degree wrap.
        this.charge[cylinder - 1] = cut ? 0.05 : 0.19 + load * (b.nitrous ? 1.07 : 0.82) + b.overrun * 0.104;
        this.mech += 0.14 + load * 0.14;
      }
      const slot = Math.floor((next - m.open) / step);
      if (slot > Math.floor((p - m.open) / step)) {
        const cyl = m.order[(slot + m.order.length) % m.order.length];
        this.exhausts++;
        const bank = cyl % 2 ? this.left : this.right;
        const fuel = this.charge[cyl - 1];
        const energy = fuel * (0.955 + noise * (0.135 - load * 0.07) + cyl * 0.009);
        const dt = (next - slot * step - m.open) / advance;
        const primary = (sr * m.lengths[cyl - 1]) / (475 + 81 * load);
        const travel = (sr * m.collector) / (413 + 67 * load);
        const when = j - dt + travel + sr * noise * (0.000045 + 0.00009 * (1 - speed));
        bank.pulse(when, primary, travel, energy);
        // Unburned charge igniting in the exhaust on a fast lift.
        if (this.residual > 0.1 && noise > 0.8) {
          bank.pulse(when + sr * (0.003 + noise * 0.005), primary, travel, 1.35 * this.residual);
          this.residual *= 0.48;
        }
      }
      this.phase = next % 720;
      const n = Math.floor(p * 2),
        f = p * 2 - n;
      const al = intakeL[n] + (intakeL[n + 1] - intakeL[n]) * f;
      const ar = intakeR[n] + (intakeR[n + 1] - intakeR[n]) * f;
      const left = this.left.sample(j, k, m, load, al, noise, speed);
      const right = this.right.sample(
        j,
        k,
        m,
        load,
        ar,
        (Math.imul(this.seed, 1597334677) | 0) / 2147483648,
        speed,
      );
      this.mech *= 1 - Math.min(0.88, k * 3940);
      const mech = this.block.band(this.mech + this.shift * 0.42 * noise, 0.57) * 0.14;
      const gain = (a.gain + (b.gain - a.gain) * u) * m.trim;
      const pan = a.pan + (b.pan - a.pan) * u;
      const mid = (0.5 * (left + right) + mech) * (1 + speed * load * (b.model === 2 ? 0.42 : 0.11));
      const side = (0.19 - m.balance * 0.33) * (left - right);
      this.farL += (mid + side - this.farL) * airLoss;
      this.farR += (mid - side - this.farR) * airLoss;
      l[i] += raw ? this.left.tail : gain * this.farL * (1 - 0.7 * pan);
      r[i] += raw ? this.right.tail : gain * this.farR * (1 + 0.7 * pan);
    }
    this.previous = b;
  }
}

// Separate contact noise, tread resonance and stick-slip oscillation per side.
// The two delay lines feed one another through a lossy wall reflection.
class RoadSide {
  tread = new Resonator();
  shoulder = new Resonator();
  belt = new Resonator();
  treadBlocks = new Resonator();
  jet = new Resonator();
  body = new Resonator();
  air = 0;
  spray = 0;
  mist = 0;
  wet = 0;
  rough = 0;
  flutter = 0;
  pressure = 0;
  target = 0;
  lock = 0;
  normal = 1;
  scrub = 0;
  drag = 0;
  echo = new Float32Array(32768);
  wall = 0;
  early = 0;
  late = 0;
  constructor(
    public seed: number,
    public side: number,
  ) {}
  tune(b: Signal, sr: number, boost: number) {
    this.tread.tune(157 + b.speed * 178 + this.side * 14, sr);
    // Lateral loading starts as a soft broad rub. A locked rear tyre
    // slides even with a straight steering wheel. No free-running tone.
    this.target = clamp(b.skid * (0.38 + 0.54 * b.skid) + 0.21 * b.lateral + 0.09 * b.lock);
    this.normal = clamp(b.speed * 8) * (1 - 0.25 * b.corner * this.side);
    const bend =
      1 + 0.21 * this.scrub - 0.13 * this.lock + 0.046 * this.side + 0.052 * this.flutter + 0.046 * b.speed;
    this.shoulder.tune(369 * bend, sr);
    this.belt.tune(742 * bend, sr);
    this.treadBlocks.tune((1420 + 320 * b.speed) * bend, sr);
    this.jet.tune(1220 + boost * 1360 + this.side * 186, sr);
    this.body.tune(76 + this.side * 7, sr);
    this.early = Math.round(sr * (0.023 + this.side * 0.0061));
    this.late = Math.round(sr * (0.082 + this.side * 0.0117));
  }
  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 2147483648 - 1;
  }
  sample(b: Signal, k: number, water: number, boost: number, impact: number) {
    const n = this.random(),
      mist = this.random(),
      breeze = this.random();
    this.air += (breeze - this.air) * k * 1570;
    this.mist += (mist - this.mist) * Math.min(0.94, k * 15400);
    this.spray += (this.mist - this.spray) * k * 2550;
    this.wet += (water - this.wet) * k * (water > this.wet ? 116 : 19);
    this.scrub += (this.target - this.scrub) * k * (this.target > this.scrub ? 35 : 18);
    this.lock += (b.lock - this.lock) * k * 26;
    // Low-frequency texture modulates contact pressure, using the
    // existing road seed without advancing the engine or spray streams.
    this.flutter += (breeze - this.flutter) * k * 184;
    this.pressure += (mist - this.pressure) * k * 890;
    this.rough += (n - this.rough) * Math.min(0.94, k * 10700);
    this.drag += (b.rub - this.drag) * k * 92;
    const wind = this.air * b.speed * b.speed * 0.38;
    const tyre = this.tread.band(n, 0.71) * b.speed * (0.19 + b.brake * 0.089);
    const waterNoise = (this.mist - this.spray) * (0.148 + 0.11 * Math.abs(this.air)) * b.speed * this.wet;
    const load = this.scrub * this.normal * (1 - 0.78 * this.wet);
    const grit = clamp(0.94 + 1.58 * this.pressure + 3.4 * this.flutter, 0.48, 1.52);
    const rubber = this.shoulder.band(this.rough, 0.82);
    const belt = this.belt.band(n, 0.43 - 0.22 * this.scrub);
    const blocks = this.treadBlocks.band(mist, 0.53);
    const friction =
      load *
      grit *
      ((0.144 + 0.071 * this.lock) * rubber +
        (0.035 + 0.056 * this.scrub) * belt +
        (0.033 + 0.039 * this.lock) * blocks +
        0.039 * (n - this.rough) * this.lock);
    const contact = this.body.band(n, 0.34) * (impact * 1.86 + this.drag * 0.32);
    const scrape = (this.drag * b.speed * 0.109 + impact * 0.19) * (n + this.mist);
    const jet = (this.jet.band(breeze, 0.65) * 0.062 + this.air * 0.31) * boost;
    return tyre + waterNoise + wind + friction + contact + scrape + jet;
  }
  reflection(j: number, k: number) {
    const late = this.echo[(j - this.late) & 32767];
    this.wall += (late - this.wall) * Math.min(0.92, k * 12500);
    return 0.57 * this.echo[(j - this.early) & 32767] + 0.73 * this.wall;
  }
}

export class Mix {
  engines = Array.from({ length: 7 }, (_, i) => new Motor(2749 + i * 701));
  index = 0;
  impact = 0;
  boost = 0;
  room = 0;
  hits = 0;
  left = new RoadSide(416, -1);
  right = new RoadSide(15889, 1);
  mesh = 0;
  revs = 0;
  render(l: Float32Array, r: Float32Array, sr: number, b: Signal, raw = false) {
    l.fill(0);
    r.fill(0);
    for (let j = 0; j < b.voices.length; j++) {
      const v = b.voices[j],
        m = this.engines[j];
      if (v.gain > 0.002 || (m.previous?.gain ?? 0) > 0.002) m.render(l, r, sr, v, raw);
    }
    if (raw) return;
    if (b.hit > this.hits) this.impact = 0.15 + 0.8 * b.force;
    this.hits = b.hit;
    const k = 1 / sr,
      car = b.voices[0];
    this.left.tune(b, sr, this.boost);
    this.right.tune(b, sr, this.boost);
    for (let i = 0; i < l.length; i++) {
      const j = this.index++ & 32767;
      this.boost += (b.boost - this.boost) * k * 47;
      this.impact *= 1 - k * 19;
      this.room += (b.tunnel - this.room) * k * 13;
      this.revs += (car.rpm - this.revs) * k * 96;
      // Gear mesh follows input shaft speed and the selected pinion.
      this.mesh = (this.mesh + (this.revs * (13 + car.gear) * k) / 60) % 1;
      const whine =
        Math.sin(this.mesh * 2 * Math.PI) * b.speed * (0.003 + 0.006 * car.load) * (car.shift ? 0 : 1);
      const a = l[i] + whine + this.left.sample(b, k, b.left, this.boost, this.impact);
      const c = r[i] + whine + this.right.sample(b, k, b.right, this.boost, this.impact);
      const e = this.left.reflection(j, k),
        f = this.right.reflection(j, k);
      const feedback = 0.08 + this.room * 0.438;
      this.left.echo[j] = 0.79 * a + 0.21 * c + feedback * this.right.wall;
      this.right.echo[j] = 0.79 * c + 0.21 * a + feedback * this.left.wall;
      const mix = 0.045 + this.room * 0.68;
      l[i] = 0.94 * Math.tanh(a + mix * e);
      r[i] = 0.94 * Math.tanh(c + mix * f);
    }
  }
}
