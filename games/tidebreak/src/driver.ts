import { powers } from './powers';
import { link } from './network';
import { finishes, paints, order, type Connection } from './online';
import type { Shot } from './engine';
import { build } from './engine';
import { soundtrack } from './audio';
import { advance, clamp, createRace, initialDrive, rank, stormAt, courses, hulls } from './race';
import type { Effect } from './race';
import { read, write, decode, slot } from './save';

export const swatches = finishes.slice(0, 5);
export type Panel =
  'menu' | 'collection' | 'help' | 'loading' | 'paused' | 'error' | 'start' | 'race' | 'pass' | 'result';
export function driver(connection?: Connection) {
  let preview = false,
    pending = false;
  let net: ReturnType<typeof link> | undefined;
  let serial = 0,
    received = false;
  let saved = connection ? null : decode(read(slot));
  const index = (key: string, total: number) =>
    Math.trunc(clamp(Number(read('iva.tidebreak.' + key)) || 0, 0, total - 1));
  let race = createRace(
    saved?.track ?? index('track', courses.length),
    saved?.hull ?? index('hull', hulls.length),
  );
  const bestKey = () => 'iva.tidebreak.grandprix.best.' + race.track + '.' + race.hull;
  const record = () => Number(read(bestKey())) || 0;
  let best = record(),
    pass = 0;
  const colorKey = () => (race.hull === 0 ? 'iva.tidebreak.color' : 'iva.tidebreak.color.' + race.hull);
  const selectedColor = () =>
    Math.trunc(clamp(Number(read(colorKey()) ?? [0, 1, 2, 3, 4, 0][race.hull]) || 0, 0, swatches.length - 1));
  let language = (connection?.locale ?? read('iva.portal.language')) === 'en' ? 'en' : 'ru';
  let color = selectedColor();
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
  const mouse = new Map<number, string>();
  const keys = new Set<string>(),
    left = new Set<number>(),
    right = new Set<number>(),
    turbo = new Set<number>();
  let showcase = 0,
    spin = 0,
    tilt = 0;
  let drag: { id: number; x: number; angle: number; y: number; tilt: number } | undefined;
  let rudder: { id: number; x: number; start: number } | undefined;
  const drive = initialDrive();
  function snapshot() {
    const boat = race.racers[0];
    const standings = net?.current?.pilots.slice().sort(order);
    return {
      panel,
      showcase,
      network: net?.status,
      ready: net?.ready,
      online: net?.current,
      standings,
      lang: language,
      sound,
      color,
      best,
      view,
      newBest,
      hasSave: !!saved,
      same: saved?.track === race.track && saved?.hull === race.hull,
      savedTrack: saved?.track,
      savedHull: saved?.hull,
      track: race.track,
      hull: race.hull,
      surge: boat.surge > 0,
      gas: drive.throttle ?? 0,
      manual: drive.boost,
      count: Math.ceil(count),
      notice: until > time ? notice : '',
      time: boat.finished || race.time,
      rank: standings ? standings.findIndex((p) => p.seat === net?.current?.me) + 1 : rank(race),
      speed: Math.round(boat.speed * 3.6),
      distance: boat.s,
      power: { ...boat },
      splits: race.splits,
      positions: race.racers.map((p) => p.s),
      fuel: race.fuel,
      boost: race.boosting,
      weather: stormAt(boat.s, race.track),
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
    drive.use = 0;
    drive.axis = 0;
    drive.throttle = 0;
    drive.boost = false;
    drive.target = null;
    keys.clear();
    mouse.clear();
    left.clear();
    right.clear();
    turbo.clear();
    drag = undefined;
    rudder = undefined;
    net?.flush();
  }
  function save() {
    if (connection || preview || live !== 'race' || race.racers[0].finished) return;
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
  function selection() {
    best = record();
    color = selectedColor();
    engine?.paint(swatches[color]);
    write('iva.tidebreak.track', String(race.track));
    write('iva.tidebreak.hull', String(race.hull));
  }
  function cycle(kind: 'track' | 'hull', delta: number) {
    if (preview || pending || panel !== 'menu' || (net && (net.ready || kind === 'track'))) return;
    const { track, hull } = race;
    race =
      kind === 'track'
        ? createRace((track + courses.length + delta) % courses.length, hull)
        : createRace(track, (hull + hulls.length + delta) % hulls.length);
    if (net) net.select(race.hull);
    else selection();
    show();
  }
  function start() {
    if (preview) return;
    if (connection) {
      if (panel === 'menu' && net?.status === 'live') {
        unlock();
        net.confirm();
        show();
      }
      return;
    }
    cancel();
    if (panel === 'paused') {
      audio?.dispose();
      audio = undefined;
    }
    unlock();
    race = createRace(race.track, race.hull, Math.floor(Math.random() * 4294967296));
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
    selection();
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
    // A restart from the garage must not release a suspended tail
    // of the other location's echo into the new countdown.
    audio?.dispose();
    audio = undefined;
    race = createRace(race.track, race.hull);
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
    if (kind === 'finish' && !connection) {
      const end = race.racers[0].finished;
      if (!best || end < best) {
        newBest = true;
        best = end;
        write(bestKey(), String(best));
      }
      saved = null;
      write(slot, null);
      cancel();
      panel = live = 'pass';
      pass = 0.001;
    }
  }
  function changeView() {
    view = (view + 1) % 4;
    show();
  }
  function sync() {
    const held = (code: string) => keys.has(code) || Array.from(mouse.values()).includes(code);
    const L = left.size || held('KeyA') || keys.has('ArrowLeft');
    const R = right.size || held('KeyD') || keys.has('ArrowRight');
    drive.axis = Number(!!R) - Number(!!L);
    drive.throttle = Number(held('KeyW')) - Number(held('KeyS') || keys.has('ArrowDown'));
    drive.boost =
      !!turbo.size || keys.has('Space') || keys.has('ShiftRight') || held('ShiftLeft') || keys.has('ArrowUp');
    net?.flush();
  }
  function useItem() {
    const p = race.racers[0];
    if (panel === 'race' && p.item && !p.active) {
      drive.use = p.serial;
      net?.flush();
    }
  }
  function inspect(index: number) {
    if (connection || preview || pending || (panel !== 'menu' && panel !== 'collection')) return;
    panel = 'collection';
    showcase = (index + powers.length) % powers.length;
    tilt = spin = 0;
    drag = undefined;
    show();
  }
  function down(e: KeyboardEvent) {
    if (preview || pending || (e.target instanceof Element && e.target.closest('input,select,textarea')))
      return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (panel === 'collection') {
      if (e.code === 'Escape') {
        panel = 'menu';
        drag = undefined;
        show();
      }
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        e.preventDefault();
        if (!e.repeat) inspect(showcase + (e.code === 'ArrowLeft' ? -1 : 1));
      }
      return;
    }
    if (panel === 'menu' && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) {
      e.preventDefault();
      if (!e.repeat)
        cycle(
          e.code === 'ArrowUp' || e.code === 'ArrowDown' ? 'track' : 'hull',
          e.code === 'ArrowUp' || e.code === 'ArrowLeft' ? -1 : 1,
        );
      return;
    }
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
    if (e.code === 'KeyE' && !e.repeat) useItem();
    if (e.code === 'KeyC' && !e.repeat) changeView();
    if (
      [
        'KeyW',
        'KeyS',
        'ArrowDown',
        'Space',
        'ArrowUp',
        'ArrowLeft',
        'ArrowRight',
        'KeyA',
        'KeyD',
        'ShiftLeft',
        'ShiftRight',
      ].includes(e.code)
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
    if (e.target instanceof Element && e.target.closest('button,a,input,select,summary,.tb-online-grid'))
      return;
    if (panel === 'menu' || panel === 'collection') {
      drag = {
        id: e.pointerId,
        x: e.clientX,
        angle: panel === 'collection' ? spin : angle,
        y: e.clientY,
        tilt,
      };
    } else if ((panel === 'race' || panel === 'start') && !rudder) {
      rudder = { id: e.pointerId, x: e.clientX, start: race.racers[0].x };
    }
  }
  function move(e: PointerEvent) {
    if (drag?.id === e.pointerId) {
      if (panel === 'collection') {
        spin = drag.angle + ((e.clientX - drag.x) * 6.29) / Math.min(innerWidth, innerHeight);
        tilt = clamp(drag.tilt + ((e.clientY - drag.y) * 3) / innerHeight, -1.34, 1.34);
      } else angle = drag.angle + ((e.clientX - drag.x) * 6.29) / innerWidth;
    }
    if (rudder?.id === e.pointerId) {
      drive.target = clamp(rudder.start + ((e.clientX - rudder.x) * 49) / innerWidth, -16.77, 16.77);
      net?.flush();
    }
  }
  function release(e: PointerEvent) {
    if (drag?.id === e.pointerId) drag = undefined;
    if (rudder?.id === e.pointerId) {
      rudder = undefined;
      drive.target = null;
    }
    mouse.delete(e.pointerId);
    left.delete(e.pointerId);
    right.delete(e.pointerId);
    turbo.delete(e.pointerId);
    sync();
  }
  function syncOnline(dt: number) {
    const v = net?.current;
    if (!net || !v) return;
    if (!received) {
      received = true;
      serial = v.events.at(-1)?.id ?? 0;
      engine?.paint(v.race.racers[0].paint ?? paints[v.me]);
    }
    if (v.phase === 'garage') {
      race = { ...v.race, hull: net.hull };
      panel = 'menu';
      return;
    }
    if (live === 'result') return;
    if (live === 'pass') {
      pass += dt;
      if (pass >= 1.64) panel = live = 'result';
      return;
    }
    const before = live;
    race = net.sample(race, dt);
    if (v.phase === 'start') {
      const remaining = net.countdown;
      if (sound && remaining > 0 && Math.ceil(count) !== Math.ceil(remaining)) audio?.cue('count');
      count = remaining;
      panel = live = 'start';
      return;
    }
    count = 0;
    if (before === 'start') event('go');
    for (const e of v.events)
      if (e.id > serial) {
        event(e.kind);
        serial = e.id;
      }
    if (race.racers[0].finished || v.phase === 'result') {
      cancel();
      if (before === 'race' && race.racers[0].finished) {
        panel = live = 'pass';
        pass = 0.001;
      } else panel = live = 'result';
    } else panel = live = 'race';
  }
  function connect(next?: Connection) {
    if (connection?.matchId === next?.matchId) return;
    net?.close();
    cancel();
    received = preview = false;
    count = pass = until = serial = angle = 0;
    live = 'garage';
    if (engine) panel = 'menu';
    connection = next;
    net = engine && next ? link(next, drive, race.hull) : undefined;
    show();
  }
  function garage(track: number, hull: number, color: number) {
    preview = true;
    race = createRace(track, hull);
    race.racers[0].paint = finishes[color];
    engine?.paint(finishes[color]);
    show();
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
    const background = () => (connection ? cancel() : pause());
    const restored = () => {
      if (active && engine && connection && panel === 'error') {
        panel = 'menu';
        previous = performance.now();
        frameId = requestAnimationFrame(render);
      }
    };
    const hidden = () => {
      if (document.hidden) background();
    };
    const render = (now: number) => {
      if (!active || !engine || panel === 'error') return;
      const dt = clamp((now - previous) / 1000, 0, 0.1);
      previous = now;
      if (
        panel === 'paused' &&
        net?.current &&
        (net.current.phase === 'result' || net.current.race.racers[0].finished)
      )
        panel = 'race';
      if (panel !== 'paused' && !document.hidden) {
        time += dt;
        if (net) syncOnline(dt);
        else if (panel === 'start') {
          const n = Math.ceil(count);
          count = Math.max(0, count - dt);
          if (!count) {
            panel = live = 'race';
            event('go');
          } else if (n !== Math.ceil(count) && sound) audio?.cue('count');
        } else if (panel === 'pass') {
          pass += dt;
          if (pass >= 1.64) panel = live = 'result';
        } else if (panel === 'race') {
          advance(race, dt, drive, event);
          if (race.time - lastSave > 0.83) save();
        }
        if (sound) audio?.update(race, panel === 'race' || panel === 'start');
        if (panel === 'collection') engine.inspect(showcase, spin, tilt, time);
        else {
          engine.frame(race, {
            shot: live,
            view,
            angle,
            countdown: live === 'pass' ? pass : count,
            t: time,
            dt,
          });
        }
        if ((net || live !== 'garage') && now - shownAt >= 40) {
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
        engine.paint(race.racers[0].paint ?? swatches[color]);
        previous = performance.now();
        if (connection) net = link(connection, drive, race.hull);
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
    window.addEventListener('blur', background, opts);
    window.addEventListener('pagehide', background, opts);
    document.addEventListener('visibilitychange', hidden, opts);
    canvas.addEventListener('webglcontextlost', lost, opts);
    canvas.addEventListener('webglcontextrestored', restored, opts);
    return () => {
      active = false;
      cancelAnimationFrame(frameId);
      listeners.abort();
      net?.close();
      audio?.dispose();
      engine?.dispose();
      audio = engine = undefined;
      show = () => {};
    };
  }
  return {
    listen,
    inspect,
    closeCollection() {
      if (panel === 'collection') {
        panel = 'menu';
        drag = undefined;
        show();
      }
    },
    useItem,
    connect,
    setPending(value: boolean) {
      pending = value;
    },
    garage,
    unlock,
    snapshot,
    pause,
    resume,
    menu,
    start,
    restore,
    changeView,
    cycle,
    press(code: string, id: number) {
      if (panel !== 'race' && panel !== 'start') return;
      mouse.set(id, code);
      sync();
    },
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
      write(colorKey(), String(n));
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
