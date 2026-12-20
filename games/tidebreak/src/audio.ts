import { resumeGameAudio } from '@iva-games/session-kit/audio';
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
  // Two independent crankshafts. Each revolution interpolates between
  // combustion cycles, so the exhaust note has phase jitter and load noise.
  // Harmonic weights follow the twin outboard reference in AUDIO.md.
  let seed = 1;
  const random = () => (seed = (16807 * seed) % 2147483647) / 2147483647;
  const motor = level(0),
    inlet = filter('lowpass', 1550, motor);
  const banks = [-1, 1].map((side) => {
    const revs = 173,
      samples = 512;
    const buffer = ac.createBuffer(1, revs * samples, 36864);
    const signal = buffer.getChannelData(0);
    const weights = [
      0.195, 0.47, 0.184, 0.646, 0.25, 0.147, 0.068, 0.234, 0.156, 0.269, 0.043, 0.075, 0.119, 0.034, 0.054,
      0.072, 0.062, 0.047, 0.044, 0.048, 0.045, 0.036, 0.027, 0.039,
    ];
    const cycle = weights.map((w, k) => {
      const phase = random() * 6.2831853;
      return Float32Array.from(
        { length: samples },
        (_, i) => w * Math.sin((i * (k + 1) * Math.PI * 2) / samples + phase),
      );
    });
    const irregular = Array.from({ length: revs }, () => weights.map(() => random() - 0.5));
    let offset = 0;
    const drift = Array.from({ length: revs }, () => (offset += 0.007 * (random() - 0.5)));
    for (let i = 0; i < signal.length; i++) {
      const n = Math.floor(i / samples),
        u = i / samples - n;
      const next = (n + 1) % revs;
      const move = drift[n] * (1 - u) + drift[next] * u - (offset * (n + u)) / revs;
      const a =
        i +
        samples *
          (move +
            0.003 * Math.sin(((13 * i) / signal.length) * 2 * Math.PI) +
            0.0017 * Math.sin(((43 * i) / signal.length) * 2 * Math.PI));
      const l = Math.floor(a),
        f = a - l;
      let y = 0;
      for (let k = 0; k < weights.length; k++) {
        const w = cycle[k],
          variation = irregular[n][k] * (1 - u) + irregular[next][k] * u;
        y += (w[l & 511] * (1 - f) + w[(l + 1) & 511] * f) * (1 + variation * (k < 4 ? 0.36 : 1.04));
      }
      signal[i] = y * 0.63;
    }
    const source = ac.createBufferSource(),
      stereo = ac.createStereoPanner();
    source.buffer = buffer;
    source.loop = true;
    stereo.pan.value = 0.34 * side;
    source.connect(stereo).connect(inlet);
    source.start();
    return source;
  });
  const spray = level(0),
    intake = level(0),
    bed = level(0);
  const hiss = filter('bandpass', 1990, filter('lowpass', 3080, spray)),
    throat = filter('bandpass', 480, filter('lowpass', 1500, intake));
  const coast = filter('bandpass', 765, bed);
  wash.connect(hiss);
  wash.connect(throat);
  wash.connect(coast);
  const echoTime = [0.355, 0.246, 0.486, 0.29, 0.41, 0.533];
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
      case 'pickup':
        [587, 740, 880, 1174].forEach((f, i) => note(at + i * 0.068, 0.24, f, 0.13, 'sine', f * 1.12));
        break;
      case 'lap':
        [440, 660, 880, 1320].forEach((f, i) => note(at + i * 0.11, 0.6, f, 0.14, 'triangle'));
        break;
      case 'storm':
      case 'nova':
        burst(at, 0.82, 1400, 0.33);
        note(at, 0.95, 215, 0.36, 'triangle', 31);
        break;
      case 'peel':
        note(at, 0.4, 750, 0.18, 'sine', 180);
        break;
      case 'mega':
      case 'shield':
      case 'pulse':
        note(at, 1.1, 112, 0.18, 'triangle', 880);
        note(at + 0.05, 0.75, 168, 0.14, 'sine', 1320);
        break;
      case 'count':
      case 'go':
        note(at, kind === 'go' ? 0.91 : 0.38, kind === 'go' ? 987.77 : 493.88, 0.18, 'triangle');
        break;
      case 'boost':
        note(at, 0.88, 92, 0.214, 'triangle', 466.16);
        burst(at, 1.04, 2140, 0.168);
        break;
      case 'buoy':
        // Compression thump, rising intake and a double acknowledgement.
        note(at, 0.41, 132, 0.3, 'sine', 39);
        burst(at + 0.056, 0.64, 3390, 0.26);
        note(at + 0.069, 0.79, 178, 0.156, 'triangle', 782);
        for (const [d, f] of [
          [0.08, 880],
          [0.182, 1320],
        ])
          note(at + d, 0.65, f, 0.107, 'sine', f, true);
        break;
      case 'lift':
      case 'finish':
        (kind === 'finish' ? [0, 3, 7, 10, 12, 15, 19] : kind === 'lift' ? [0, 7, 12] : [7, 12]).forEach(
          (n, i) =>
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
  let lastSpeed = 0,
    lastAt = 0;
  let beat = 0,
    due = 0;
  function update(r: Race, live: boolean) {
    if (ac.state !== 'running') return;
    const now = ac.currentTime,
      hero = r.racers[0],
      x = clamp(hero.speed / 79, 0, 1);
    const air = clamp(hero.height * 0.32, 0, 1),
      turn = clamp(Math.abs(hero.vx) * 0.053, 0, 1);
    const over = clamp(hero.surge * 5, 0, 1);
    const accel = clamp(((hero.speed - lastSpeed) * 0.22) / Math.max(1, (now - lastAt) * 60), -1, 1);
    lastSpeed = hero.speed;
    lastAt = now;
    const target = (param: AudioParam, value: number, lag = 0.057) => param.setTargetAtTime(value, now, lag);
    const windward = stormAt(hero.s, r.track);
    const drive = hero.turbo * 0.94 + over * 0.33;
    const rpm =
      (25 + Math.min(hero.speed, 62) * 0.798 + drive * 12 + air * 7 + accel * 7 - turn * 1.6) *
      [1, 1.116, 0.876, 1.076, 1.218, 0.795][r.hull];
    const wave = Math.sin(now * 6.9) + 0.58 * Math.sin(now * 19) + 0.45 * Math.sin(now * 43);
    for (let i = 0; i < 2; i++) {
      const scatter =
        (i ? 0.39 : -0.41) +
        0.31 * wave +
        0.32 * Math.sin(now * (i ? 8.3 : 12.11)) +
        0.21 * Math.sin(now * (i ? 42 : 25));
      target(banks[i].playbackRate, (rpm + scatter) / 72, air ? 0.046 : 0.089);
    }
    target(
      motor.gain,
      live ? (0.055 + 0.039 * x + 0.017 * drive + 0.011 * accel) * (0.98 + wave * 0.046 - air * 0.21) : 0,
    );
    target(inlet.frequency, 650 + x * 1050 + drive * 540 - air * 230);
    target(throat.frequency, Math.max(130, rpm * 6.3));
    target(intake.gain, live ? 0.033 + 0.047 * x + 0.046 * drive : 0);
    const wet = (1 - air) * x;
    target(spray.gain, live ? wet * (0.048 + turn * 0.052 + drive * 0.013) * (0.88 + 0.21 * wave) : 0);
    target(wind.frequency, 360 + 1330 * x + 850 * windward);
    target(current.gain, live ? 0.006 + wet * 0.026 + windward * 0.055 : 0);
    target(coast.frequency, [850, 1640, 418, 317, 1260, 640][r.track] + 47 * wave);
    target(
      bed.gain,
      live ? [0.008, 0.021, 0.028, 0.032, 0.017, 0.024][r.track] * (0.77 + 0.22 * Math.sin(now * 1.73)) : 0,
    );
    target(echo.delayTime, echoTime[r.track]);
    if (!live || !r.time) {
      beat = 0;
      due = now;
      return;
    }
    if (r.track) {
      // Off-beat mallets and bass on Solara. Borealis is a slow compound
      // metre with bowed chords, long glass tails and a two-pulse kick.
      const ice = r.track === 2 || r.track === 4;
      const bar = ice ? 12 : 16;
      due = Math.max(now, due);
      while (due < now + 0.123) {
        const i = beat % bar,
          section = Math.floor(beat / bar) % 4;
        const key = [0, 82.407, 55, 61.735, 73.416, 92.499][r.track];
        const root = key * 2 ** ((ice ? [0, 5, -2, 3] : [0, -5, 2, -3])[section] / 12);
        if (i === 0) {
          for (const [j, h] of (ice ? [0, 7, 12, 15, 26] : [0, 7, 16]).entries()) {
            const f = root * 2 ** (h / 12 + 1);
            note(
              due + j * 0.046,
              ice ? 6.8 : 3.7,
              f,
              ice ? 0.096 : 0.062,
              ice ? 'sine' : 'triangle',
              f * 1.003,
              true,
            );
          }
        }
        if ((ice ? [0, 5, 6, 10] : [0, 3, 6, 8, 11, 14]).includes(i)) {
          note(due, 0.52, ice ? 106 : 168, 0.32, 'sine', ice ? 29 : 42);
          note(due + 0.055, ice ? 1.47 : 0.86, root, 0.19, 'triangle', root * 0.996);
        }
        if (i % (bar / 2) === (ice ? 3 : 4)) {
          burst(due, 0.37, ice ? 1450 : 3110, 0.22);
          burst(due + 0.031, 0.23, 2560, 0.123);
        }
        if (i % 2) burst(due, ice ? 0.28 : 0.12, ice ? 6850 : 8680, 0.081);
        const lead = (
          ice
            ? [12, -1, 7, 3, -1, 0, 10, -1, 7, 2, -1, -1]
            : [4, -1, 7, 9, -1, 7, 4, -1, 2, -1, 4, 7, -1, 12, -1, 9]
        )[i];
        if (lead !== -1) {
          const f = key * 4 * 2 ** ((lead + (section === 3 ? (ice ? 5 : -5) : 0)) / 12);
          note(due, ice ? 2.45 : 0.83, f, ice ? 0.123 : 0.161, 'sine', f, true);
          note(
            due + 0.01,
            ice ? 1.6 : 0.31,
            f * (ice ? 2.012 : 3),
            0.06,
            ice ? 'sine' : 'triangle',
            f * (ice ? 1.997 : 2.99),
            true,
          );
        }
        // Wind over the ice occasionally opens into a tonal crack.
        // On the coast two descending calls answer across the water.
        if (beat % (bar * 4) === (ice ? 4 : 2)) {
          if (ice) {
            burst(due, 1.64, 498, 0.12);
            note(due + 0.07, 3.8, 812, 0.051, 'sine', 175, true);
            note(due + 0.25, 2.1, 209, 0.043, 'triangle', 126, true);
          } else
            for (const delay of [0, 0.49]) {
              note(due + delay, 0.76, 1340, 0.042, 'sine', 620, true);
              note(due + delay + 0.018, 0.53, 2680, 0.022, 'sine', 1350);
            }
        }
        due += ice
          ? 60 / ((r.track === 4 ? 94 : 82) * 3)
          : 30 / (r.track === 3 ? 137 : r.track === 5 ? 128 : 112);
        beat++;
      }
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
    play: () => void resumeGameAudio(ac).catch(() => {}),
    stop: () => void ac.suspend().catch(() => {}),
    dispose: () => void ac.close().catch(() => {}),
  };
}
