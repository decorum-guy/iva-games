import {
  command,
  control,
  create,
  step,
  light,
  END,
  HZ,
  type Pilot,
  type State,
  type Command,
} from './engine';
import { connect, type RoomLink } from './network';
import { Sound } from './sound';
import type { View } from './scene';

type Lang = 'ru' | 'en';
export type Panel =
  | 'none'
  | 'setup'
  | 'confirm'
  | 'guide'
  | 'pause'
  | 'market'
  | 'build'
  | 'deals'
  | 'scores'
  | 'result'
  | 'learned';
const key = 'iva.helion.solo.v1';
function read(): State | null {
  try {
    const s: State = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (
      s &&
      s.tick >= 0 &&
      s.tick < END &&
      Array.isArray(s.sites) &&
      s.sites.length === 12 &&
      s.sites.every((x, j) => x.id === j) &&
      s.firms.length >= 2 &&
      s.firms.length <= 6 &&
      s.firms[0].name
    )
      return s;
  } catch {
    return null;
  }
  return null;
}
export class Session {
  state: State = create(2, [{ name: 'Sol' }, { name: 'Io' }], 'rivals');
  saved: State | null = null;
  sound = new Sound();
  focus = 0;
  me = 0;
  panel: Panel = 'none';
  view: View = 'title';
  status = '';
  lang: Lang;
  room?: RoomLink;
  lesson = -1;
  correction = false;
  writing = true;
  difficulty: NonNullable<Pilot['bot']> = 'normal';
  opponents = 2;
  held = '';
  watch?: ReturnType<typeof connect>;
  update = () => {};
  private dark = false;
  private recent = '';
  private beforeView: View = 'close';
  constructor(lang: Lang, room?: RoomLink) {
    this.lang = lang;
    this.room = room;
    if (room) {
      this.status = 'join';
      this.view = 'close';
    } else this.saved = read();
  }
  attach(update: () => void) {
    this.update = update;
    if (this.room) {
      let joined = false;
      this.watch = connect(
        this.room,
        (s, i) => {
          this.state = s;
          this.me = i;
          if (!joined) {
            this.focus = this.home();
            joined = true;
          }
          this.check();
        },
        (msg) => {
          this.status = msg;
          update();
        },
      );
    }
    let last = performance.now(),
      since = last;
    const timer = window.setInterval(() => {
      const now = performance.now();
      if (
        this.room ||
        this.view === 'title' ||
        this.panel === 'pause' ||
        this.panel === 'guide' ||
        this.panel === 'result' ||
        this.panel === 'learned'
      ) {
        last = now;
        return;
      }
      const ticks = Math.min(10, Math.floor(((now - last) * HZ) / 1000));
      if (ticks > 0) {
        if (now - last > 1150) last = now;
        else last += (ticks * 1000) / HZ;
        for (let k = 0; k < ticks; k++) {
          if (this.lesson >= 0 && this.lesson !== 1) break;
          if (this.lesson === 1 && this.state.sites[0].aim !== 1) break;
          step(this.state);
        }
        if (now - since > 3500) {
          this.save();
          since = now;
        }
        this.check();
      }
    }, 50);
    const hide = () => {
      this.held = '';
      if (
        !this.room &&
        this.view !== 'title' &&
        this.panel !== 'result' &&
        this.panel !== 'learned' &&
        this.panel !== 'guide'
      )
        this.panel = 'pause';
      this.save();
      update();
    };
    window.addEventListener('blur', hide);
    window.addEventListener('pagehide', hide);
    window.addEventListener('keydown', this.key);
    window.addEventListener('keyup', this.up);
    return () => {
      this.save();
      window.clearInterval(timer);
      this.watch?.stop();
      this.sound.dispose();
      window.removeEventListener('blur', hide);
      window.removeEventListener('pagehide', hide);
      window.removeEventListener('keydown', this.key);
      window.removeEventListener('keyup', this.up);
    };
  }
  private check() {
    const s = this.state,
      p = s.firms[this.me],
      sun = light(s);
    if (s.tick >= END && this.panel !== 'result') {
      this.panel = 'result';
      this.sound.play('finish');
      this.save();
    }
    if (this.lesson === 1 && p.stock >= 1 && s.sites[0].aim === 1) {
      this.lesson = 2;
      this.correction = false;
    }
    if (this.dark !== sun.eclipse) {
      this.sound.play(sun.eclipse ? 'dark' : 'power');
      this.dark = sun.eclipse;
    }
    const event = p.notice + p.at;
    if (this.recent !== event) {
      this.recent = event;
      if (p.notice === 'hot' || p.notice === 'miss') this.sound.play('hot');
      else if (p.notice === 'deal' || p.notice === 'offer' || p.notice === 'counter')
        this.sound.play('trade');
      else if (p.notice === 'paid' || p.notice === 'sold') this.sound.play('cash');
    }
    this.update();
  }
  private home() {
    return Math.max(
      0,
      this.state.sites.findIndex((x) => x.owner === this.me && x.home),
    );
  }
  private save() {
    if (this.room || this.view === 'title' || this.lesson >= 0) return;
    try {
      if (this.state.tick >= END) {
        localStorage.removeItem(key);
        this.saved = null;
      } else {
        localStorage.setItem(key, JSON.stringify(this.state));
        this.saved = this.state;
      }
      this.writing = true;
    } catch {
      this.writing = false;
    }
  }
  start(lesson = false, resume = false) {
    this.lesson = lesson ? 0 : -1;
    this.correction = false;
    this.recent = '';
    this.focus = 0;
    this.me = 0;
    this.dark = false;
    this.beforeView = 'close';
    const roster: Pilot[] = [{ name: 'Sol' }];
    for (const name of ['Io', 'Atlas', 'Vela', 'Eris', 'Juno'].slice(0, this.opponents))
      roster.push({ name, bot: this.difficulty });
    this.state =
      resume && this.saved
        ? this.saved
        : create(crypto.getRandomValues(new Uint32Array(1))[0], roster, 'rivals');
    if (lesson) {
      this.state = create(1, [{ name: 'Sol' }, { name: 'Io' }], 'rivals');
      this.state.sites[3].open = true;
      this.state.firms[0].cash = 1500;
    }
    const rival = this.state.firms[1];
    this.opponents = this.state.firms.length - 1;
    if (rival.bot) this.difficulty = rival.bot;
    this.view = 'close';
    this.panel = 'none';
    this.save();
    this.update();
  }
  menu() {
    this.save();
    if (!this.writing && this.lesson < 0 && this.state.tick < END) return this.update();
    this.view = 'title';
    this.panel = 'none';
    this.lesson = -1;
    this.update();
  }
  select(i: number) {
    if (this.lesson >= 0 && this.lesson < 3) return this.fail();
    if ((this.lesson === 3 || this.lesson === 4) && i !== 9) return this.fail();
    this.focus = i;
    if (this.state.sites[i].owner >= 0) this.view = 'close';
    if (this.lesson === 3) this.lesson = 4;
    this.correction = false;
    this.update();
  }
  fail() {
    this.correction = true;
    this.sound.play('hot');
    this.update();
  }
  choose(p: Panel) {
    if (
      this.lesson >= 0 &&
      this.panel === 'none' &&
      p !== 'pause' &&
      p !== 'none' &&
      !(this.lesson === 2 && p === 'market')
    )
      return this.fail();
    this.panel = p;
    this.update();
  }
  map() {
    if (this.lesson >= 0 && this.lesson !== 3 && this.lesson !== 4) return this.fail();
    if (this.view === 'map') {
      if (this.lesson >= 0) return this.fail();
      if (this.state.sites[this.focus].owner < 0) this.focus = this.home();
      this.view = this.beforeView;
    } else {
      this.beforeView = this.view;
      this.view = 'map';
    }
    this.update();
  }
  action(c: Command) {
    if (this.state.tick >= END || this.status) return;
    const x = this.state.sites[this.focus];
    if (this.lesson >= 0) {
      const valid =
        (this.lesson === 0 && c.act === 'toggle') ||
        (this.lesson === 1 && c.act === 'turn' && c.aim === 1) ||
        (this.lesson === 2 && c.act === 'sell') ||
        (this.lesson === 4 && c.act === 'buy' && c.site === 9);
      if (!valid) return this.fail();
    }
    if (this.room) {
      if (!this.watch?.send(c)) return;
    } else command(this.state, this.me, c);
    if (c.act === 'turn') this.sound.play('turn', c.aim * 0.65);
    else if (c.act === 'toggle' && control(x) === this.me && !x.trip && !x.right)
      this.sound.play((this.room ? !x.open : x.open) ? 'mirror' : 'fold');
    else if (c.act === 'upgrade' || c.act === 'buy') this.sound.play('power');
    if (this.lesson >= 0) {
      this.correction = false;
      if (this.lesson === 0) this.lesson = 1;
      else if (this.lesson === 2) {
        this.lesson = 3;
        this.panel = 'none';
        this.view = 'map';
      } else if (this.lesson === 4) {
        this.lesson = 5;
        this.panel = 'learned';
      }
    }
    this.check();
  }
  cycle() {
    if (this.lesson >= 0) return this.fail();
    for (let n = 1; n <= 12; n++) {
      const k = (this.focus + n) % 12;
      if (control(this.state.sites[k]) === this.me) {
        this.focus = k;
        this.view = 'close';
        break;
      }
    }
    this.update();
  }
  private up = (e: KeyboardEvent) => {
    if (this.held === e.code) {
      this.held = '';
      this.update();
    }
  };
  private key = (e: KeyboardEvent) => {
    if (this.status || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    if (e.code === 'Escape') {
      if (this.panel === 'none' && this.view === 'title') return;
      if (this.panel === 'result' || this.panel === 'learned') return;
      if (this.panel !== 'none')
        this.choose(this.panel === 'guide' && this.view !== 'title' ? 'pause' : 'none');
      else if (this.view === 'map' && this.lesson < 0) this.map();
      else this.choose('pause');
      return;
    }
    if (this.view === 'title' || this.panel !== 'none') return;
    if (
      !['Space', 'KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'KeyM', 'KeyQ', 'KeyB', 'KeyT', 'KeyU'].includes(
        e.code,
      )
    )
      return;
    e.preventDefault();
    this.sound.unlock();
    this.held = e.code;
    const x = this.state.sites[this.focus];
    switch (e.code) {
      case 'KeyM':
        this.map();
        break;
      case 'KeyQ':
        this.cycle();
        break;
      case 'KeyB':
        this.choose('market');
        break;
      case 'KeyT':
        this.choose('deals');
        break;
      case 'KeyU':
        this.choose('build');
        break;
      case 'Space':
        this.action({ act: 'toggle', site: x.id });
        break;
      default:
        this.action({
          act: 'turn',
          site: x.id,
          aim: Math.min(1, Math.max(-1, x.aim + (['KeyA', 'ArrowLeft'].includes(e.code) ? -1 : 1))),
        });
    }
  };
}
