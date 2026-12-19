import { useEffect, useRef, useState } from 'react';
import '@fontsource/roboto-condensed/700.css';
import { create, H, order, place, recover, specs, tick, drivers, tied, type Mode } from './race';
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
  Space: 'boost',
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
    let demo = 0,
      boostPressed = false;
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
    let muted = read('mute') === '1',
      lesson = 0;
    const record = () => [index, level, model].join('.');
    function settings() {
      find('motion').textContent = reduced ? t('Эффекты −', 'Effects −') : t('Эффекты +', 'Effects +');
      (find('rev') as HTMLButtonElement).disabled = muted;
      find('sound').textContent = t('Звук ', 'Sound ') + (muted ? '−' : '+');
    }
    function refresh() {
      const spec = specs[model];
      find('model').textContent = spec.name + '  /  V' + [6, 8, 12][model];
      find('stat').textContent =
        ['3.85', '3.24', '3.80'][model] +
        t(' с до 100', ' s to 100') +
        '   /   ' +
        [258, 277, 321][model] +
        t(' км/ч', ' km/h');
      find('spec').textContent =
        spec.mass +
        t(' кг  ·  ', ' kg  ·  ') +
        spec.limit +
        ' RPM  ·  ' +
        [t('Манёвренность', 'Agility'), t('Разгон', 'Launch'), t('Скорость', 'Top speed')][model];
      find('course').textContent = titles[index];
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
        (route.line.length / 1000).toFixed(2) +
        t(' км · ', ' km · ') +
        turns * route.laps +
        t(' пов.', ' turns') +
        (route.laps > 1 ? t(' · 2 круга', ' · 2 laps') : '');
      find('level').textContent =
        t('Соперники · ', 'Rivals · ') +
        [t('Новички', 'Rookie'), t('Пилоты', 'Club'), t('Профи', 'Pro')][level];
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
      boostPressed = false;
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
      if (e.type === 'keyup') {
        held.delete(e.code);
        return;
      }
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
        held.set(e.code, keys[e.code]);
        if (keys[e.code] === 'boost') boostPressed = true;
      }
      if (e.code === 'KeyR') recover(r, r.grid[0]);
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
      motion: () => {
        reduced = !reduced;
        save('still', String(+reduced));
        settings();
      },
      lang: () => setEn(!en),
      reset: () => recover(r, r.grid[0]),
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
          if (b.dataset.pad === 'boost') boostPressed = true;
          held.set('p' + e.pointerId, b.dataset.pad!);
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
          nitro: boostPressed || down('boost'),
        };
        while (acc + 1e-9 >= H && !q.finish) {
          tick(r, input);
          acc -= H;
          boostPressed = false;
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
          scene.draw(r, dt, reduced);
          result();
        }
        for (const b of pads) b.classList.toggle('on', down(b.dataset.pad!));
        find('tip').textContent =
          r.mode === 'lesson'
            ? [
                t('Держи газ', 'Hold the throttle'),
                q.s < 49
                  ? t('К стрелкам по прямой', 'Drive up to the arrows')
                  : t('Коротко нажми вправо', 'Tap right into the bend'),
                t('Включи нитро на выходе', 'Boost out of the bend'),
                t('Тормози до 60 км/ч', 'Brake to 60 km/h'),
              ][lesson]
            : q.wrong
              ? t('Вернись к воротам · ↺', 'Return to the gate · ↺')
              : q.ghost
                ? t('Возврат', 'Reset')
                : input.nitro && !q.boost && !q.charge
                  ? t('Нитро кончилось', 'No nitro')
                  : '';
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
      if (page === 'home' || page === 'drive') scene.draw(r, dt, reduced, page === 'home', orbit);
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
      <canvas className="zr-hud" />
      <div className="zr-home">
        <button className="zr-spin" aria-label={t('Повернуть или сменить машину', 'Turn or change car')} />
        <header>
          <a href="/games">← Iva Games</a>
          <button data-act="lang">{en ? 'RU' : 'EN'}</button>
        </header>
        <div className="zr-title">{t('ЗАРЕВО', 'ZAREVO')}</div>
        <div className="zr-garage">
          <div>
            <button data-act="prev" aria-label={t('Предыдущая машина', 'Previous car')}>
              ❮
            </button>
            <strong className="zr-model" />
            <button data-act="next" aria-label={t('Следующая машина', 'Next car')}>
              ❯
            </button>
          </div>
          <span className="zr-spec" />
          <span className="zr-stat" />
        </div>
      </div>
      <div className="zr-side">
        <button className="zr-course" data-act="course" />
        <span className="zr-info" />
        <canvas className="zr-map" width="640" height="430" />
        <span className="zr-best" />
        <button className="zr-level" data-act="level" />
        <button className="zr-go" data-act="race">
          {t('На старт', 'Race')} ↗
        </button>
        <div className="zr-row">
          <button data-act="free">{t('Свободная езда', 'Free ride')}</button>
          <button data-act="lesson">{t('Урок', 'Lesson')}</button>
        </div>
        <div className="zr-navigation">
          <p>{t('Нажми на дорогу', 'Tap a road')}</p>
          <button data-act="clear">{t('Убрать путь', 'Clear route')}</button>
          <button data-act="resume">{t('Назад', 'Back')}</button>
        </div>
      </div>
      <div className="zr-settings">
        <button className="zr-rev" data-act="rev">
          {t('Мотор', 'Rev')} ♪
        </button>
        <button className="zr-sound" data-act="sound" />
        <button className="zr-motion" data-act="motion" />
      </div>
      <div className="zr-drive">
        <div className="zr-tools">
          <button data-act="nav">{t('Карта', 'Map')}</button>
          <button data-act="reset" aria-label={t('На дорогу', 'Recover')}>
            ↺
          </button>
          <button aria-label={t('Пауза', 'Pause')} data-act="pause">
            Ⅱ
          </button>
        </div>
        <span className="zr-tip" />
        <div className="zr-pads">
          {['left', 'right', 'brake', 'gas', 'boost'].map((k, i) => (
            <span key={k} data-pad={k}>
              <b>{['A', 'D', 'S', 'W', 'Space'][i]}</b>
              {['←', '→', t('Тормоз', 'Brake'), t('Газ', 'Gas'), t('Нитро', 'Nitro')][i]}
            </span>
          ))}
          <small>R ↺ · Esc Ⅱ</small>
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
        <h2 className="zr-error">{t('Вылетел с линии', 'Off line')}</h2>
        <p className="zr-error">
          {t(
            'Сбрось газ перед дугой. Рули короткими нажатиями.',
            'Lift before the bend. Steer in short taps.',
          )}
        </p>
        <h2 className="zr-passed">{t('К старту готов', 'Ready to race')}</h2>
        <button data-act="resume" className="zr-pause zr-go">
          {t('Продолжить', 'Resume')}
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
