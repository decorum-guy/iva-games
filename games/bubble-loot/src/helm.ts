import { normalize } from './swimmer';
import type { Order, Target } from './voyage';
import type { Point } from './contact';

export type Button = 'fish' | 'stroke' | 'ping';
type Handlers = {
  flip: () => void; mute: () => void; sound: () => void; changed: () => void;
  focus: () => Target | undefined; pick: (p: Point) => Target | undefined;
  hidden: (value: boolean) => void; playing: () => boolean; canAct?: () => boolean;
};
type Pad = { finger: number; home: Point; tip: Point; moved: boolean; mark?: Target };
const walking = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyA', 'KeyS', 'KeyD', 'KeyW'];
const keys: Record<string, Button> = { Space: 'fish', ShiftLeft: 'stroke', ShiftRight: 'stroke', KeyE: 'ping' };

export class Helm {
  private keys = new Set<string>();
  private queue: Order[] = [];
  private options = new AbortController();
  private handlers: Handlers;
  pad?: Pad;
  touched = false;

  constructor(area: HTMLElement, handlers: Handlers) {
    this.handlers = handlers;
    const { signal } = this.options;
    window.addEventListener('keydown', e => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target as Element)?.closest?.('input,textarea,select,[contenteditable=true]')) return;
      if (e.code === 'Escape' || e.code === 'KeyM') {
        if (!e.repeat) (e.code === 'Escape' ? handlers.flip : handlers.mute)();
        e.preventDefault(); return;
      }
      if (!handlers.playing()) return;
      if (!walking.includes(e.code) && !keys[e.code]) return;
      // Keyboard focus in the HUD belongs to the buttons. In particular,
      // reverse Tab starts with Shift and must not spend a swimmer's stroke.
      if (e.target instanceof HTMLButtonElement) {
        if (e.code === 'Space' || keys[e.code] === 'stroke') return;
        area.focus({ preventScroll: true });
      }
      e.preventDefault();
      if (e.repeat || this.keys.has(e.code)) return;
      this.keys.add(e.code);
      if (keys[e.code]) this.press(keys[e.code]);
      else { handlers.changed(); handlers.sound(); }
    }, { signal });
    window.addEventListener('keyup', e => {
      if (this.keys.delete(e.code) && handlers.playing()) handlers.changed();
    }, { signal });
    window.addEventListener('blur', () => this.reset(), { signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.reset();
      handlers.hidden(document.hidden);
    }, { signal });
    const pos = (e: PointerEvent) => {
      const r = area.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    area.addEventListener('pointerdown', e => {
      if (!handlers.playing() || e.button !== 0 || this.pad) return;
      e.preventDefault();
      this.touched ||= e.pointerType === 'touch';
      area.focus({ preventScroll: true });
      handlers.sound();
      const p = pos(e);
      this.pad = { finger: e.pointerId, home: p, tip: p, moved: false, mark: handlers.pick(p) };
      area.setPointerCapture(e.pointerId);
    }, { signal });
    area.addEventListener('pointermove', e => {
      const pad = this.pad;
      if (!pad || e.pointerId !== pad.finger) return;
      pad.tip = pos(e);
      pad.moved ||= Math.hypot(pad.tip.x - pad.home.x, pad.tip.y - pad.home.y) > 7;
      if (pad.moved) handlers.changed();
    }, { signal });
    const release = (e: PointerEvent) => {
      const pad = this.pad;
      if (!pad || pad.finger !== e.pointerId) return;
      this.pad = undefined;
      if (!pad.moved && e.type === 'pointerup' && handlers.playing()) this.press('ping', pad.mark);
      else handlers.changed();
    };
    area.addEventListener('pointerup', release, { signal });
    area.addEventListener('pointercancel', release, { signal });
    area.addEventListener('lostpointercapture', release, { signal });
    area.addEventListener('contextmenu', e => e.preventDefault(), { signal });
  }

  get axis() {
    const k = this.keys;
    const hit = (a: string, b: string) => Number(k.has(a) || k.has(b));
    let x = hit('KeyD', 'ArrowRight') - hit('KeyA', 'ArrowLeft');
    let y = hit('KeyW', 'ArrowUp') - hit('KeyS', 'ArrowDown');
    const p = this.pad;
    if (p?.moved) {
      x += (p.tip.x - p.home.x) / 39;
      y -= (p.tip.y - p.home.y) / 39;
    }
    return normalize(x, y);
  }

  press(key: Button, mark?: Target) {
    if (!this.handlers.playing() || this.handlers.canAct?.() === false || this.queue.length >= 12) return;
    const o: Order = this.axis;
    if (key === 'fish') { o.fish = true; o.aim = this.handlers.focus(); }
    else if (key === 'ping') o.ping = mark ?? true;
    else o.stroke = true;
    this.queue.push(o);
    this.handlers.changed();
    this.handlers.sound();
  }
  read(): Order { return this.queue.shift() ?? this.axis; }
  get pending() { return this.queue.length; }
  reset() {
    this.keys.clear(); this.pad = undefined; this.queue = [];
    this.handlers.changed();
  }
  close() {
    this.options.abort();
    this.keys.clear(); this.pad = undefined; this.queue = [];
  }
}
