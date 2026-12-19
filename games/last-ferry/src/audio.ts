import worklet from './processor?worker&url';
import { signal } from './sound';
import type { Race } from './race';
export function audio() {
  let ctx: AudioContext | undefined, node: AudioWorkletNode | undefined, gain: GainNode | undefined;
  let live = false,
    timer = 0;
  return {
    enable(on: boolean) {
      live = on;
      window.clearTimeout(timer);
      if (!on && ctx)
        timer = window.setTimeout(() => {
          if (!live && ctx?.state === 'running') void ctx.suspend();
        }, 190);
      if (on && !ctx && window.AudioContext) {
        const c = (ctx = new AudioContext());
        void c.audioWorklet
          ?.addModule(worklet)
          .then(() => {
            if (ctx !== c) return;
            node = new AudioWorkletNode(c, 'zarevo', { outputChannelCount: [2] });
            gain = c.createGain();
            gain.gain.value = 0;
            gain.gain.setTargetAtTime(live ? 0.69 : 0, c.currentTime, 0.025);
            node.connect(gain).connect(c.destination);
          })
          .catch(() => {});
      }
      if (on && ctx?.state === 'suspended') void ctx.resume();
      if (on && ctx?.state === 'running') void ctx.resume();
      if (ctx && gain) gain.gain.setTargetAtTime(on ? 0.69 : 0, ctx.currentTime, 0.022);
    },
    reset() {
      if (gain && ctx) {
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setValueAtTime(0, ctx.currentTime);
      }
      node?.port.postMessage(null);
    },
    send(q: Race) {
      if (live) node?.port.postMessage(signal(q));
    },
    close() {
      window.clearTimeout(timer);
      node?.disconnect();
      gain?.disconnect();
      void ctx?.close();
      ctx = undefined;
    },
  };
}
