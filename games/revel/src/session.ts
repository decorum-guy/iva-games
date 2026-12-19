import {
  arrow,
  command,
  create,
  step,
  END,
  HZ,
  near,
  type State,
  type Pilot,
  type Command,
  type Bid,
} from './engine';
import { Scene } from './scene';
import { Orchestra } from './audio';
import { connect, type RoomLink } from './network';
type Panel =
  | 'menu'
  | 'play'
  | 'pause'
  | 'rules'
  | 'book'
  | 'market'
  | 'result'
  | 'complete'
  | 'reset'
  | 'settings'
  | 'ranks';
const KEY = 'iva.revel.solo.1';
const directions: Record<string, [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};
export class Session {
  lang: 'ru' | 'en' = 'ru';
  state = create(1, [{ name: 'Revel' }, { name: 'Iris' }], 'rivals');
  me = 0;
  panel: Panel = 'menu';
  parent: Panel = 'menu';
  link?: RoomLink;
  feed?: ReturnType<typeof connect>;
  status = '';
  audio = new Orchestra();
  scene?: Scene;
  fallback = false;
  tut = -1;
  retry = false;
  count = 2;
  level: NonNullable<Pilot['bot']> = 'easy';
  key = '';
  saved?: State;
  failed = false;
  map = false;
  close = false;
  draft?: Pick<Bid, 'site' | 'to' | 'price' | 'buy' | 'units' | 'swap'>;
  redraw = () => {};
  private arrowTick = -1;
  private frame = 0;
  get player() {
    return this.state.players[this.me];
  }
  get menu() {
    return (
      this.panel === 'menu' ||
      this.panel === 'settings' ||
      this.panel === 'reset' ||
      (this.panel === 'rules' && this.parent === 'menu')
    );
  }
  get active() {
    return (
      !this.status &&
      this.state.tick < END &&
      (!!this.link ||
        this.panel === 'play' ||
        this.panel === 'market' ||
        this.panel === 'book' ||
        this.panel === 'ranks')
    );
  }
  get view() {
    return this.menu ? 'menu' : this.map ? 'map' : this.close ? 'close' : 'play';
  }
  get focus() {
    return this.tut === 1 || this.tut === 2 ? 13 : this.player.target;
  }
  constructor(lang: 'ru' | 'en', link?: RoomLink) {
    this.lang = lang;
    this.link = link;
    if (link) {
      this.panel = 'play';
      this.status = 'join';
    } else {
      this.state.players[0].crowd = 36;
      this.state.players[0].gear = [2, 2, 2];
      try {
        const r = JSON.parse(localStorage.getItem(KEY) ?? 'null');
        if (
          r &&
          r.players?.[0]?.gear &&
          r.players.length <= 6 &&
          r.sites?.length === 25 &&
          r.tick < END &&
          r.tick >= 0 &&
          Array.isArray(r.bids)
        )
          this.saved = r;
      } catch {
        this.failed = true;
      }
    }
  }
  save() {
    if (this.link || this.tut >= 0 || this.menu) return;
    try {
      this.saved = this.state.tick < END ? structuredClone(this.state) : undefined;
      if (this.saved) localStorage.setItem(KEY, JSON.stringify(this.saved));
      else localStorage.removeItem(KEY);
      this.failed = false;
    } catch {
      this.failed = true;
    }
  }
  choose(panel: Panel) {
    if (panel === 'rules') this.parent = this.panel;
    this.key = '';
    this.panel = panel;
    if (panel === 'pause') this.save();
    if (panel === 'market') this.draft = undefined;
    this.redraw();
  }
  lobby() {
    this.save();
    this.tut = -1;
    this.map = false;
    this.state = create(1, [{ name: 'Revel' }, { name: 'Iris' }], 'rivals');
    this.player.crowd = 36;
    this.player.gear = [2, 2, 2];
    this.choose('menu');
  }
  start(mode: 'new' | 'continue' | 'learn') {
    if (this.link) return;
    if (mode === 'continue' && this.saved) {
      this.state = structuredClone(this.saved);
      this.level = this.state.players[1].bot ?? 'easy';
      this.count = this.state.players.length - 1;
    } else {
      const names = ['Vega', 'Céleste', 'Lupo', 'Sol', 'Mira'];
      const rivals: Pilot[] =
        mode === 'learn'
          ? [{ name: 'Vega' }]
          : names.slice(0, this.count).map((name) => ({ name, bot: this.level }));
      this.state = create(
        Math.floor(Math.random() * 2 ** 32),
        [{ name: this.lang === 'ru' ? 'Вы' : 'You' }, ...rivals],
        'rivals',
      );
    }
    this.close = false;
    this.tut = mode === 'learn' ? 0 : -1;
    this.retry = false;
    this.map = false;
    this.choose('play');
    this.save();
  }
  request(c: Command) {
    if (this.menu || this.status || this.state.tick >= END) return;
    const a = this.state,
      p = this.player;
    if (this.tut >= 0) {
      const valid =
        (this.tut === 0 && c.act === 'play') ||
        (this.tut === 1 && c.act === 'go' && c.at === 13) ||
        (this.tut === 2 && c.act === 'show' && near(p, 13) === 0) ||
        (this.tut === 3 && c.act === 'play' && p.ready <= a.tick);
      if (!valid) {
        this.retry = true;
        this.redraw();
        return;
      }
      this.retry = false;
    }
    if (this.feed) this.feed.send(c);
    else command(a, this.me, c);
    if (c.act === 'go') this.map = false;
    if (this.tut === 0) this.tut = 1;
    else if (this.tut === 1) this.tut = 2;
    else if (this.tut === 2) {
      const q = a.players[1];
      q.x = 3;
      q.y = 2.6;
      q.target = -1;
      q.crowd = 60;
      q.trail = Array.from({ length: 10 }, (_, i) => [3, 2.6 - (i + 1) * 0.1]);
      this.tut = 3;
    } else if (this.tut === 3 && p.stolen > 0) this.choose('complete');
    this.redraw();
  }
  point(x: number, y: number) {
    const at = this.scene?.pick(x, y) ?? -1;
    if (at >= 0) {
      if (this.tut === 0 && at === 12) this.request({ act: 'play' });
      else if (this.tut === 3 && at === 13) this.request({ act: 'play' });
      else if (this.tut < 0 && near(this.player, at) === 0) this.choose('book');
      else this.request({ act: 'go', at });
    } else if (this.tut >= 0) {
      this.retry = true;
      this.redraw();
    }
  }
  private drive() {
    const d = directions[this.key];
    if (!d) return;
    const at = arrow(this.player, ...d);
    this.arrowTick = this.state.tick;
    if (at !== this.player.target) this.request({ act: 'go', at });
  }
  mount(canvas: HTMLCanvasElement, redraw: () => void) {
    this.redraw = redraw;
    const init = () => {
      try {
        this.scene = new Scene(canvas);
        this.fallback = false;
      } catch {
        this.fallback = true;
      }
      this.redraw();
    };
    init();
    const lost = (e: Event) => {
      e.preventDefault();
      this.fallback = true;
      this.redraw();
    };
    const restore = () => {
      this.scene?.dispose();
      init();
    };
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', restore);
    if (this.link)
      this.feed = connect(
        this.link,
        (s, i) => {
          this.state = s;
          this.me = i;
          if (s.tick === END) this.choose('result');
          this.redraw();
        },
        (m) => {
          this.status = m;
          this.redraw();
        },
      );
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.altKey || e.ctrlKey || e.repeat || this.status) return;
      if (e.code === 'Escape') {
        if (this.panel === 'rules') this.choose(this.parent);
        else if (this.panel === 'play') this.choose('pause');
        else if (this.panel === 'settings' || this.panel === 'reset') this.choose('menu');
        else if (!['result', 'complete', 'menu'].includes(this.panel)) this.choose('play');
        return;
      }
      if (this.panel !== 'play') return;
      if (directions[e.code]) {
        e.preventDefault();
        this.key = e.code;
        this.drive();
        this.redraw();
        return;
      }
      const code = e.code;
      if (
        !['Space', 'ShiftLeft', 'ShiftRight', 'KeyE', 'KeyB', 'KeyM', 'KeyT', 'KeyP', 'KeyV'].includes(code)
      )
        return;
      e.preventDefault();
      if (code === 'Space') this.request({ act: 'play' });
      else if (code === 'KeyE') this.request({ act: 'show' });
      else if (code === 'KeyP') this.choose('pause');
      else if (code === 'KeyM') {
        this.map = !this.map;
        this.redraw();
      } else if (this.tut >= 0) {
        this.retry = true;
        this.redraw();
      } else if (code === 'KeyV') {
        this.close = this.map || !this.close;
        this.map = false;
        this.redraw();
      } else if (code === 'KeyT') this.choose('market');
      else if (code === 'KeyB') this.choose('book');
      else this.request({ act: 'dash' });
    };
    const up = (e: KeyboardEvent) => {
      if (this.key === e.code) {
        this.key = '';
        this.redraw();
      }
    };
    const suspend = () => {
      this.key = '';
      if (!this.link && this.active) this.choose('pause');
      this.save();
    };
    let last = performance.now(),
      delta = 0;
    const run = (time: number) => {
      let changed = false;
      if (!this.link && this.active) {
        delta += Math.min(500, Math.max(0, time - last));
        while (delta >= 1000 / HZ && this.state.tick < END) {
          delta -= 1000 / HZ;
          step(this.state);
          changed = true;
          if (this.tut >= 0 && this.state.tick >= END - 1) {
            this.player.ready = 0;
            this.state.tick = 0;
          }
          if (this.state.tick === END) this.choose('result');
          if (this.state.tick % (HZ * 5) === 0 || this.state.tick === END) this.save();
        }
      }
      last = time;
      if (
        this.key &&
        this.state.tick - this.arrowTick > 3 &&
        this.player.target >= 0 &&
        near(this.player, this.player.target) === 0
      )
        this.drive();
      if (changed) this.redraw();
      this.audio.update(this.state, this.player, this.active && !this.status);
      if (!this.fallback) this.scene?.draw(this.state, this.me, time, this.view, this.focus);
      this.frame = requestAnimationFrame(run);
    };
    this.frame = requestAnimationFrame(run);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', suspend);
    window.addEventListener('pagehide', suspend);
    return () => {
      this.save();
      this.feed?.stop();
      this.audio.dispose();
      cancelAnimationFrame(this.frame);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restore);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', suspend);
      window.removeEventListener('pagehide', suspend);
      this.scene?.dispose();
      this.scene = undefined;
    };
  }
}
