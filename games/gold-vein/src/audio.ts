import { resumeGameAudio } from '@iva-games/session-kit/audio';
import { type Mine, air, lake, HZ, near, X } from './mine';
// All voices, including delays, feed the same gain. QA disconnects the destination.
export function sound() {
  let ctx: AudioContext | undefined,
    bus: GainNode,
    drive: GainNode,
    grit: GainNode,
    motor: OscillatorNode,
    filter: BiquadFilterNode,
    noise: AudioBuffer;
  let enabled = true,
    last = -1,
    flash = -1,
    past = -1,
    rock = -1;
  function start() {
    if (!enabled || !window.AudioContext) return;
    try {
      if (ctx) {
        void resumeGameAudio(ctx).catch(() => {});
        return;
      }
      ctx = new AudioContext();
      void resumeGameAudio(ctx).catch(() => {});
      const c = ctx;
      bus = c.createGain();
      bus.gain.value = 0.45;
      bus.connect(c.destination);
      const echo = c.createDelay(0.4),
        wet = c.createGain();
      echo.delayTime.value = 0.117;
      wet.gain.value = 0.24;
      echo.connect(wet);
      wet.connect(bus);
      const mix = c.createGain();
      mix.connect(bus);
      mix.connect(echo);
      noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      drive = c.createGain();
      drive.gain.value = 0;
      drive.connect(mix);
      grit = c.createGain();
      grit.gain.value = 0;
      grit.connect(mix);
      motor = c.createOscillator();
      motor.type = 'triangle';
      motor.frequency.value = 44;
      motor.connect(drive);
      motor.start();
      const src = c.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 685;
      src.connect(filter);
      filter.connect(grit);
      src.start();
    } catch {
      enabled = false;
    }
  }
  function hit(freq: number, duration: number, level: number, offset = 0, pan = 0) {
    if (!ctx || !enabled) return;
    const c = ctx,
      t = c.currentTime + offset,
      g = c.createGain(),
      p = c.createStereoPanner();
    p.pan.value = pan;
    g.connect(p);
    p.connect(bus);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    if (freq) {
      const v = c.createOscillator();
      v.type = freq < 160 ? 'triangle' : 'sine';
      v.frequency.setValueAtTime(freq, t);
      v.frequency.exponentialRampToValueAtTime(freq * (freq < 160 ? 0.26 : 0.994), t + duration);
      v.connect(g);
      v.start(t);
      v.stop(t + duration);
    } else {
      const v = c.createBufferSource();
      v.buffer = noise;
      v.connect(g);
      v.start(t);
      v.stop(t + duration);
    }
  }
  function update(m: Mine, i: number, paused: boolean) {
    if (!ctx || !enabled) return;
    const p = m.rigs[i],
      running = p.next >= 0 && !paused,
      drill = running && m.tiles[p.next] !== air && m.tiles[p.next] !== lake;
    const now = ctx.currentTime;
    motor.frequency.setTargetAtTime(drill ? 61 + Math.sin(m.tick * 0.87) * 5 : 87, now, 0.057);
    drive.gain.setTargetAtTime(running ? 0.15 : 0, now, 0.029);
    grit.gain.setTargetAtTime(drill ? 0.32 : running ? 0.046 : 0, now, 0.049);
    filter.frequency.setTargetAtTime(drill ? 1270 + Math.cos(m.tick * 0.56) * 450 : 610, now, 0.028);
    if (paused) return;
    if (drill && rock !== Math.floor(m.tick / 3)) {
      rock = Math.floor(m.tick / 3);
      hit(118, 0.11, 0.21);
      hit(0, 0.054, 0.084);
    }
    if (p.pos !== past) {
      if (past >= 0) {
        hit(102, 0.124, 0.23);
        hit(0, 0.11, 0.06);
      }
      past = p.pos;
    }
    if (p.when !== last && p.when >= m.tick - 3) {
      last = p.when;
      if (['sold', 'upgrade', 'found', 'full', 'stole', 'received', 'sent'].includes(p.notice)) {
        for (const [k, f] of (p.notice === 'sold' ? [523, 659, 784, 1046] : [792, 1172]).entries())
          hit(f, 0.38, 0.139, 0.071 * k);
      } else if (p.notice === 'scanned') {
        for (let k = 0; k < 3; k++) hit(1410, 0.54, 0.11 / (1 + k), k * 0.31);
      } else hit(87, 0.35, 0.21);
    }
    if (m.flash !== flash && m.tick - m.flash < HZ && m.pulse >= 0) {
      flash = m.flash;
      const pan = Math.max(-1, Math.min(1, (X(m.pulse) - X(p.pos)) / 4)),
        gain = 1 / (1 + near(m.pulse, p.pos) * 0.24);
      hit(0, 0.65, 0.34 * gain, 0, pan);
      hit(143, 0.92, 0.72 * gain, 0, pan);
    }
  }
  return {
    start,
    update,
    toggle(on: boolean) {
      enabled = on;
      if (on) start();
      if (ctx) bus.gain.setTargetAtTime(on ? 0.45 : 0, ctx.currentTime, 0.012);
    },
    close() {
      void ctx?.close();
    },
  };
}
