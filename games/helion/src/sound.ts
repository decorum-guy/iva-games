import { resumeGameAudio } from '@iva-games/session-kit/audio';
// The same cues can be measured offline without attaching speakers.
export type Cue = 'trade' | 'hot' | 'mirror' | 'fold' | 'turn' | 'finish' | 'dark' | 'tap' | 'cash' | 'power';
const notes: Record<Cue, number[]> = {
  trade: [440, 659, 880],
  hot: [166, 135, 113],
  mirror: [196, 392, 587, 784],
  fold: [392, 196, 98],
  turn: [320, 440],
  finish: [293.66, 440, 587.33, 739.99, 880, 1174.66],
  dark: [146, 110, 73],
  tap: [510],
  cash: [880, 1320],
  power: [220, 330, 440],
};
export function signal(ctx: BaseAudioContext, output: AudioNode, cue: Cue, pan = 0) {
  const node = ctx.createStereoPanner();
  node.pan.value = Math.min(1, Math.max(-1, pan));
  node.connect(output);
  const chord = notes[cue],
    fast = cue === 'tap' || cue === 'turn';
  chord.forEach((hz, i) => {
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      now = ctx.currentTime + (fast ? 0.03 : 0.081) * i,
      dur = fast ? 0.095 : cue === 'finish' ? 1.3 : 0.63;
    osc.type = cue === 'hot' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(hz * 0.975, now);
    osc.frequency.exponentialRampToValueAtTime(hz, now + 0.03);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(fast ? 0.038 : 0.062, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(node);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  });
}
export class Sound {
  private ctx?: AudioContext;
  enabled = true;
  unlock() {
    if (
      !this.enabled ||
      typeof AudioContext === 'undefined' ||
      new URLSearchParams(location.search).get('silent') === '1'
    )
      return;
    try {
      this.ctx ??= new AudioContext();
      void resumeGameAudio(this.ctx).catch(() => {});
    } catch {
      return;
    }
  }
  play(cue: Cue, pan = 0) {
    if (this.enabled && this.ctx?.state === 'running') signal(this.ctx, this.ctx.destination, cue, pan);
  }
  dispose() {
    void this.ctx?.close().catch(() => {});
    this.ctx = undefined;
  }
}
