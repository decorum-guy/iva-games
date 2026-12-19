import { Icon } from './Symbol';
import '@fontsource/roboto-condensed/500.css';
import '@fontsource/roboto-condensed/800-italic.css';
import '@fontsource/roboto-condensed/900-italic.css';
import { useEffect, useRef, useState } from 'react';
import '@fontsource/roboto-condensed/700.css';
import {
  create,
  H,
  order,
  place,
  recover,
  specs,
  tick,
  drivers,
  tied,
  downshiftSpeed,
  type Mode,
  type Tap,
} from './race';
import { angle, at, city, tracks } from './roads';
import { chart, clock, instruments } from './instruments';
import { view } from './view';
import { audio } from './audio';
import './style.css';

const keys: Record<string, string> = {
  ArrowUp: 'gas',
  KeyW: 'gas',
  ArrowDown: 'brake',
  KeyS: 'brake',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'handbrake',
  KeyQ: 'down',
  KeyE: 'up',
  ShiftLeft: 'boost',
  ShiftRight: 'boost',
};
const read = (k: string) => {
  try {
    return localStorage.getItem('iva.zarevo.1.' + k);
  } catch {
    return null;
  }
};
function save(k: string, value: string) {
  try {
    localStorage.setItem('iva.zarevo.1.' + k, value);
  } catch {
    /* private mode */
  }
}
export default function Zarevo({ lang }: { lang: 'ru' | 'en' }) {
  const root = useRef<HTMLDivElement>(null);
  const [en, setEn] = useState(lang === 'en');
  const t = (ru: string, eng: string) => (en ? eng : ru);
  const controls = [
    ['left', 'A', '←'],
    ['right', 'D', '→'],
    ['down', 'Q', t('Ниже', 'Down')],
    ['up', 'E', t('Выше', 'Up')],
    ['handbrake', t('Пробел', 'Space'), t('Ручник', 'Handbrake')],
    ['boost', 'Shift', t('Нитро', 'Nitro')],
    ['brake', 'S ↓', t('Тормоз', 'Brake')],
    ['gas', 'W ↑', t('Газ', 'Gas')],
  ];
  const titles = [
    t('Большой залив', 'Grand Bay'),
    t('Перевал', 'Mountain pass'),
    t('Городское кольцо', 'City loop'),
  ];
  useEffect(() => {
    const el = root.current!;
    const find = (s: string) => el.querySelector<HTMLElement>('.zr-' + s)!;
    const scene = view(find('scene') as HTMLCanvasElement);
    const hud = instruments(find('hud') as HTMLCanvasElement);
    const map = chart(find('map') as HTMLCanvasElement);
    const sound = audio();
    let preview: ReturnType<typeof create> | undefined;
    let demo = 0;
    const queue: Tap[] = [];
    const flash = new Map<string, number>();
    function press(id: string, name: string) {
      if (!down(name) && (name === 'boost' || name === 'down' || name === 'up') && queue.length < 8)
        queue.push(name);
      // Keep short paddle taps visible without stretching the physical input.
      if (!id.startsWith('p') || ['up', 'down', 'boost'].includes(name))
        flash.set(name, performance.now() + 120);
      held.set(id, name);
    }
    const held = new Map<string, string>(),
      down = (name: string) => [...held.values()].includes(name);
    const touch = navigator.maxTouchPoints > 0 || matchMedia('(pointer:coarse)').matches;
    el.dataset.touch = String(touch);
    let model = 0,
      index = 0,
      level = 1,
      orbit = 0,
      r = create(),
      page = 'home',
      last = performance.now(),
      raf = 0,
      acc = 0;
    let reduced =
      read('still') === null ? matchMedia('(prefers-reduced-motion: reduce)').matches : read('still') === '1';
    // Honour the old reduced-motion choice on first use. Both settings
    // are independent after that, including after a locale switch.
    let blur = read('blur') === null ? !reduced : read('blur') === '1';
    const graphics = find('graphics') as HTMLDialogElement;
    let muted = read('mute') === '1',
      lesson = 0;
    const record = () => [index, level, model].join('.');
    function settings() {
      (find('rev') as HTMLButtonElement).disabled = muted;
      for (const [key, on] of [
        ['sound', !muted],
        ['motion', !reduced],
        ['blur', blur],
      ] as const) {
        const node = find(key);
        node.setAttribute('aria-pressed', String(on));
        if (key !== 'sound') continue;
        node.title = t('Звук', 'Sound') + ' · ' + (on ? t('вкл', 'on') : t('выкл', 'off'));
      }
    }
    function refresh() {
      const spec = specs[model];
      find('model').textContent = spec.name;
      find('engine').textContent = 'V' + [6, 8, 12][model];
      find('sequence').textContent = '0' + (model + 1) + ' / 03';
      find('spec').textContent = spec.mass + t(' кг', ' kg');
      find('sprint').textContent =
        ['3.86', '3.25', '3.82'][model].replace('.', en ? '.' : ',') + t(' с', ' s');
      find('max').textContent = [256, 275, 318][model] + t(' км/ч', ' km/h');
      find('trackNo').textContent = '0' + (index + 1) + ' / 03';
      find('courseName').textContent = titles[index];
      const route = tracks[index];
      let turns = 0,
        prev = 0;
      for (let s = 0; s < route.lap.length; s += 20) {
        const delta = angle(at(route.lap, s + 30).a - at(route.lap, s).a);
        const a = Math.abs(delta) > 0.105 ? Math.sign(delta) : 0;
        if (a && a !== prev) turns++;
        prev = a;
      }
      find('info').textContent =
        (route.line.length / 1000).toFixed(2).replace('.', en ? '.' : ',') +
        t(' км · ', ' km · ') +
        turns * route.laps +
        t(' пов.', ' turns') +
        (route.laps > 1 ? t(' · 2 круга', ' · 2 laps') : '');
      find('levelName').textContent = [t('Новички', 'Rookie'), t('Пилоты', 'Club'), t('Профи', 'Pro')][level];
      const best = read(record());
      find('best').textContent = best ? t('Рекорд ', 'Best ') + clock(+best) : '';
      map.draw(r, page === 'nav');
      settings();
    }
    function show(s: string) {
      demo = 0;
      sound.enable(s === 'drive' && !muted);
      page = el.dataset.page = s;
      held.clear();
      flash.clear();
      if (s === 'drive') {
        find('tip').textContent = '';
        find('feedback').textContent = '';
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      }
      queue.length = 0;
      last = performance.now();
      acc = 0;
      el.dataset.mode = r.mode;
      refresh();
    }
    function start(mode: Mode) {
      r = create(mode === 'lesson' ? 0 : index, model, level, mode);
      lesson = 0;
      sound.reset();
      show('drive');
    }
    function select(n: number) {
      demo = 0;
      sound.enable(false);
      model = (model + n + 3) % 3;
      r = create(index, model, level);
      refresh();
    }
    function pause() {
      if (page === 'drive') show('pause');
    }
    function result() {
      const q = r.grid[0],
        pos = place(r, q),
        best = Number(read(record()));
      if (!best || best > q.finish) save(record(), String(q.finish));
      const tie = r.grid.some((c) => c !== q && tied(c, q));
      find('result').textContent = clock(q.finish);
      find('position').textContent = tie
        ? t('Ничья', 'Tie')
        : pos === 1
          ? t('Победа', 'Victory')
          : t('Место ', 'Place ') + pos + '/7';
      const leader = order(r)[0];
      find('gap').textContent =
        pos === 1
          ? best && best <= q.finish
            ? t('Рекорд ', 'Best ') + clock(best)
            : t('Новый рекорд', 'New best')
          : t('До победы ', 'Behind ') +
            ((Math.round(q.finish * 1000) - Math.round(leader.finish * 1000)) / 1000).toFixed(3) +
            t(' с', ' s');
      const list = order(r);
      find('places').replaceChildren(
        ...list.map((c) => {
          const row = document.createElement('div');
          row.className = c.id ? '' : 'zr-me';
          const gap = c.finish ? Math.round(c.finish * 1000) - Math.round(list[0].finish * 1000) : 0;
          row.textContent =
            place(r, c) + '   ' + (c.id ? drivers[c.id] : t('Ты', 'You')) + '   ·   ' + specs[c.model].name;
          const span = document.createElement('span');
          span.textContent = !c.finish
            ? Math.ceil(r.route.line.length - c.s) + t(' м', ' m')
            : gap
              ? '+' + (gap / 1000).toFixed(3)
              : clock(c.finish);
          row.append(span);
          return row;
        }),
      );
      show('result');
    }
    function key(e: KeyboardEvent) {
      if (graphics.open) return;
      if (e.type === 'keyup') {
        held.delete(e.code);
        return;
      }
      if (page === 'drive' && keys[e.code]) e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (page === 'pause' || page === 'nav') show('drive');
        else pause();
        return;
      }
      if (page === 'home') {
        if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') select(e.code === 'ArrowLeft' ? -1 : 1);
        if ((e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) || keys[e.code] === 'gas') {
          e.preventDefault();
          start('race');
          held.set(e.code, 'gas');
        }
        return;
      }
      if (page !== 'drive') return;
      if (keys[e.code]) {
        e.preventDefault();
        press(e.code, keys[e.code]);
      }
      if (e.code === 'KeyR') actions.reset();
      if (e.code === 'KeyM' && r.mode === 'free') show('nav');
    }
    const actions: Record<string, () => void> = {
      prev: () => select(-1),
      next: () => select(1),
      race: () => start('race'),
      free: () => start('free'),
      lesson: () => start('lesson'),
      pause,
      resume: () => show('drive'),
      retry: () => start(r.mode),
      home: () => {
        r = create(index, model, level);
        show('home');
      },
      level: () => {
        level = (level + 1) % 3;
        refresh();
      },
      course: () => {
        index = (index + 1) % 3;
        r = create(index, model, level);
        refresh();
      },
      rev: () => {
        if (!muted && !demo) {
          sound.reset();
          preview = create(0, model, 1, 'free');
          demo = 3;
          sound.enable(true);
        }
      },
      sound: () => {
        muted = !muted;
        sound.enable(false);
        demo = 0;
        save('mute', String(+muted));
        settings();
      },
      graphics: () => graphics.showModal(),
      done: () => graphics.close(),
      blur: () => {
        blur = !blur;
        save('blur', String(+blur));
        settings();
      },
      motion: () => {
        reduced = !reduced;
        save('still', String(+reduced));
        save('blur', String(+blur));
        settings();
      },
      lang: () => setEn(!en),
      reset: () => {
        queue.length = 0;
        recover(r, r.grid[0]);
      },
      nav: () => show('nav'),
      clear: () => {
        r.nav = r.goal = null;
        r.arrived = false;
        show('drive');
      },
    };
    const handles = Array.from(el.querySelectorAll<HTMLElement>('[data-act]'));
    for (const b of handles) b.onclick = () => actions[b.dataset.act!]?.();
    const pads = Array.from(el.querySelectorAll<HTMLElement>('[data-pad]'));
    if (touch)
      for (const b of pads) {
        b.onpointerdown = (e) => {
          b.setPointerCapture(e.pointerId);
          press('p' + e.pointerId, b.dataset.pad!);
        };
        b.onpointerup =
          b.onpointercancel =
          b.onlostpointercapture =
            (e) => {
              held.delete('p' + e.pointerId);
            };
      }
    find('map').onclick = (e) => {
      if (page === 'home') {
        actions.course();
        return;
      }
      r.goal = map.pick(e.clientX, e.clientY);
      r.nav = city.navigate(r.grid[0].road, r.goal);
      r.reroute = 0;
      r.arrived = false;
      show('drive');
    };
    const spin = find('spin');
    let origin = 0,
      moved = 0;
    spin.onpointerdown = (e) => {
      spin.setPointerCapture(e.pointerId);
      origin = e.clientX;
      moved = 0;
    };
    spin.onpointermove = (e) => {
      if (spin.hasPointerCapture(e.pointerId)) {
        const x = e.clientX - origin;
        orbit += x * 0.012;
        origin = e.clientX;
        moved += Math.abs(x);
      }
    };
    spin.onclick = () => {
      if (moved < 6) select(1);
    };
    const hide = () => {
      if (document.hidden) pause();
    };
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    window.addEventListener('blur', pause);
    document.addEventListener('visibilitychange', hide);
    function frame(now: number) {
      const dt = Math.max(0, Math.min(0.4, (now - last) / 1000));
      last = now;
      const q = r.grid[0];
      if (page === 'drive') {
        acc += dt;
        const input = {
          gas: down('gas'),
          brake: down('brake'),
          turn: +down('right') - +down('left'),
          handbrake: down('handbrake'),
          nitro: false,
        };
        while (acc + 1e-9 >= H && !q.finish) {
          const tap = queue.shift();
          tick(r, tap ? { ...input, tap } : input);
          acc -= H;

          if (r.mode === 'lesson') {
            if (q.v > 8 && !lesson) lesson = 1;
            if (lesson === 1 && input.turn > 0 && q.s > 49) lesson = 2;
            if (lesson === 2 && q.s > 150 && q.used) lesson = 3;
            if (lesson === 3 && q.s > 155 && input.brake && q.v < 17) {
              show('passed');
              break;
            }
            if (q.s > 370 || q.hits || q.wrong) {
              show('error');
              break;
            }
          }
        }
        if (q.finish) {
          scene.draw(r, dt, reduced, false, 0, blur);
          result();
        }
        for (const b of pads) {
          const id = b.dataset.pad!;
          b.classList.toggle('on', down(id) || (flash.get(id) ?? 0) > now);
          b.classList.toggle('firing', id === 'boost' && !!q.boost);
        }
        const lessonHint = [
          touch ? t('Держи газ', 'Hold the throttle') : t('Держи W или ↑', 'Hold W or ↑'),
          q.s < 49
            ? t('Прямо до стрелок', 'Straight to the arrows')
            : touch
              ? t('Коснись →', 'Tap →')
              : t('Коротко нажми D или →', 'Tap D or →'),
          touch
            ? t('На выходе нажми «Нитро»', 'Tap Nitro on exit')
            : t('На выходе нажми Shift', 'Press Shift on exit'),
          q.boost && q.s < 224
            ? touch
              ? t('Ещё раз «Нитро» — выключить', 'Tap Nitro again to stop')
              : t('Ещё раз Shift — выключить', 'Press Shift again to stop')
            : touch
              ? t('Тормози до 60 км/ч', 'Brake to 60 km/h')
              : t('S или ↓ до 60 км/ч', 'S or ↓ to 60 km/h'),
        ];
        const tip = r.count
          ? ''
          : r.mode === 'lesson'
            ? lessonHint[lesson]
            : q.wrong
              ? touch
                ? t('К воротам · ↺', 'Back to gate · ↺')
                : t('К воротам · R', 'Back to gate · R')
              : q.ghost
                ? t('Возврат', 'Reset')
                : '';
        const text = (node: HTMLElement, value: string) => {
          if (node.textContent !== value) node.textContent = value;
        };
        text(find('tip'), tip);
        const limit = downshiftSpeed(q);
        const message = {
          '': '',
          empty: t('Нитро кончилось', 'No nitro'),
          off: t('Нитро выключено', 'Nitro off'),
          lower: t('Сбавь до ', 'Slow to ') + limit + t(' км/ч', ' km/h'),
          higher: t('Сначала разгонись', 'Speed up first'),
          first: t('Уже первая', 'In first gear'),
          last: t('Высшая передача', 'In top gear'),
          braking: t('Отпусти тормоз', 'Release brake'),
        };
        const status = q.handbrake
          ? t('Ручник', 'Handbrake')
          : q.pending < 0 && limit
            ? message.lower
            : q.noticeTime
              ? message[q.notice]
              : q.boost
                ? t('Нитро', 'Nitro') + ' · ' + q.boost.toFixed(1) + t(' с', ' s')
                : q.gearHold && q.engineDrag > 0.53 && !q.brake
                  ? t('Торможение двигателем', 'Engine braking')
                  : '';
        text(find('feedback'), status);
        const live = find('feedback');
        live.dataset.kind = q.handbrake ? 'hand' : q.boost ? 'boost' : 'gear';
        const speed = t('Передача ', 'Gear ') + q.gear + ' · ' + Math.round(q.v * 3.6) + t(' км/ч', ' km/h');
        const panel = find('hud');
        if (panel.getAttribute('aria-label') !== speed) panel.setAttribute('aria-label', speed);
        hud(r, en, touch);
        sound.send(r);
      }
      if (page === 'home' && demo && preview) {
        demo = Math.max(0, demo - dt);
        // Idle, open the throttle, lift at peak rpm and let the crank coast.
        // Never feed the garage the previous race's road, impacts or boost.
        const t = 3 - demo;
        const rev =
          t < 0.28
            ? 0
            : t < 1.37
              ? Math.sin((((t - 0.28) / 1.09) * Math.PI) / 2) ** 2
              : (Math.exp(-2.18 * (t - 1.37)) - 0.0286) / 0.9714;
        const idleCar = preview.grid[0];
        idleCar.load = Number(t > 0.28 && t < 1.37);
        idleCar.rpm = 950 + Math.max(0, rev) * (specs[model].limit - 1180);
        sound.send(preview);
        if (!demo) sound.enable(false);
      }
      if (page === 'home' || page === 'drive') scene.draw(r, dt, reduced, page === 'home', orbit, blur);
      raf = requestAnimationFrame(frame);
    }
    show('home');
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      scene.close();
      sound.close();
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
      window.removeEventListener('blur', pause);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [en]);
  return (
    <div ref={root} className="zr">
      <canvas className="zr-scene" />
      <canvas className="zr-hud" role="img" />
      <div className="zr-home">
        <button className="zr-spin" aria-label={t('Повернуть или сменить машину', 'Rotate or change car')} />
        <header>
          <a href="/games" aria-label={t('В каталог Iva Games', 'Iva Games')}>
            <Icon id="back" />
            <span>Iva Games</span>
          </a>
          <div className="zr-title">
            <i />
            {t('ЗАРЕВО', 'ZAREVO')}
          </div>
        </header>
        <div className="zr-garage">
          <div className="zr-brand">
            <strong className="zr-model" />
            <em className="zr-engine" />
            <button
              data-act="rev"
              className="zr-rev"
              aria-label={t('Послушать мотор', 'Rev engine')}
              title={t('Послушать мотор', 'Rev engine')}
            >
              <Icon id="rev" />
              <span>{t('Мотор', 'Rev')}</span>
            </button>
          </div>
          <div className="zr-stats">
            <div>
              <small>0–100</small>
              <span className="zr-sprint" />
            </div>
            <div>
              <small>{t('Скорость', 'Top speed')}</small>
              <span className="zr-max" />
            </div>
            <div>
              <small>{t('Масса', 'Weight')}</small>
              <span className="zr-spec" />
            </div>
          </div>
          <div className="zr-choose">
            <button data-act="prev" aria-label={t('Предыдущая машина', 'Previous car')}>
              <Icon id="left" />
            </button>
            <span className="zr-sequence" />
            <button data-act="next" aria-label={t('Следующая машина', 'Next car')}>
              <Icon id="right" />
            </button>
          </div>
        </div>
      </div>
      <div className="zr-side">
        <div className="zr-event">
          <span>{t('Трасса', 'Course')}</span>
          <span className="zr-trackNo" />
        </div>
        <button className="zr-course" data-act="course">
          <span className="zr-courseName" />
          <Icon id="right" />
        </button>
        <span className="zr-info" />
        <canvas className="zr-map" width="800" height="510" aria-label={t('Карта трассы', 'Route map')} />
        <span className="zr-best" />
        <button className="zr-level" data-act="level">
          <span>{t('Соперники', 'Rivals')}</span>
          <b className="zr-levelName" />
          <Icon id="right" />
        </button>
        <button className="zr-go" data-act="race">
          {t('На старт', 'Race')} <Icon id="arrow" />
        </button>
        <div className="zr-row">
          <button data-act="free">
            <Icon id="road" />
            {t('Свободная езда', 'Free ride')}
          </button>
          <button data-act="lesson">
            <Icon id="book" />
            {t('Урок', 'Lesson')}
          </button>
        </div>
        <div className="zr-navigation">
          <p>{t('Выбери дорогу на карте', 'Pick a road on the map')}</p>
          <button data-act="clear">{t('Убрать путь', 'Clear route')}</button>
          <button data-act="resume">{t('Назад', 'Back')}</button>
        </div>
      </div>
      <div className="zr-settings">
        <button className="zr-sound" data-act="sound" aria-label={t('Звук', 'Sound')}>
          <Icon id="sound" />
          <Icon id="silent" />
        </button>
        <button
          className="zr-options"
          data-act="graphics"
          aria-label={t('Графика', 'Graphics')}
          title={t('Графика', 'Graphics')}
          aria-haspopup="dialog"
        >
          <Icon id="options" />
          <span>{t('Графика', 'Graphics')}</span>
        </button>
        <button data-act="lang">{en ? 'RU' : 'EN'}</button>
      </div>
      <dialog className="zr-graphics" aria-label={t('Графика', 'Graphics')}>
        <h2>{t('Графика', 'Graphics')}</h2>
        <button className="zr-blur" data-act="blur">
          <span>
            {t('Размытие по краям', 'Motion blur')}
            <small>{t('Чем выше скорость, тем сильнее эффект.', 'Stronger at higher speeds.')}</small>
          </span>
          <i aria-hidden="true" />
        </button>
        <button className="zr-motion" data-act="motion">
          <span>
            {t('Движение камеры', 'Camera motion')}
            <small>
              {t('Наклон в поворотах и отдаление на нитро.', 'Lean on turns and pull back on boost.')}
            </small>
          </span>
          <i aria-hidden="true" />
        </button>
        <button className="zr-done" data-act="done">
          {t('Готово', 'Done')}
        </button>
      </dialog>
      <div className="zr-drive">
        <div className="zr-tools">
          <button data-act="nav" title={t('Карта · M', 'Map · M')} aria-label={t('Карта', 'Map')}>
            <Icon id="map" />
            <small>M</small>
          </button>
          <button
            data-act="reset"
            title={t('На дорогу · R', 'Recover · R')}
            aria-label={t('На дорогу', 'Recover')}
          >
            <Icon id="reset" />
            <small>R</small>
          </button>
          <button data-act="pause" title={t('Пауза · Esc', 'Pause · Esc')} aria-label={t('Пауза', 'Pause')}>
            <Icon id="pause" />
            <small>Esc</small>
          </button>
        </div>
        <span className="zr-tip" />
        <span className="zr-feedback" role="status" />
        <div className="zr-pads">
          {controls.map(([id, key, label]) => (
            <span key={id} data-pad={id} aria-label={label}>
              <b>{key}</b>
              {(['left', 'right', 'down', 'up', 'handbrake', 'boost'] as const).map((x) =>
                id === x ? <Icon key={x} id={x} /> : null,
              )}
              <span>{label}</span>
            </span>
          ))}
        </div>
      </div>
      <div className="zr-modal">
        <div className="zr-winner">
          <strong className="zr-position" />
          <h2 className="zr-result" />
          <small className="zr-gap" />
        </div>
        <div className="zr-places" />
        <h2 className="zr-pause">{t('Пауза', 'Paused')}</h2>
        <div className="zr-pause zr-help">
          <div>
            <b>{t('Газ и тормоз', 'Throttle and brake')}</b>
            <span>W / S · ↑ / ↓</span>
          </div>
          <div>
            <b>{t('Руль', 'Steering')}</b>
            <span>A / D · ← / →</span>
          </div>
          <div>
            <b>{t('Передача ниже / выше', 'Gear down / up')}</b>
            <span>Q / E</span>
          </div>
          <div>
            <b>{t('Ручник', 'Handbrake')}</b>
            <span>{t('Пробел', 'Space')}</span>
          </div>
          <div>
            <b>{t('Нитро вкл. / выкл.', 'Nitro on / off')}</b>
            <span>Shift</span>
          </div>
          <p>
            {t(
              'Перед поворотом отпусти газ и понизь передачу. Для заноса коротко нажми ручник.',
              'Lift and shift down before a tight turn. Tap the handbrake to slide the rear wheels.',
            )}
          </p>
          <p>
            {t(
              'Через 4,5 с вернётся автомат. Нажми нитро ещё раз или затормози, чтобы сберечь остаток.',
              'Auto resumes after 4.5 s. Tap nitro again or brake to save the rest.',
            )}
          </p>
        </div>
        <h2 className="zr-error">{t('Вне трассы', 'Off line')}</h2>
        <p className="zr-error">
          {t(
            'Сбавь скорость перед дугой. Поворачивай короткими нажатиями.',
            'Lift before the bend. Steer in short taps.',
          )}
        </p>
        <h2 className="zr-passed">{t('К старту готов', 'Ready to race')}</h2>
        <p className="zr-passed">
          {t(
            'Перед крутым поворотом отпусти газ и понизь передачу. Двигатель поможет затормозить.',
            'Lift and downshift before a tight turn to slow down with the engine.',
          )}
        </p>
        <button data-act="resume" className="zr-pause zr-go">
          {t('Продолжить', 'Resume')}
          <Icon id="arrow" />
        </button>
        <button data-act="race" className="zr-start">
          {t('В гонку', 'Race')}
        </button>
        <button data-act="retry">{t('Ещё раз', 'Retry')}</button>
        <button data-act="home">{t('В гараж', 'Garage')}</button>
      </div>
    </div>
  );
}
