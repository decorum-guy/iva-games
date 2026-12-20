import { afterEach, expect, it, vi } from 'vitest';
import { audio } from './audio';
import { create } from './race';

function engine(load?: () => Promise<void>) {
  vi.useFakeTimers();
  const processor = {
    connect: vi.fn(),
    disconnect: vi.fn(),
    onaudioprocess: null as
      | null
      | ((e: { outputBuffer: { getChannelData: (n: number) => Float32Array; sampleRate: number } }) => void),
  };
  const ctx = {
    state: 'running',
    currentTime: 0,
    audioWorklet: load ? { addModule: load } : undefined,
    createGain: () => ({
      gain: { setTargetAtTime: vi.fn(), cancelScheduledValues: vi.fn(), setValueAtTime: vi.fn() },
      connect: vi.fn(),
      disconnect: vi.fn(),
    }),
    createScriptProcessor: vi.fn(() => processor),
    resume: vi.fn(async () => {}),
    suspend: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
  };
  const node = {
    connect: vi.fn(),
    disconnect: vi.fn(),
    port: { postMessage: vi.fn() },
    onprocessorerror: undefined as undefined | (() => void),
  };
  vi.stubGlobal('AudioContext', function () {
    return ctx;
  });
  vi.stubGlobal('AudioWorkletNode', function () {
    return node;
  });
  vi.stubGlobal('window', globalThis);
  const a = audio();
  a.enable(true);
  a.send(create());
  function signal() {
    const channels = [new Float32Array(2048), new Float32Array(2048)];
    processor.onaudioprocess?.({ outputBuffer: { getChannelData: (i) => channels[i], sampleRate: 48000 } });
    return channels.map((samples) => samples.some((x) => Math.abs(x) > 1e-5));
  }
  return { a, ctx, node, processor, signal };
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('keeps the first signal while loading and recovers from a processor fault only once', async () => {
  const { a, node, ctx, signal } = engine(async () => {});
  await Promise.resolve();
  expect(node.port.postMessage).toHaveBeenCalledTimes(1);
  expect(ctx.createScriptProcessor).not.toHaveBeenCalled();
  node.onprocessorerror?.();
  node.onprocessorerror?.();
  expect(ctx.createScriptProcessor).toHaveBeenCalledTimes(1);
  expect(signal()).toEqual([true, true]);
  a.close();
});
it.each(['absent', 'rejected'])(
  'renders stereo when the module is %s and clears sound on reset',
  async (reason) => {
    const { a, processor, signal } = engine(
      reason === 'absent'
        ? undefined
        : async () => {
            throw new Error('module blocked');
          },
    );
    await Promise.resolve();
    expect(signal()).toEqual([true, true]);
    a.reset();
    expect(signal()).toEqual([false, false]);
    a.close();
    expect(processor.onaudioprocess).toBeNull();
    expect(processor.disconnect).toHaveBeenCalledOnce();
  },
);
it('does not connect a second engine after a slow load or close', async () => {
  for (const close of [false, true]) {
    let finish!: () => void;
    const load = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const { a, node, ctx, signal } = engine(() => load);
    if (close) a.close();
    await vi.advanceTimersByTimeAsync(1900);
    finish();
    await Promise.resolve();
    expect(node.connect).not.toHaveBeenCalled();
    expect(ctx.createScriptProcessor).toHaveBeenCalledTimes(close ? 0 : 1);
    expect(signal()).toEqual([!close, !close]);
    a.close();
  }
});
it('cancels the fade-out timer on quick resume and suspends on a real pause', () => {
  const { a, ctx } = engine();
  a.enable(false);
  vi.advanceTimersByTime(75);
  a.enable(true);
  vi.advanceTimersByTime(500);
  expect(ctx.suspend).not.toHaveBeenCalled();
  a.enable(false);
  vi.advanceTimersByTime(220);
  expect(ctx.suspend).toHaveBeenCalledOnce();
  a.close();
  expect(ctx.close).toHaveBeenCalledOnce();
});
