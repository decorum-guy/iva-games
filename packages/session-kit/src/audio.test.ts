import { afterEach, expect, it, vi } from 'vitest';
import { releaseGameAudio, resumeGameAudio } from './audio';

function browser(userAgent = 'iPhone', platform = 'iPhone', maxTouchPoints = 5) {
  const page = new EventTarget();
  const audioSession = { type: 'auto' };
  const userActivation = { isActive: true };
  vi.stubGlobal('navigator', { userAgent, platform, maxTouchPoints, userActivation, audioSession });
  vi.stubGlobal('window', page);
  vi.stubGlobal('document', { hidden: false });
  return { page, audioSession, userActivation };
}

function context() {
  const resume = vi.fn(async () => {});
  const source = Object.assign(new EventTarget(), { state: 'suspended', resume });
  function change(state: string) {
    source.state = state;
    source.dispatchEvent(new Event('statechange'));
  }
  return { ctx: source as unknown as AudioContext, change, resume };
}

afterEach(() => {
  window.dispatchEvent(new Event('pagehide'));
  vi.unstubAllGlobals();
});

it('can retry a pending pointerdown unlock inside the first activated click', async () => {
  const { page, audioSession, userActivation } = browser();
  const { ctx, change, resume } = context();
  userActivation.isActive = false;
  resume.mockImplementationOnce(() => new Promise<void>(() => {}));
  void resumeGameAudio(ctx);
  expect(audioSession.type).toBe('auto');
  userActivation.isActive = true;
  page.dispatchEvent(new Event('click'));
  expect(resume).toHaveBeenCalledTimes(2);
  expect(audioSession.type).toBe('playback');
  change('running');
  page.dispatchEvent(new Event('click'));
  expect(resume).toHaveBeenCalledTimes(2);
  change('closed');
  expect(audioSession.type).toBe('auto');
});

it('recovers interrupted iPad audio on input but respects a deliberate pause', async () => {
  const { page, audioSession } = browser('Macintosh', 'MacIntel');
  const { ctx, change, resume } = context();
  await resumeGameAudio(ctx);
  change('running');
  change('interrupted');
  page.dispatchEvent(new Event('touchend'));
  expect(resume).toHaveBeenCalledTimes(2);
  change('running');
  change('suspended');
  page.dispatchEvent(new Event('keydown'));
  expect(resume).toHaveBeenCalledTimes(2);
  expect(audioSession.type).toBe('auto');
});

it('shares a session and cancels pending unlocks on release and navigation', async () => {
  const { page, audioSession } = browser();
  const a = context(),
    b = context();
  await resumeGameAudio(a.ctx);
  await resumeGameAudio(b.ctx);
  await resumeGameAudio(b.ctx);
  releaseGameAudio(a.ctx);
  page.dispatchEvent(new Event('click'));
  expect(a.resume).toHaveBeenCalledTimes(1);
  expect(b.resume).toHaveBeenCalledTimes(3);
  expect(audioSession.type).toBe('playback');
  page.dispatchEvent(new Event('pagehide'));
  page.dispatchEvent(new Event('click'));
  expect(b.resume).toHaveBeenCalledTimes(3);
  expect(audioSession.type).toBe('auto');
});

it('leaves desktop, host recording and read-only audio sessions untouched', async () => {
  const desktop = browser('Macintosh', 'MacIntel', 0);
  const a = context();
  await resumeGameAudio(a.ctx);
  expect(desktop.audioSession.type).toBe('auto');
  const { audioSession } = browser();
  audioSession.type = 'play-and-record';
  const b = context();
  await resumeGameAudio(b.ctx);
  expect(audioSession.type).toBe('play-and-record');
  Object.defineProperty(audioSession, 'type', { value: 'auto', writable: false });
  await resumeGameAudio(b.ctx);
  expect(b.resume).toHaveBeenCalledTimes(2);
});
