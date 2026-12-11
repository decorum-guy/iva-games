import type { KnockControlInput, SceneAction, SceneSettings } from './sceneTypes';

export interface ControlCallbacks {
  beforeAction?(input: KnockControlInput): void;
  action(action: SceneAction, down: boolean): void;
  pointerLock(locked: boolean): void;
  pointerLockUnavailable?(): void;
  gesture(): void;
}

const editable = (target: EventTarget | null): boolean => target instanceof HTMLElement &&
  (!!target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]'));

/** One input owner; blur and menu transitions always release every held control. */
export class FirstPersonControls {
  private keys = new Set<string>();
  private touchX = 0;
  private touchZ = 0;
  private touchRun = false;
  private touchQuiet = false;
  private touchInteract = false;
  private freeLook = false;
  private active = false;
  private destroyed = false;
  yaw = 0;
  pitch = 0;

  constructor(private canvas: HTMLCanvasElement, private settings: () => SceneSettings, private callbacks: ControlCallbacks) {
    canvas.addEventListener('pointerdown', this.pointerDown);
    canvas.addEventListener('contextmenu', this.contextMenu);
    window.addEventListener('mousemove', this.mouseMove);
    window.addEventListener('keydown', this.keyDown);
    window.addEventListener('keyup', this.keyUp);
    window.addEventListener('blur', this.blur);
    document.addEventListener('visibilitychange', this.visibility);
    document.addEventListener('pointerlockchange', this.lockChanged);
    document.addEventListener('pointerlockerror', this.lockError);
  }

  setActive(active: boolean): void {
    if (this.active === active) return;
    this.active = active;
    if (!active) this.release();
    else this.canvas.dataset.lookMode = document.pointerLockElement === this.canvas ? 'captured' : this.freeLook || !this.settings().pointerLock ? 'free' : 'awaiting-gesture';
  }

  setLook(yaw: number, pitch: number): void {
    this.yaw = Number.isFinite(yaw) ? yaw : 0;
    this.pitch = Math.max(-1.34, Math.min(1.34, Number.isFinite(pitch) ? pitch : 0));
  }

  look(dx: number, dy: number): void {
    if (!this.active || !Number.isFinite(dx) || !Number.isFinite(dy)) return;
    const scale = 0.0022 * Math.max(0.2, Math.min(3, this.settings().sensitivity));
    this.yaw -= dx * scale;
    this.pitch = Math.max(-1.34, Math.min(1.34, this.pitch - dy * scale));
  }

  move(x: number, forward: number): void {
    this.touchX = Number.isFinite(x) ? Math.max(-1, Math.min(1, x)) : 0;
    this.touchZ = Number.isFinite(forward) ? Math.max(-1, Math.min(1, forward)) : 0;
  }

  setRun(value: boolean): void { this.touchRun = value; }
  setQuiet(value: boolean): void { this.touchQuiet = value; }
  setInteract(value: boolean): void {
    if (this.touchInteract === value) return;
    this.touchInteract = value;
    if (value) this.callbacks.gesture();
    if (this.active) this.emitAction('interact', value);
  }

