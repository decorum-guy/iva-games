import type { HotelView } from '../types';
/** Original, locally synthesised score and foley. No downloads, recordings or telemetry. */
export class HotelAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private lastEvent = 0;
  private phase = '';
  private beat = -1;
  private enabled = true;
  private volume = 0.35;
  private synchronizeEvents = true;
  async unlock() {
    if (!this.context) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.gain.value = this.enabled ? this.volume : 0;
      this.master.connect(this.context.destination);
    }
    if (this.context.state === 'suspended') await this.context.resume();
  }
  setEnabled(v: boolean) {
    if (v && !this.enabled) this.synchronizeEvents = true;
    this.enabled = v;
    if (this.master && this.context)
      this.master.gain.setTargetAtTime(v ? this.volume : 0, this.context.currentTime, 0.03);
  }
  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    this.setEnabled(this.enabled);
  }
  tone(f: number, duration = 0.12, type: OscillatorType = 'sine', gain = 0.12, delay = 0) {
    const c = this.context,
      m = this.master;
    if (!c || !m) return;
    const o = c.createOscillator(),
      g = c.createGain();
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(0, c.currentTime + delay);
    g.gain.linearRampToValueAtTime(gain, c.currentTime + delay + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + delay + duration);
    o.connect(g);
    g.connect(m);
    o.start(c.currentTime + delay);
    o.stop(c.currentTime + delay + duration + 0.02);
    o.onended = () => {
      o.disconnect();
      g.disconnect();
    };
  }
  noise(duration = 0.16, gain = 0.1) {
    const c = this.context,
      m = this.master;
    if (!c || !m) return;
    const b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * duration)), c.sampleRate),
      out = b.getChannelData(0);
    for (let i = 0; i < out.length; i++) out[i] = (Math.random() * 2 - 1) * (1 - i / out.length);
    const s = c.createBufferSource(),
      g = c.createGain(),
      f = c.createBiquadFilter();
    s.buffer = b;
    f.type = 'lowpass';
    f.frequency.value = 1600;
    g.gain.value = gain;
    s.connect(f);
    f.connect(g);
    g.connect(m);
    s.start();
    s.onended = () => {
      s.disconnect();
      f.disconnect();
      g.disconnect();
    };
  }
  update(v: HotelView) {
    if (!this.context || !this.enabled) return;
    if (v.phaseId !== this.phase) {
      this.phase = v.phaseId;
      // A reconnect/resume snapshot includes a retained event log. Only effects
      // observed after this baseline should sound, not twenty old shots at once.
      this.lastEvent = v.arena.eventSeq;
      this.beat = -1;
      if (v.phase === 'playing') {
        this.tone(440, 0.25, 'triangle', 0.09);
        this.tone(659, 0.45, 'sine', 0.07, 0.15);
      } else if (v.phase === 'finished') {
        [0, 4, 7, 12].forEach((n, i) =>
          this.tone(220 * 2 ** (n / 12), 1, 'triangle', 0.1, i * 0.12),
        );
      }
    }
    if (this.synchronizeEvents) {
      this.lastEvent = v.arena.eventSeq;
      this.synchronizeEvents = false;
    }
    if (v.phase !== 'playing') return;
    const a = v.arena;
    if (a.gameId === 'waltz') {
      const beat = 60 / 108,
        index = Math.floor((a.elapsed - 3) / beat);
      if (index >= 0 && index !== this.beat) {
        this.beat = index;
        const phrase = [0, 7, 3, 10, 5, 0, 7, 2, 3, 10, 5, 7];
        this.tone(
          146.83 * 2 ** (phrase[index % phrase.length] / 12),
          beat * 0.85,
          'triangle',
          0.12,
        );
        this.tone(index % 3 === 0 ? 73.42 : 293.66, 0.12, 'sine', index % 3 === 0 ? 0.15 : 0.055);
      }
    } else {
      const b = Math.floor(a.elapsed / 2.8);
      if (b !== this.beat) {
        this.beat = b;
        this.tone([110, 130.81, 146.83, 103.83][b % 4], 2.5, 'sine', 0.025);
        this.tone([220, 261.63, 293.66, 207.65][b % 4], 1.8, 'triangle', 0.012, 0.3);
      }
    }
    for (const e of a.events) {
      if (e.id <= this.lastEvent) continue;
      this.lastEvent = e.id;
      if (
        e.playerId &&
        e.playerId !== v.you &&
        !['shot', 'collision', 'bell', 'blackout', 'relay', 'grapple'].includes(e.type)
      )
        continue;
      if (['correct', 'perfect', 'delivery', 'capture', 'finish'].includes(e.type)) {
        this.tone(660, 0.16, 'sine', 0.12);
        this.tone(990, 0.25, 'triangle', 0.06, 0.07);
      } else if (['wrong', 'fall', 'saw', 'crush', 'burn', 'trap', 'press'].includes(e.type)) {
        this.noise(0.35, 0.2);
        this.tone(70, 0.4, 'sawtooth', 0.06);
      } else if (e.type === 'shot') {
        this.noise(0.09, 0.16);
        this.tone(65, 0.07, 'triangle', 0.1);
      } else if (e.type === 'bell' || e.type === 'relay') {
        this.tone(880, 0.5, 'sine', 0.09);
        this.tone(1331, 0.35, 'sine', 0.035);
      } else if (e.type === 'bounce' || e.type === 'collision') {
        this.tone(180, 0.08, 'triangle', 0.1);
      } else if (e.type === 'grapple' || e.type === 'brake') {
        this.noise(0.12, 0.07);
      }
    }
  }
  dispose() {
    void this.context?.close();
    this.context = null;
    this.master = null;
  }
}
