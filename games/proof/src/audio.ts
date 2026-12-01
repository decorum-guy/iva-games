import slip from './sound/slip.mp3';
import forme from './sound/forme.mp3';
import roller from './sound/roller.mp3';
import crossing from './sound/crossing.mp3';
import metal from './sound/type.mp3';
import lever from './sound/lever.mp3';
import wood from './sound/wood.mp3';
// Original score and press foley. The short envelopes leave space between impressions.
export type Cue = 'page' | 'step' | 'leap' | 'lift' | 'hit' | 'collect' | 'print' | 'lost' | 'ending';
class PressAudio {
  private ctx?: AudioContext;
  private master?: GainNode;
  private bed?: AudioBufferSourceNode;
  private swell?: GainNode;
  private volume = 0.7;
  private mode = 'quiet';
  private track?: { source: AudioBufferSourceNode; gain: GainNode };
  private buffers = new Map<string, Promise<AudioBuffer>>();
  private serial = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private noise?: AudioBuffer;
  unlock() {
    try {
      this.ctx ??= new AudioContext();
      if (!this.master) {
        const compressor = this.ctx.createDynamicsCompressor();
        compressor.threshold.value = -14;
        compressor.ratio.value = 5;
        this.master = this.ctx.createGain();
        this.master.gain.value = this.volume * 0.85;
        this.master.connect(compressor).connect(this.ctx.destination);
        const len = this.ctx.sampleRate * 3;
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        let seed = 173;
        for (let i = 0; i < len; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
          d[i] = seed / 2147483648;
        }
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
      for (const path of [metal, lever, wood])
        if (!this.buffers.has(path)) void this.buffer(path).catch(() => {});
      this.ambience();
    } catch {
      /* Silent play is fully supported. */
    }
  }
  setVolume(v: number) {
    this.volume = v;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(v * 0.85, this.ctx.currentTime, 0.045);
  }
  private buffer(url: string) {
    let cached = this.buffers.get(url);
    if (!cached) {
      cached = fetch(url)
        .then((r) => {
          if (!r.ok) throw Error('audio load');
          return r.arrayBuffer();
        })
        .then((data) => this.ctx!.decodeAudioData(data));
      this.buffers.set(url, cached);
    }
    return cached;
  }
  scene(mode: string) {
    if (this.mode === mode) return;
    const c = this.ctx;
    this.mode = mode;
    const sequence = ++this.serial;
    clearTimeout(this.timer);
    this.timer = undefined;
    if (c && this.track) {
      const { gain, source } = this.track;
      gain.gain.cancelScheduledValues(c.currentTime);
      gain.gain.setTargetAtTime(0.0001, c.currentTime, 0.11);
      try {
        source.stop(c.currentTime + 0.55);
      } catch {
        /* Already ended. */
      }
      this.track = undefined;
    }
    this.ambience();
    if (!c || !this.master || mode === 'quiet' || mode === 'proof' || mode === 'lost') return;
    const path = mode === 'ending' ? crossing : mode === 'scene' ? slip : mode === 'board2' ? roller : forme;
    const play = async () => {
      try {
        const buf = await this.buffer(path);
        if (sequence !== this.serial || document.hidden) return;
        const source = c.createBufferSource(),
          gain = c.createGain();
        source.buffer = buf;
        gain.gain.value = mode === 'scene' ? 0.78 : mode === 'ending' ? 1.0 : 0.82;
        source.connect(gain).connect(this.master!);
        this.track = { source, gain };
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
          if (this.track?.source === source) this.track = undefined;
          if (sequence === this.serial && mode.startsWith('board'))
            this.timer = setTimeout(() => void play(), mode === 'board2' ? 1250 : 3200);
        };
        source.start(c.currentTime + (mode === 'ending' ? 0.6 : 0.16));
      } catch {
        /* Interaction and the rest of the mix survive an unavailable asset. */
      }
    };
    void play();
  }
  private ambience() {
    if (!this.ctx || !this.master || !this.noise) return;
    const c = this.ctx;
    if (!this.bed) {
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 870;
      this.swell = c.createGain();
      this.bed = c.createBufferSource();
      this.bed.buffer = this.noise;
      this.bed.loop = true;
      this.bed.connect(filter).connect(this.swell).connect(this.master);
      this.bed.start();
    }
    this.swell!.gain.setTargetAtTime(this.mode.startsWith('board') ? 0.021 : 0, c.currentTime, 0.55);
  }
  private sample(url: string, gain: number, rate: number, delay = 0) {
    const c = this.ctx;
    if (!c || !this.master) return;
    const start = c.currentTime + delay;
    void this.buffer(url)
      .then((buffer) => {
        if (c.currentTime - start > 0.18 || document.hidden) return;
        const src = c.createBufferSource(),
          g = c.createGain();
        src.buffer = buffer;
        src.playbackRate.value = rate;
        g.gain.value = gain;
        src.connect(g).connect(this.master!);
        src.start(Math.max(start, c.currentTime));
        src.onended = () => {
          src.disconnect();
          g.disconnect();
        };
      })
      .catch(() => {});
  }
  private tone(
    hz: number,
    duration: number,
    level: number,
    type: OscillatorType,
    delay = 0,
    attack = 0.005,
    endHz = hz,
  ) {
    if (!this.ctx || !this.master) return;
    const c = this.ctx,
      t = c.currentTime + delay,
      osc = c.createOscillator(),
      gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, t);
    osc.frequency.exponentialRampToValueAtTime(endHz, t + duration);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.01);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }
  private rub(freq: number, dur: number, level: number, delay = 0) {
    if (!this.ctx || !this.master || !this.noise) return;
    const c = this.ctx,
      t = c.currentTime + delay,
      src = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain();
    src.buffer = this.noise;
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 0.75;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random());
    src.stop(t + dur + 0.01);
    src.onended = () => {
      src.disconnect();
      f.disconnect();
      g.disconnect();
    };
  }
  cue(k: Cue) {
    if (k === 'page') {
      this.rub(1800, 0.3, 0.23);
      this.rub(3400, 0.14, 0.12, 0.17);
    }
    if (k === 'step' || k === 'leap' || k === 'lift') {
      this.sample(k === 'leap' ? wood : metal, k === 'lift' ? 0.55 : 0.38, k === 'leap' ? 1.12 : 0.9, 0.22);
      this.rub(900, 0.11, 0.16);
      this.tone(k === 'leap' ? 380 : 215, 0.12, 0.22, 'sine', 0.1, 0.005, 105);
      this.rub(k === 'lift' ? 2600 : 1900, 0.09, 0.16, 0.12);
    }
    if (k === 'hit' || k === 'lost') {
      this.rub(420, 0.24, 0.49);
      this.tone(115, 0.38, 0.35, 'triangle', 0, 0.009, 47);
    }
    if (k === 'collect') {
      [330, 495, 660].forEach((v, i) => this.tone(v, 0.45, 0.16, 'sine', i * 0.09));
    }
    if (k === 'print') {
      this.sample(lever, 0.68, 0.78, 0.08);
      this.sample(wood, 0.48, 0.68, 0.17);
      this.rub(1080, 0.33, 0.32);
      this.tone(100, 0.27, 0.54, 'sine', 0.17, 0.009, 45);
      this.rub(480, 0.18, 0.55, 0.18);
      this.rub(2400, 0.43, 0.28, 0.52);
    }
    if (k === 'ending') {
      this.rub(850, 0.25, 0.13);
    }
  }
  suspend() {
    if (this.ctx) void this.ctx.suspend().catch(() => {});
  }
  pause() {
    this.scene('quiet');
    if (this.ctx) void this.ctx.suspend().catch(() => {});
  }
}
export const sound = new PressAudio();