  input(): KnockControlInput {
    const enabled = this.active && !document.hidden;
    const x = enabled ? (Number(this.keys.has('KeyD') || this.keys.has('ArrowRight')) - Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft')) + this.touchX) : 0;
    const z = enabled ? (Number(this.keys.has('KeyW') || this.keys.has('ArrowUp')) - Number(this.keys.has('KeyS') || this.keys.has('ArrowDown')) + this.touchZ) : 0;
    const magnitude = Math.max(1, Math.hypot(x, z));
    return {
      moveX: x / magnitude, moveZ: z / magnitude,
      yaw: this.yaw, pitch: this.pitch,
      run: enabled && (this.touchRun || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')),
      quiet: enabled && (this.touchQuiet || this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.keys.has('KeyC')),
      interact: enabled && (this.touchInteract || this.keys.has('KeyE')),
    };
  }

  private emitAction(action: SceneAction, down: boolean): void {
    this.callbacks.beforeAction?.(this.input());
    this.callbacks.action(action, down);
  }

  request(): void {
    if (this.destroyed) return;
    this.callbacks.gesture();
    this.canvas.focus({ preventScroll: true });
    this.freeLook = !this.settings().pointerLock;
    this.canvas.dataset.pointerError = '';
    this.canvas.dataset.lookMode = document.pointerLockElement === this.canvas ? 'captured' : this.freeLook ? 'free' : 'requesting';
    if (this.settings().pointerLock && document.pointerLockElement !== this.canvas) {
      if (!matchMedia('(pointer:fine)').matches || typeof this.canvas.requestPointerLock !== 'function') { this.lockError(); return; }
      try {
        const pending = this.canvas.requestPointerLock();
        if (pending) pending.catch(this.lockError);
      } catch (reason) { this.lockError(reason); }
    }
  }

  release(): void {
    const handHeld = this.keys.has('KeyE') || this.touchInteract;
    this.keys.clear();
    this.touchX = this.touchZ = 0;
    this.touchRun = this.touchQuiet = this.touchInteract = false;
    this.freeLook = false;
    this.canvas.dataset.lookMode = 'inactive';
    if (handHeld) this.emitAction('interact', false);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  destroy(): void {
    this.destroyed = true;
    this.release();
    this.canvas.removeEventListener('pointerdown', this.pointerDown);
    this.canvas.removeEventListener('contextmenu', this.contextMenu);
    window.removeEventListener('mousemove', this.mouseMove);
    window.removeEventListener('keydown', this.keyDown);
    window.removeEventListener('keyup', this.keyUp);
    window.removeEventListener('blur', this.blur);
    document.removeEventListener('visibilitychange', this.visibility);
    document.removeEventListener('pointerlockchange', this.lockChanged);
    document.removeEventListener('pointerlockerror', this.lockError);
  }

  private contextMenu = (event: Event): void => event.preventDefault();
  private pointerDown = (event: PointerEvent): void => {
    if (!this.active || event.pointerType === 'touch') return;
    if (event.button === 1) {
      event.preventDefault(); this.emitAction('mark', true); return;
    }
    if (event.button !== 0) return;
    this.request();
  };
  private mouseMove = (event: MouseEvent): void => {
    if (!this.active || document.hidden) return;
    const locked = document.pointerLockElement === this.canvas;
    // A browser which declines capture still permits button-free look over the
    // canvas. Menu controls never turn the player; the next entry retries capture.
    if (!locked && event.target instanceof HTMLElement && event.target !== this.canvas) return;
    if (locked || this.freeLook || !this.settings().pointerLock) this.look(event.movementX, event.movementY);
  };
  private keyDown = (event: KeyboardEvent): void => {
    if (!this.active || editable(event.target) || event.metaKey || event.altKey) return;
    const actions: Record<string, SceneAction> = { KeyE: 'interact', KeyQ: 'knock', KeyF: 'timer', KeyG: 'mark', KeyM: 'map', Escape: 'pause' };
    if (!event.repeat && (event.code in actions || /^(Key[WASDC]|Arrow|Shift|Control)/.test(event.code))) this.callbacks.gesture();
    if (event.code in actions) {
      if (!event.repeat) this.emitAction(actions[event.code], true);
      event.preventDefault();
    }
    if (/^(Key[WASDC]|Arrow|Shift|Control)/.test(event.code)) event.preventDefault();
    this.keys.add(event.code);
  };
  private keyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
    if (event.code === 'KeyE') this.emitAction('interact', false);
  };
  private blur = (): void => { this.release(); this.callbacks.pointerLock(false); };
  private visibility = (): void => { if (document.hidden) this.blur(); };
  private lockChanged = (): void => {
    const locked = document.pointerLockElement === this.canvas;
    if (!locked) this.release(); else { this.freeLook = false; this.canvas.dataset.lookMode = 'captured'; }
    this.callbacks.pointerLock(locked);
  };
  private lockError = (reason?: unknown): void => {
    if (this.destroyed) return;
    this.freeLook = true;
    this.canvas.dataset.lookMode = 'free';
    if (reason instanceof Error) this.canvas.dataset.pointerError = `${reason.name}: ${reason.message}`;
    else if (!this.canvas.dataset.pointerError) this.canvas.dataset.pointerError = 'pointerlockerror';
    this.callbacks.pointerLockUnavailable?.();
  };
}
