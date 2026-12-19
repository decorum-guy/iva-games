import {
  type Mine,
  create,
  snapshot,
  command,
  step,
  END,
  HZ,
  W,
  cell,
  X,
  Y,
  air,
  soil,
  basalt,
  gold,
  copper,
  diamond,
  heart,
  type Command,
  type Tool,
  type Pilot,
} from './mine';
import { makeView, type View } from './scene';
import { connect, type RoomLink } from './network';
import { chart, overlay } from './hud';
import { sound } from './audio';
export type Panel =
  'menu' | 'setup' | 'play' | 'pause' | 'map' | 'shop' | 'scores' | 'result' | 'help' | 'lessonEnd' | 'error';
const saveKey = 'iva.gold-vein.v1';
function restore() {
  try {
    const m = JSON.parse(localStorage.getItem(saveKey) ?? 'null') as Mine | null;
    if (m && m.rigs?.length && m.tiles.length === 76 * 48 && m.tick < END && m.seen.length === m.rigs.length)
      return m;
  } catch {
    return;
  }
}
function cavern() {
  const m = create(1442, [{ name: '' }]),
    p = m.rigs[0];
  p.pos += W * 8;
  p.face = 1;
  for (let a = -6; a <= 6; a++)
    for (let b = -3; b <= 3; b++) m.tiles[p.pos + a + b * W] = b >= 1 ? basalt : soil;
  for (let a = -5; a <= 0; a++) for (let b = -1; b <= 0; b++) m.tiles[p.pos + a + b * W] = air;
  m.tiles[p.pos + 1] = gold;
  m.tiles[p.pos + 2 - W] = gold;
  m.tiles[p.pos + W + 2] = copper;
  m.tiles[p.pos - W * 2 - 2] = diamond;
  m.tiles[p.pos - 3 + W * 2] = heart;
  m.braces[p.pos - 1] = 0;
  return m;
}
export class Session {
  panel: Panel = 'menu';
  paused = false;
  lesson = -1;
  retry = false;
  me = 0;
  world = cavern();
  view = this.world;
  saved = restore();
  saveWarning = false;
  tool: Tool | null = null;
  hover = -1;
  status = '';
  on = true;
  ready = false;
  zoom = 1;
  lang: 'ru' | 'en' = 'ru';
  link?: RoomLink;
  renderer?: View;
  audio = sound();
  feed?: ReturnType<typeof connect>;
  redraw = () => {};
  private pressed: string[] = [];
  private directionAt = -1;
  private time = 0;
  private frame = 0;
  private prevTick = -1;
  private lastSave = 0;
  get p() {
    return this.view.rigs[this.me];
  }
  get intro() {
    return this.panel === 'menu' || this.panel === 'setup' || this.panel === 'error';
  }
  get tutorial() {
    return this.lesson >= 0;
  }
  get focus() {
    const p = this.p;
    if (
      this.lesson === 0 ||
      (!this.tutorial &&
        !p.score &&
        !p.ore.length &&
        p.pos === p.base &&
        this.view.tiles[p.base + W] === copper)
    )
      return p.base + W;
    if (this.lesson === 1) return p.base;
    if (this.lesson === 4) return p.base + W + 1;
    return -1;
  }
  get active() {
    return this.panel === 'play' && !this.status;
  }
  persist() {
    if (this.link || this.tutorial || this.intro || this.world.tick >= END) return;
    this.saved = this.world;
    try {
      localStorage.setItem(saveKey, JSON.stringify(this.world));
      this.saveWarning = false;
    } catch {
      this.saveWarning = true;
    }
  }
  choose(panel: Panel) {
    this.pressed = [];
    this.direction = '';
    this.hover = -1;
    this.panel = panel;
    this.tool = null;
    this.retry = false;
    this.paused = !this.link && panel !== 'play';
    if (panel === 'pause') this.persist();
    this.redraw();
  }
  start(level?: Pilot['bot'], count = 1, lesson = false) {
    this.audio.start();
    this.world =
      level || lesson
        ? create(lesson ? 16 : crypto.getRandomValues(new Uint32Array(1))[0], [
            { name: this.lang === 'ru' ? 'Вы' : 'You' },
            ...Array.from({ length: lesson ? 0 : count }, (_, i) => ({
              bot: level,
              name: ['Atlas', 'Boreas', 'Caldera', 'Delta', 'Echo'][i],
            })),
          ])
        : this.saved!;
    this.lesson = lesson ? 0 : -1;
    this.me = 0;
    this.zoom = 1;
    this.view = snapshot(this.world, 0);
    this.prevTick = -1;
    this.choose('play');
    this.persist();
  }
  menu() {
    this.persist();
    this.lesson = -1;
    this.world = this.view = cavern();
    this.zoom = 1;
    this.me = 0;
    this.choose('menu');
  }
  toggleSound() {
    this.on = !this.on;
    this.audio.toggle(this.on);
    this.redraw();
  }
  action(act: Command['act'], at = 0) {
    if (this.status || this.world.tick >= END || this.intro) return;
    this.audio.start();
    if (this.tutorial) {
      const ok = [
        act === 'go' && at === this.focus,
        act === 'home' || (act === 'go' && at === this.p.base),
        act === 'buy',
        act === 'scan',
        act === 'go' && at === this.focus,
        act === 'home' || (act === 'go' && at === this.p.base),
      ][this.lesson];
      if (!ok) {
        this.retry = true;
        this.redraw();
        return;
      }
      this.retry = false;
    }
    if (this.link) this.feed?.send({ act, at });
    else {
      command(this.world, this.world.rigs[0], { act, at });
      this.view = snapshot(this.world, 0);
      if (act === 'buy' && this.lesson === 2 && this.p.gear[at] > 0) {
        this.lesson = 3;
        this.choose('play');
      }
      if (act === 'scan' && this.lesson === 3) this.lesson = 4;
    }
    this.tool = null;
    this.redraw();
  }
  use(t: Tool) {
    if (this.p.cool[t] > this.world.tick) return;
    if (this.tutorial && t !== 'scan') {
      this.retry = true;
      this.redraw();
      return;
    }
    if (t === 'scan' || t === 'brace') this.action(t);
    else {
      this.tool = this.tool === t ? null : t;
      this.redraw();
    }
  }
  target(i: number) {
    if (i < W || !this.active) return;
    this.action(this.tool ?? 'go', i);
  }
  pick(x: number, y: number) {
    return this.renderer?.pick(x, y) ?? -1;
  }
  direction = '';
  private steer(interrupt = false) {
    const key = this.pressed.at(-1);
    if (
      !key ||
      !this.active ||
      (!interrupt && (this.p.next >= 0 || this.p.path.length)) ||
      this.directionAt === this.p.pos
    )
      return;
    const d = arrows[key],
      at = cell(X(this.p.pos) + d[0], Y(this.p.pos) + d[1]);
    if (at < W) return;
    this.directionAt = this.p.pos;
    this.target(at);
  }
  private advance() {
    // A teaching turn advances only while drilling. Waiting for the next tap
    // cannot run down the shift or affect the player’s separate save.
    if (this.tutorial && !this.world.rigs[0].path.length) return;
    step(this.world);
    const p = this.world.rigs[0];
    if (this.lesson === 0 && p.ore.length) this.lesson = 1;
    if (this.lesson === 1 && p.score) this.lesson = 2;
    if (this.lesson === 4 && p.ore.includes(gold)) this.lesson = 5;
    if (this.lesson === 5 && p.trips >= 2) this.choose('lessonEnd');
    this.view = snapshot(this.world, 0);
    if (
      this.world.tick - this.lastSave >= HZ * 3 ||
      this.world.tick < this.lastSave ||
      (p.notice === 'sold' && p.when === this.world.tick)
    ) {
      this.lastSave = this.world.tick;
      this.persist();
    }
  }
  mount(
    canvas: HTMLCanvasElement,
    labels: HTMLCanvasElement,
    map: () => HTMLCanvasElement | null,
    notify: () => void,
  ) {
    let closed = false;
    this.redraw = notify;
    if (this.link) {
      this.choose('play');
      this.status = 'loading';
      this.feed = connect(
        this.link,
        (m, i) => {
          this.world = this.view = m;
          this.me = i;
        },
        (s) => {
          this.status = s;
          notify();
        },
      );
    }
    const onBlur = () => {
      this.pressed = [];
      this.direction = '';
      this.directionAt = -1;
      if (!this.link && this.active) this.choose('pause');
    };
    const hide = () => {
      if (document.hidden) onBlur();
    };
    const showDirection = () => {
      const key = this.pressed.at(-1);
      const offsets = key && arrows[key];
      this.direction = offsets
        ? offsets[1] < 0
          ? 'W'
          : offsets[1] > 0
            ? 'S'
            : offsets[0] < 0
              ? 'A'
              : 'D'
        : '';
      notify();
    };
    const release = (e: KeyboardEvent) => {
      if (!(e.code in arrows)) return;
      this.pressed = this.pressed.filter((k) => k !== e.code);
      showDirection();
      this.directionAt = -1;
    };
    const press = (e: KeyboardEvent) => {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.repeat ||
        this.intro ||
        ['result', 'lessonEnd'].includes(this.panel)
      )
        return;
      if (e.code === 'Escape') {
        if (this.tool) {
          this.tool = null;
          notify();
        } else this.choose(this.panel === 'play' ? 'pause' : 'play');
        return;
      }
      if (!this.active) return;
      if (e.code in arrows) {
        e.preventDefault();
        this.pressed.push(e.code);
        this.directionAt = -1;
        this.tool = null;
        showDirection();
        this.steer(true);
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        this.action('home');
      }
      if (e.code === 'KeyX') this.action('stop');
      if (e.code === 'KeyM' && !this.tutorial) this.choose('map');
      if (e.code === 'KeyU' && (!this.tutorial || this.lesson === 2)) this.choose('shop');
      const key: Record<string, Tool> = {
        KeyE: 'scan',
        KeyB: 'blast',
        KeyG: 'grab',
        KeyF: 'brace',
        KeyR: 'pump',
      };
      if (key[e.code]) this.use(key[e.code]);
    };
    window.addEventListener('keydown', press);
    window.addEventListener('keyup', release);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pagehide', onBlur);
    document.addEventListener('visibilitychange', hide);
    let paintedMap: HTMLCanvasElement | null = null;
    let last = performance.now(),
      acc = 0,
      painted = 0;
    const frame = (now: number) => {
      if (closed) return;
      const dt = Math.max(0, Math.min(0.2, (now - last) / 1000));
      last = now;
      if (!this.paused) this.time += dt;
      if (!this.link && this.ready && this.active) {
        acc += dt;
        while (acc >= 1 / HZ) {
          this.advance();
          acc -= 1 / HZ;
        }
      }
      if (!this.intro && !this.tutorial && this.world.tick >= END && this.panel !== 'result') {
        if (!this.link) {
          this.saved = undefined;
          try {
            localStorage.removeItem(saveKey);
          } catch {
            this.saveWarning = true;
          }
        }
        this.choose('result');
      }
      this.steer();
      if (
        this.renderer &&
        (!this.paused || this.intro || this.prevTick !== this.world.tick || now - painted > 85)
      ) {
        this.renderer.draw(this.view, this.me, this.time, dt, this.intro, this.zoom);
        if (!this.intro && !this.status)
          overlay(
            labels,
            this.renderer,
            this.view,
            this.me,
            this.hover,
            this.focus,
            this.lang === 'ru',
            this.time,
          );
        else labels.getContext('2d')?.clearRect(0, 0, labels.width, labels.height);
      }
      const mini = map();
      if (mini !== paintedMap || now - painted > 85 || this.prevTick !== this.world.tick) {
        paintedMap = mini;
        if (mini) chart(mini, this.view, this.me);
        if (!this.intro && this.prevTick !== this.world.tick) {
          this.audio.update(this.view, this.me, this.paused || !!this.status || this.panel === 'result');
          notify();
        } else if (this.paused || this.intro) this.audio.update(this.view, this.me, true);
        painted = now;
        this.prevTick = this.world.tick;
      }
      this.frame = requestAnimationFrame(frame);
    };
    void Promise.resolve()
      .then(async () => {
        if (closed) return;
        const v = await makeView(canvas);
        if (closed) {
          v.dispose();
          return;
        }
        this.renderer = v;
        this.ready = true;
        notify();
        this.frame = requestAnimationFrame(frame);
      })
      .catch((e) => {
        console.error(e);
        this.choose('error');
      });
    return () => {
      closed = true;
      this.persist();
      this.feed?.stop();
      cancelAnimationFrame(this.frame);
      this.audio.close();
      this.renderer?.dispose();
      window.removeEventListener('keydown', press);
      window.removeEventListener('keyup', release);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pagehide', onBlur);
      document.removeEventListener('visibilitychange', hide);
    };
  }
}
const arrows: Record<string, number[]> = {
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};
