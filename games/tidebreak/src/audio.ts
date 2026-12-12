import type { Effect, Race } from './race';
import { stormAt, clamp } from './race';

// A continuously running motor, water and a sequencer share one compressor.
// The context is created by a user gesture and suspended whenever play stops.
export function soundtrack() {
  const ac = new AudioContext();
  const output = ac.createGain(),
    compressor = ac.createDynamicsCompressor();
  output.gain.value = 0.56;
  output.connect(compressor).connect(ac.destination);
  const level = (volume: number, dest: AudioNode = output) => {
    const gain = ac.createGain();
    gain.gain.value = volume;
    gain.connect(dest);
    return gain;
  };
  const filter = (type: BiquadFilterType, f: number, dest: AudioNode) => {
    const node = ac.createBiquadFilter();
    node.type = type;
    node.frequency.value = f;
    node.Q.value = 0.75;
    node.connect(dest);
    return node;
  };
  const noise = ac.createBuffer(2, ac.sampleRate * 3, ac.sampleRate);
  for (let c = 0; c < noise.numberOfChannels; c++) {
    const data = noise.getChannelData(c);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const current = level(0),
    wind = filter('lowpass', 550, current);
  const wash = ac.createBufferSource();
  wash.buffer = noise;
  wash.loop = true;
  wash.connect(wind);
  wash.start();
  const motor = level(0),
    rotor = filter('lowpass', 420, motor);
  const harmonics = [1, 1.017, 2, 4.039, 6.127].map((multiple, i) => {
    const osc = ac.createOscillator();
    osc.frequency.value = 43 * multiple;
    osc.type = i === 0 ? 'sawtooth' : i === 1 ? 'triangle' : 'sine';
    osc.connect(level([0.5, 0.57, 0.29, 0.135, 0.086][i], rotor));
    osc.start();
    return { osc, multiple };
  });
  const echo = ac.createDelay(0.8),
    feedback = level(0.236, echo);
  echo.delayTime.value = 0.355;
  echo.connect(feedback);
  echo.connect(output);
  function note(
    at: number,
    duration: number,
    hz: number,
    volume: number,
    type: OscillatorType = 'sine',
    end = hz,
    tap = false,
  ) {
    const env = level(0);
    const v = ac.createOscillator();
    v.type = type;
    v.frequency.setValueAtTime(hz, at);
    v.frequency.exponentialRampToValueAtTime(end, at + duration * 0.79);
    env.gain.setValueAtTime(0.00001, at);
    env.gain.exponentialRampToValueAtTime(volume, at + 0.013);
    env.gain.exponentialRampToValueAtTime(0.00001, at + duration);
    v.connect(env);
    if (tap) env.connect(feedback);
    v.start(at);
    v.stop(at + duration + 0.01);
  }
  function burst(at: number, duration: number, hz: number, volume: number) {
    const env = level(0),
      node = ac.createBufferSource();
    node.buffer = noise;
    node.connect(filter('bandpass', hz, env));
    env.gain.setValueAtTime(0.00001, at);
    env.gain.linearRampToValueAtTime(volume, at + 0.009);
    env.gain.exponentialRampToValueAtTime(0.00001, at + duration);
    node.start(at);
    node.stop(at + duration);
  }
  function cue(kind: Effect | 'count' | 'go') {
    const at = ac.currentTime;
    switch (kind) {
      case 'count':
      case 'go':
        note(at, kind === 'go' ? 0.91 : 0.38, kind === 'go' ? 987.77 : 493.88, 0.18, 'triangle');
        break;
      case 'boost':
        note(at, 0.88, 92, 0.214, 'triangle', 466.16);
        burst(at, 1.04, 2140, 0.168);
        break;
      case 'buoy':
      case 'lift':
      case 'finish':
        (kind === 'finish' ? [0, 3, 7, 10, 12, 15, 19] : kind === 'lift' ? [0, 7, 12] : [7, 12]).forEach((n, i) =>
          note(at + 0.083 * i, 1.1, 293.66 * 2 ** (n / 12), 0.11, 'sine', 293.66 * 2 ** (n / 12), true),
        );
        break;
      case 'debris':
      case 'rival':
      case 'wall':
        note(at, 0.38, 165, 0.32, 'triangle', 29);
        burst(at, 0.56, 740, 0.426);
        burst(at + 0.061, 0.19, 3890, 0.17);
        break;
      case 'splash':
        burst(at, 0.98, 1560, 0.279);
        note(at, 0.49, 121, 0.17, 'sine', 33);
    }
  }
  let beat = 0,
    due = 0;
  function update(r: Race, live: boolean) {
    if (ac.state !== 'running') return;
    const now = ac.currentTime,
      hero = r.racers[0],
      x = clamp(hero.speed / 79, 0, 1);
    const load = 0.46 + hero.turbo * 0.7;
    const target = (param: AudioParam, value: number) => param.setTargetAtTime(value, now, 0.057);
    target(motor.gain, live ? 0.073 + load * 0.046 : 0);
    target(rotor.frequency, 227 + 451 * x + load * 376);
    const rpm = 36 + x * 49 + hero.turbo * 16 + 1.6 * Math.sin(now * 31) + 0.17 * hero.height;
    for (const { osc, multiple } of harmonics) target(osc.frequency, rpm * multiple);
    target(wind.frequency, 510 + 1880 * x + 1180 * stormAt(hero.s));
    target(current.gain, live ? (0.012 + x * 0.071 + stormAt(hero.s) * 0.046) / (1 + hero.height * 0.3) : 0);
    if (!live || !r.time) {
      beat = 0;
      due = now;
      return;
    }
    // 126 BPM in D minor. Schedule one eighth note ahead, even at low fps.
    due = Math.max(due, now);
    while (due < now + 0.123) {
      const root = [0, -4, -2, -5][(beat >> 4) % 4],
        base = 73.415 * 2 ** (root / 12);
      if (beat % 2 === 0) {
        note(due, 0.484, 136, 0.393, 'sine', 35);
        if (beat % 4 === 2) burst(due, 0.236, 2030, 0.208);
      } else {
        note(due, 0.531, base, 0.196, 'triangle', base);
        burst(due, 0.178, 8500, 0.111);
      }
      if (beat % 16 === 0)
        for (const half of [0, 7, 15])
          note(due, 4.6, base * 2 ** (half / 12 + 1), 0.085, 'triangle', base * 2 ** (half / 12 + 1), true);
      if (beat % 4 === 1 || (hero.turbo > 0.65 && beat % 2 === 1)) {
        const f = 293.66 * 2 ** ([0, 3, 7, 10, 12, 7, 10, 7][(beat >> 1) % 8] / 12);
        note(due, 0.83, f, 0.101, 'sine', f, true);
      }
      // A two-bar refrain, with space for the buoy chime on the downbeat.
      const phrase = [12, -1, -1, 7, -1, 10, -1, -1, 3, -1, 5, 7, -1, -1, 10, -1];
      const lead = phrase[beat % 16];
      if (lead !== -1) {
        const frequency = 293.66 * 2 ** ((lead + (beat % 64 > 47 ? 5 : 0)) / 12);
        note(due, 1.42, frequency, 0.082, 'triangle', frequency, true);
        note(due + 0.018, 1.31, frequency * 1.004, 0.051, 'sine', frequency * 0.998, true);
      }
      due += 30 / 126;
      beat++;
    }
  }
  return {
    cue,
    update,
    play: () => void ac.resume().catch(() => {}),
    stop: () => void ac.suspend().catch(() => {}),
    dispose: () => void ac.close().catch(() => {}),
  };
}
