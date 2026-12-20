import { releaseGameAudio, resumeGameAudio } from '@iva-games/session-kit/audio';
import worklet from './processor?worker&url';
import { Mix, signal, type Signal } from './sound';
import type { Race } from './race';

export function audio() {
  let ctx: AudioContext | undefined, node: AudioWorkletNode | undefined, gain: GainNode | undefined;
  let backup: ScriptProcessorNode | undefined, state: Signal | undefined;
  let mixer: Mix | undefined;
  let live = false,
    timer = 0,
    loading = 0;

  // Older web views and failed module requests still have the original PCM
  // callback. Keep it off the main thread in the normal AudioWorklet path.
  function fallback(c: AudioContext) {
    if (c !== ctx || !gain || backup) return;
    window.clearTimeout(loading);
    loading = 0;
    node?.disconnect();
    node = undefined;
    if (!c.createScriptProcessor) return;
    let processor: ScriptProcessorNode;
    try {
      processor = c.createScriptProcessor(2048, 0, 2);
      processor.connect(gain);
    } catch {
      return; // A web view may disable both processing APIs.
    }
    backup = processor;
    mixer = new Mix();
    processor.onaudioprocess = ({ outputBuffer: b }) => {
      if (state && mixer) mixer.render(b.getChannelData(0), b.getChannelData(1), b.sampleRate, state);
    };
  }
  async function connect(c: AudioContext) {
    try {
      if (!c.audioWorklet || typeof AudioWorkletNode === 'undefined') return fallback(c);
      loading = window.setTimeout(() => fallback(c), 1800);
      await c.audioWorklet.addModule(worklet);
      if (ctx !== c || !gain || backup) return;
      window.clearTimeout(loading);
      loading = 0;
      node = new AudioWorkletNode(c, 'zarevo', { numberOfInputs: 0, outputChannelCount: [2] });
      node.onprocessorerror = () => fallback(c);
      if (state) node.port.postMessage(state);
      node.connect(gain);
    } catch {
      fallback(c);
    }
  }
  function dispose() {
    window.clearTimeout(timer);
    window.clearTimeout(loading);
    loading = 0;
    if (backup) backup.onaudioprocess = null;
    backup?.disconnect();
    backup = undefined;
    mixer = undefined;
    node?.disconnect();
    node = undefined;
    gain?.disconnect();
    gain = undefined;
    if (ctx) {
      releaseGameAudio(ctx);
      if (ctx.state !== 'closed') void ctx.close().catch(() => {});
    }
    ctx = undefined;
    state = undefined;
  }
  return {
    enable(on: boolean) {
      live = on;
      window.clearTimeout(timer);
      if (!on && ctx)
        timer = window.setTimeout(() => {
          if (!live && ctx && ctx.state !== 'closed') {
            releaseGameAudio(ctx);
            void ctx.suspend().catch(() => {});
          }
        }, 190);
      if (on && ctx?.state === 'closed') dispose();
      if (on && !ctx && window.AudioContext) {
        try {
          ctx = new AudioContext({ latencyHint: 'interactive' });
          gain = ctx.createGain();
          gain.gain.value = 0;
          gain.connect(ctx.destination);
        } catch {
          dispose();
          return;
        }
      }
      if (on && ctx) {
        void resumeGameAudio(ctx).catch(() => {});
        if (!loading && !node && !backup) void connect(ctx);
      }
      if (ctx && gain) gain.gain.setTargetAtTime(on ? 0.69 : 0, ctx.currentTime, 0.022);
    },
    reset() {
      if (gain && ctx) {
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setValueAtTime(0, ctx.currentTime);
      }
      state = undefined;
      if (backup) mixer = new Mix();
      node?.port.postMessage(null);
    },
    send(q: Race) {
      if (!live) return;
      state = signal(q);
      node?.port.postMessage(state);
    },
    close: dispose,
  };
}
