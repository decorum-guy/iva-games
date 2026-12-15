import { clamp, length, point, sub, unit } from './geometry';
import type { Control, Point } from './model';

const codes = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']);
export function axis(keys: Set<string>) {
  const has = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
  return unit(point(has('ArrowRight', 'KeyD') - has('ArrowLeft', 'KeyA'),
    has('ArrowDown', 'KeyS') - has('ArrowUp', 'KeyW')));
}

type Controls = {
  surface: HTMLElement;
  stick: HTMLElement;
  crown: HTMLButtonElement;
  playing: () => boolean;
  onMenu: () => void;
  onChange: () => void;
  onSuspend: () => void;
  center: () => Point;
};

/** Direction is screen-relative even after a crown transfer. Edges survive
 * a keydown+keyup within one simulation step and are consumed exactly once. */
export function bindInput({ surface, stick, crown, playing, onMenu, onChange, onSuspend, center }: Controls) {
  const abort = new AbortController();
  const options = { signal: abort.signal };
  const keys = new Set<string>();
  let flip = false;
  let joystick = point(0, 0), origin = point(0, 0);
  let pointer: number | undefined;
  let touch = false;
  let lastChanged = 0;
  let spaceDown = false;
  const changed = () => {
    lastChanged = performance.now();
    onChange();
  };
  const clearPointer = () => {
    if (pointer !== undefined && surface.hasPointerCapture(pointer)) surface.releasePointerCapture(pointer);
    pointer = undefined;
    joystick = point(0, 0);
    stick.hidden = true;
  };
  const reset = () => {
    flip = false;
    spaceDown = false;
    keys.clear();
    clearPointer();
    changed();
  };
  const suspend = () => {
    reset();
    onSuspend();
  };
  const request = () => {
    if (!playing()) return;
    flip = true;
    changed();
  };
  function steer(e: PointerEvent) {
    if (pointer !== e.pointerId || !playing()) return;
    const delta = sub(point(e.clientX, e.clientY), touch ? origin : center());
    const reach = length(delta);
    joystick = reach < (touch ? 6 : 12) ? point(0, 0) : unit(delta);
    if (touch) {
      const knob = unit(delta, clamp(reach, 0, 30));
      stick.style.setProperty('--dx', knob.x + 'px');
      stick.style.setProperty('--dy', knob.z + 'px');
    }
    changed();
  }
  surface.addEventListener('pointerdown', e => {
    if (!playing() || pointer !== undefined || e.button !== 0) return;
    e.preventDefault();
    surface.focus({ preventScroll: true });
    pointer = e.pointerId;
    surface.setPointerCapture(pointer);
    touch = e.pointerType !== 'mouse';
    origin = point(e.clientX, e.clientY);
    if (touch) {
      stick.hidden = false;
      stick.classList.toggle('wc-near-map', origin.x<165 && origin.z>surface.clientHeight-225);
      stick.style.left = origin.x + 'px';
      stick.style.top = origin.z + 'px';
    }
    steer(e);
  }, options);
  surface.addEventListener('pointermove', steer, options);
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    surface.addEventListener(name, e => {
      if (e.pointerId === pointer) {
        clearPointer();
        changed();
      }
    }, options);
  }
  surface.addEventListener('contextmenu', e => e.preventDefault(), options);
  crown.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    request();
  }, options);
  // A focused native button fires a new click on every Enter repeat,
  // even when one uninterrupted hold spans an entire recharge.
  crown.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.repeat) e.preventDefault();
  }, options);
  crown.addEventListener('click', e => { if (!e.detail) request(); }, options);
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.defaultPrevented) return;
    if (e.code === 'Escape') {
      if (!e.repeat) onMenu();
      return;
    }
    if (!playing() || (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable=true]'))) return;
    if (e.code === 'Space') {
      if (e.target instanceof HTMLButtonElement && e.target !== crown && e.target.matches(':focus-visible')) return;
      e.preventDefault();
      if (!e.repeat && !spaceDown) {
        spaceDown = true;
        request();
      }
    } else if (codes.has(e.code)) {
      e.preventDefault();
      if (!e.repeat && !keys.has(e.code)) {
        keys.add(e.code);
        surface.focus({ preventScroll: true });
        changed();
      }
    }
  }, options);
  window.addEventListener('keyup', e => {
    if (e.code === 'Space') spaceDown = false;
    if (keys.delete(e.code)) changed();
  }, options);
  window.addEventListener('blur', reset, options);
  window.addEventListener('pagehide', suspend, options);
  document.addEventListener('freeze', suspend, options);
  document.addEventListener('resume', reset, options);
  window.addEventListener('pageshow', reset, options);
  document.addEventListener('visibilitychange', () => document.hidden ? suspend() : reset(), options);
  return {
    reset,
    request,
    get changedAt() { return lastChanged; },
    sample(consume = true): Control {
      const dir = keys.size ? axis(keys) : joystick;
      const frame = { ...dir, flip };
      if (consume) flip = false;
      return frame;
    },
    close() {
      abort.abort();
      clearPointer();
    },
  };
}
export type Input = ReturnType<typeof bindInput>;
