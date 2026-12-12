import type { Shot } from './engine';
import { build } from './engine';
import { soundtrack } from './audio';
import { advance, clamp, createRace, initialDrive, rank, stormAt } from './race';
import type { Effect } from './race';
import { read, write, decode, slot } from './save';

export const swatches = ['#ff3013', '#009dff', '#ffe810', '#8c31eb', '#edf7fc'];
export type Panel = 'menu' | 'help' | 'loading' | 'paused' | 'error' | 'start' | 'race' | 'result';
export function driver() {
  let race = createRace(),
    saved = decode(read(slot));
  let best = Number(read('iva.tidebreak.best.1')) || 0;
  let language = read('iva.portal.language') === 'en' ? 'en' : 'ru';
  let color = Math.trunc(clamp(Number(read('iva.tidebreak.color')) || 0, 0, swatches.length - 1));
  let sound = read('iva.tidebreak.sound') !== '0',
    audio: ReturnType<typeof soundtrack> | undefined;
  let engine: Awaited<ReturnType<typeof build>> | undefined;
  let show = () => {};
  let panel: Panel = 'loading',
    live: Shot = 'garage',
    view = 0,
    angle = 0,
    count = 0,
    time = 0;
  let lastSave = 0,
    notice: Effect | 'go' | '' = '',
    until = 0,
    newBest = false;
  const keys = new Set<string>(),
    left = new Set<number>(),
    right = new Set<number>(),
    turbo = new Set<number>();
  let drag: { id: number; x: number; angle: number } | undefined;
  let rudder: { id: number; x: number; start: number } | undefined;
  const drive = initialDrive();
  function snapshot() {
    const boat = race.racers[0];
    return {
      panel,
      lang: language,
      sound,
      color,
      best,
      view,
      newBest,
      hasSave: !!saved,
      count: Math.ceil(count),
      notice: until > time ? notice : '',
      time: race.time,
      rank: rank(race),
      speed: Math.round(boat.speed * 3.6),
      distance: boat.s,
      positions: race.racers.map((p) => p.s),
      fuel: race.fuel,
      boost: race.boosting,
      weather: stormAt(boat.s),
      combo: race.chain,
      highest: race.combo,
      jumps: race.launches,
      gates: race.gates,
      air: race.air,
      force: drive.axis,
    };
  }
  function unlock() {
    if (!sound) return;
    try {
      audio ??= soundtrack();
      audio.play();
    } catch {
      sound = false;
    }
  }
  function cancel() {
    drive.axis = 0;
    drive.boost = false;
    drive.target = null;
    keys.clear();
    left.clear();
    right.clear();
    turbo.clear();
    drag = undefined;
    rudder = undefined;
  }
  function save() {
    if (live !== 'race' || race.racers[0].finished) return;
    write(slot, JSON.stringify(race));
    lastSave = race.time;
  }
  function pause() {
    if (panel !== 'race' && panel !== 'start') return;
    save();
    panel = 'paused';
    cancel();
    audio?.stop();
    show();
  }
  function resume() {
    cancel();
    panel = live === 'start' ? 'start' : 'race';
    unlock();
    show();
  }
  function start() {
    cancel();
    unlock();
    race = createRace();
    newBest = false;
    view = 0;
    count = 2.5;
    lastSave = until = 0;
    panel = live = 'start';
    saved = null;
    write(slot, null);
    audio?.cue('count');
    show();
  }
  function restore() {
    if (!saved) return;
    race = saved;
    saved = null;
    lastSave = race.time;
    until = 0;
    newBest = false;
    count = 0;
    live = 'race';
    resume();
  }
  function menu() {
    if (panel === 'paused') {
      if (live === 'race') {
        save();
        saved = race;
      }
    }
    cancel();
    audio?.stop();
    race = createRace();
    until = count = 0;
    panel = 'menu';
    live = 'garage';
    show();
  }
  function event(kind: Effect | 'go') {
    if (kind !== 'go') engine?.impact(kind);
    if (sound) audio?.cue(kind);
    if (kind === 'boost' || kind === 'splash') return;
    notice = kind;
    until = time + (kind === 'go' ? 0.69 : 1.04);
    if (kind === 'finish') {
      const end = race.racers[0].finished;
      if (!best || end < best) {
        newBest = true;
        best = end;
        write('iva.tidebreak.best.1', String(best));
      }
      saved = null;
      write(slot, null);
      cancel();
      panel = live = 'result';
    }
  }
  function changeView() {
    view = (view + 1) % 4;
    show();
  }
  function sync() {
    const L = left.size || keys.has('KeyA') || keys.has('ArrowLeft');
    const R = right.size || keys.has('KeyD') || keys.has('ArrowRight');
    drive.axis = Number(!!R) - Number(!!L);
    drive.boost =
      !!turbo.size || keys.has('Space') || keys.has('ShiftRight') || keys.has('ShiftLeft') || keys.has('ArrowUp');
  }
  function down(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return;
      if (panel === 'help') menu();
      else if (panel === 'paused') resume();
      else pause();
      return;
    }
    if (
      (e.code === 'Enter' || e.code === 'Space') &&
      !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement)
    ) {
      if (e.repeat && panel !== 'race' && panel !== 'start') return;
      if (panel === 'menu' || panel === 'result') {
        e.preventDefault();
        if (saved) restore();
        else start();
        return;
      }
      if (panel === 'paused') {
        e.preventDefault();
        resume();
        return;
      }
    }
    if (panel !== 'start' && panel !== 'race') return;
    if (e.code === 'KeyC' && !e.repeat) changeView();
    if (
      ['Space', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD', 'ShiftLeft', 'ShiftRight'].includes(e.code)
    ) {
      keys.add(e.code);
      sync();
      e.preventDefault();
    }
  }
  function up(e: KeyboardEvent) {
    keys.delete(e.code);
    sync();
  }
  function onPointer(e: PointerEvent) {
    if (e.target instanceof Element && e.target.closest('button,a')) return;
    if (panel === 'menu') {
      drag = { id: e.pointerId, x: e.clientX, angle };
    } else if ((panel === 'race' || panel === 'start') && !rudder) {
      rudder = { id: e.pointerId, x: e.clientX, start: race.racers[0].x };
    }
  }
  function move(e: PointerEvent) {
    if (drag?.id === e.pointerId) angle = drag.angle + ((e.clientX - drag.x) * 6.29) / innerWidth;
    if (rudder?.id === e.pointerId)
      drive.target = clamp(rudder.start + ((e.clientX - rudder.x) * 49) / innerWidth, -16.77, 16.77);
  }
  function release(e: PointerEvent) {
    if (drag?.id === e.pointerId) drag = undefined;
    if (rudder?.id === e.pointerId) {
      rudder = undefined;
      drive.target = null;
    }
    left.delete(e.pointerId);
    right.delete(e.pointerId);
    turbo.delete(e.pointerId);
    sync();
  }
  function listen(canvas: HTMLCanvasElement, publish: () => void) {
    let active = true,
      previous = 0,
      frameId = 0,
      shownAt = -1000;
    show = publish;
    const lost = (e: Event) => {
      e.preventDefault();
      save();
      audio?.stop();
      panel = 'error';
      show();
    };
    const hidden = () => {
      if (document.hidden) pause();
    };
    const render = (now: number) => {
      if (!active || !engine || panel === 'error') return;
      const dt = clamp((now - previous) / 1000, 0, 0.1);
      previous = now;
      if (panel !== 'paused' && !document.hidden) {
        time += dt;
        if (panel === 'start') {
          const n = Math.ceil(count);
          count = Math.max(0, count - dt);
          if (!count) {
            panel = live = 'race';
            event('go');
          } else if (n !== Math.ceil(count) && sound) audio?.cue('count');
        } else if (panel === 'race') {
          advance(race, dt, drive, event);
          if (race.time - lastSave > 0.83) save();
        }
        if (sound) audio?.update(race, panel === 'race' || panel === 'start');
        engine.frame(race, { shot: live, view, angle, countdown: count, t: time, dt });
        if (live !== 'garage' && now - shownAt >= 40) {
          show();
          shownAt = now;
        }
      }
      frameId = requestAnimationFrame(render);
    };
    frameId = requestAnimationFrame(async () => {
      try {
        const ctx = await build(canvas);
        if (!active) {
          ctx.dispose();
          return;
        }
        engine = ctx;
        engine.paint(swatches[color]);
        previous = performance.now();
        panel = 'menu';
        render(previous);
        show();
      } catch (e) {
        if (active) {
          console.error(e);
          panel = 'error';
          show();
        }
      }
    });
    const listeners = new AbortController();
    const opts = { signal: listeners.signal };
    window.addEventListener('keydown', down, opts);
    window.addEventListener('keyup', up, opts);
    window.addEventListener('pointerdown', onPointer, opts);
    window.addEventListener('pointermove', move, opts);
    window.addEventListener('pointerup', release, opts);
    window.addEventListener('pointercancel', release, opts);
    window.addEventListener('blur', pause, opts);
    window.addEventListener('pagehide', pause, opts);
    document.addEventListener('visibilitychange', hidden, opts);
    canvas.addEventListener('webglcontextlost', lost, opts);
    return () => {
      active = false;
      cancelAnimationFrame(frameId);
      listeners.abort();
      audio?.dispose();
      engine?.dispose();
      audio = engine = undefined;
      show = () => {};
    };
  }
  return {
    listen,
    snapshot,
    pause,
    resume,
    menu,
    start,
    restore,
    changeView,
    hold: (dir: 'left' | 'right' | 'boost', id: number) => {
      (dir === 'left' ? left : dir === 'right' ? right : turbo).add(id);
      sync();
    },
    help: () => {
      panel = 'help';
      show();
    },
    paint: (n: number) => {
      color = n;
      engine?.paint(swatches[n]);
      write('iva.tidebreak.color', String(n));
      show();
    },
    toggle: () => {
      sound = !sound;
      if (!sound) audio?.stop();
      else if (panel !== 'paused') unlock();
      write('iva.tidebreak.sound', sound ? '1' : '0');
      show();
    },
    locale: () => {
      language = language === 'ru' ? 'en' : 'ru';
      write('iva.portal.language', language);
      show();
    },
  };
}
