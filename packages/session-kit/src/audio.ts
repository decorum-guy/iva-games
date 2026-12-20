// Browser-only entry point. Preloading a bank, opening the catalogue or
// running an offline render must not take over the phone's media session.
type Session = { type: string };
type MobileNavigator = Navigator & { audioSession?: Session };

function phone() {
  return (
    typeof navigator !== 'undefined' &&
    (/iP(hone|ad|od)/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1))
  );
}

const active = new Map<AudioContext, () => void>();
let owned: Session | undefined;

function media() {
  try {
    const session = (navigator as MobileNavigator).audioSession;
    // Leave recording, calls and sessions owned by the host alone.
    if (session?.type === 'auto') {
      session.type = 'playback';
      owned = session;
    }
  } catch {
    /* Older web views may expose a read-only session. */
  }
}

function release(ctx: AudioContext) {
  active.delete(ctx);
  if (active.size || !owned) return;
  try {
    if (owned.type === 'playback') owned.type = 'auto';
  } catch {
    /* Playback is still optional. */
  }
  owned = undefined;
}

function track(ctx: AudioContext) {
  if (active.has(ctx)) return;
  active.set(ctx, stop);
  // On iPhone pointerdown may precede user activation. A resume requested
  // there can stay pending until another call inside the resulting click.
  const controller = new AbortController();
  const options = { capture: true, signal: controller.signal };
  let started = ctx.state === 'running';
  function stop() {
    controller.abort();
    release(ctx);
  }
  function change() {
    const state: string = ctx.state;
    if (state === 'running') {
      started = true;
      if (!document.hidden) media();
    }
    if (state === 'closed' || (state === 'suspended' && started)) stop();
  }
  function gesture() {
    if (document.hidden) return;
    const state: string = ctx.state;
    if (state === 'interrupted' || (state === 'suspended' && !started)) {
      if (navigator.userActivation?.isActive !== false) media();
      void ctx.resume().catch(() => {});
    }
  }
  ctx.addEventListener('statechange', change, options);
  for (const event of ['touchend', 'click', 'keydown']) window.addEventListener(event, gesture, options);
  window.addEventListener('pagehide', stop, options);
}

// A pause may come before a pending unlock has even started. Such a
// context will not necessarily emit another suspended statechange.
export function releaseGameAudio(ctx: AudioContext) {
  active.get(ctx)?.();
}

// Call from the game's own unmuted start/unlock path, before any await.
// Native resume() also matters on rapid pause → resume while suspend is pending.
export function resumeGameAudio(ctx: AudioContext): Promise<void> {
  if (ctx.state === 'closed') return Promise.resolve();
  if (phone() && typeof window !== 'undefined' && !document.hidden) {
    if (ctx.state === 'running' || navigator.userActivation?.isActive !== false) media();
    track(ctx);
  }
  return ctx.resume();
}
