import { createPortal } from 'react-dom';
import { Paddock, Replay } from './Garage';
import { paints, type Connection, type Friends } from './online';
import { useEffect, useRef, useState } from 'react';
import { driver, swatches } from './driver';
import { Bonus, labels, Thumbnail, Gallery } from './Bonus';
import { LAP, LAPS, lapAt, numbers, courses, LENGTH, clamp, hulls, NITRO, SURGE } from './race';
import '@fontsource/roboto-condensed/latin-900-italic.css';
import '@fontsource/roboto-condensed/cyrillic-900-italic.css';
import '@fontsource/roboto-condensed/latin-700.css';
import '@fontsource/roboto-condensed/cyrillic-700.css';
import './style.css';

const paths = {
  sound: 'M3 9h4l5-4v14l-5-4H3z M16 9a4 4 0 010 6 M19 6a8 8 0 010 12',
  quiet: 'M3 9h4l5-4v14l-5-4H3z M16 10l5 5m0-5l-5 5',
  pause: 'M7 5v14h2V5z M15 5v14h2V5z',
  cam: 'M3 7h4l2-3h6l2 3h4v12H3z M15.5 13a3.5 3.5 0 11-7 0 3.5 3.5 0 017 0',
  back: 'M20 12H4 M11 5l-7 7 7 7',
  expand: 'M3 9V3h6 M15 3h6v6 M21 15v6h-6 M9 21H3v-6',
  next: 'M5 5l7 7-7 7 M13 5l7 7-7 7',
  spin: 'M6 17c-3-1-4-3-4-5 0-3 5-5 10-5s10 2 10 5-5 5-10 5H8m3-3-3 3 3 3',
  flag: 'M5 21V4 M5 5q3-3 7 0t7 0v9q-3 3-7 0t-7 0',
  bolt: 'M13 2l-9 12h7l-1 8 10-13h-8z',
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
};
function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.93"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
function stamp(seconds: number) {
  return stampMs(Math.floor(seconds * 1000));
}
function stampMs(ms: number) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    pad(Math.floor(ms / 60000)) +
    ':' +
    pad(Math.floor(ms / 1000) % 60) +
    '.' +
    String(ms % 1000).padStart(3, '0')
  );
}
function Chevron() {
  return (
    <i className="tb-mark" aria-hidden="true">
      <i />
      <i />
      <i />
    </i>
  );
}
export default function Game({ connection, friends }: { connection?: Connection; friends?: Friends }) {
  const c = useRef<HTMLCanvasElement>(null);
  const [d] = useState(() => driver(connection));
  const room = friends?.room;
  const preview = room && !connection;
  const creating = !room && !!friends?.busy;
  const seat = room?.me;
  const selected = room?.pilots[room.me]?.hull;
  const finish = room?.pilots[room.me]?.color;
  useEffect(() => d.connect(connection), [d, connection]);
  useEffect(() => {
    if (preview && room && seat !== undefined && selected !== undefined && finish !== undefined)
      d.garage(room.track, selected, finish);
    d.setPending(creating);
  }, [d, preview, room?.track, selected, seat, finish, creating]);
  const [s, set] = useState(d.snapshot);
  const en = s.lang === 'en',
    l = (ru: string, eng: string) => (en ? eng : ru);
  useEffect(() => d.listen(c.current!, () => set(d.snapshot())), [d]);
  useEffect(() => {
    const lang = document.documentElement.lang,
      title = document.title;
    document.title = 'TIDEBREAK • Iva Games';
    document.documentElement.lang = s.lang;
    return () => {
      document.title = title;
      document.documentElement.lang = lang;
    };
  }, [s.lang]);
  const active = s.panel === 'race' || s.panel === 'start';
  const paused = s.panel === 'paused',
    help = s.panel === 'help',
    result = s.panel === 'result',
    menu = s.panel === 'menu',
    collection = s.panel === 'collection';
  const descriptions = [
    l('Оставь три скользкие ловушки за кормой.', 'Leave three slippery traps behind you.'),
    l('Полный разгон без расхода нитро.', 'Overdrive without draining your tank.'),
    l('Вырасти и растолкай соперников.', 'Grow and bowl rivals out of your way.'),
    l(
      'Ударь молнией катер впереди. Лидер бьёт ближайшего преследователя.',
      'Zap the boat ahead, or the nearest pursuer when leading.',
    ),
    l('Отрази атаку и пробей барьеры.', 'Block a hit and break through barriers.'),
    l('Закрути всех в радиусе 78 м.', 'Spin out rivals within 78 m.'),
  ];
  const trackNames = [
    l('Нео-Токио', 'Neo Tokyo'),
    l('Солара', 'Solara'),
    l('Бореалис', 'Borealis'),
    l('Кальдера', 'Caldera'),
    l('Сакура', 'Sakura'),
    l('Орбита', 'Orbit'),
  ];
  const model = hulls[s.hull];
  const route = trackNames[s.track];
  const leave = s.panel === 'pass';
  const arrow = (type: 'track' | 'hull', delta: number) => {
    const prev = delta < 0;
    const label =
      type === 'track'
        ? prev
          ? l('Предыдущая трасса', 'Previous track')
          : l('Следующая трасса', 'Next track')
        : prev
          ? l('Предыдущий катер', 'Previous boat')
          : l('Следующий катер', 'Next boat');
    return (
      <button className="tb-scroll" type="button" aria-label={label} onClick={() => d.cycle(type, delta)}>
        <Icon name={prev ? 'left' : 'right'} />
      </button>
    );
  };
  const talk = s.sound ? l('Выключить звук', 'Mute') : l('Включить звук', 'Sound on');
  const full = l('На весь экран', 'Full screen');
  const names = [
    l('Алый', 'Scarlet'),
    l('Лазурный', 'Azure'),
    l('Лимонный', 'Lemon'),
    l('Фиолетовый', 'Violet'),
    l('Жемчужный', 'Pearl'),
  ];
  const msg: Record<string, string> = {
    ...Object.fromEntries(Object.entries(labels).map(([id, n]) => [id, n[+en]])),
    lap: l('Последний круг', 'Final lap'),
    pickup: l('Бонус', 'Bonus'),
    go: l('Старт', 'Go'),
    lift: l('Взлёт', 'Airborne'),
    buoy: l('Супернитро', 'Super boost'),
    debris: s.boost ? l('Прорыв', 'Breakthrough') : l('Барьер', 'Barrier'),
    wall: l('Удар', 'Impact'),
    rival: l('Контакт', 'Contact'),
  };
  const begin = (
    <button className="tb-go tb-main" disabled={friends?.busy} onClick={d.start}>
      {result
        ? l('Ещё заезд', 'Race again')
        : paused || (s.hasSave && s.same)
          ? l('Заново', 'Restart')
          : l('Начать заезд', 'Start race')}
      <Icon name="next" />
    </button>
  );
  const labelCamera = l('Сменить камеру', 'Switch camera');
  const hold = (dir: 'left' | 'right' | 'boost') => (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    d.hold(dir, e.pointerId);
  };
  const keyButton = (key: string, code: string, pressed: boolean) => (
    <button
      type="button"
      aria-label={key}
      aria-pressed={pressed}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        d.press(code, e.pointerId);
      }}
    >
      <kbd className={pressed ? 'held' : ''}>{key}</kbd>
    </button>
  );
  const stage =
    s.track !== 0
      ? [
          [l('Ривьера', 'Riviera'), l('Акведук', 'Aqueduct'), l('Маяк', 'Lighthouse')],
          [l('Ледник', 'Glacier'), l('Полярная база', 'Polar base'), l('Сияние', 'Aurora')],
          [l('Базальт', 'Basalt'), l('Разлом', 'Rift'), l('Кратер', 'Crater')],
          [l('Ворота', 'Gates'), l('Сады', 'Gardens'), l('Храм', 'Temple')],
          [l('Станция', 'Station'), l('Кольца', 'Rings'), l('Зенит', 'Zenith')],
        ][s.track - 1][Math.min(2, Math.floor((s.distance % LAP) / (LAP / 3)))]
      : s.distance % LAP < LAP / 3
        ? l('Порт', 'Harbour')
        : s.distance % LAP < (LAP * 2) / 3
          ? l('Подземный канал', 'Underpass')
          : l('Бухта', 'Bay');
  const load = s.panel === 'loading';
  const v = s.online;
  const board = (garage: boolean) => (
    <div className="tb-roster">
      {(garage ? v?.pilots : s.standings)?.map((p, i) => (
        <div key={p.seat} className={p.seat === v?.me ? 'tb-self' : ''}>
          <i style={{ background: p.paint ?? paints[p.seat] }} />
          <b>
            {garage ? '' : i + 1 + ' · '}
            {p.name}
          </b>
          <span>{hulls[p.hull].name}</span>
          <strong>
            {garage
              ? !p.online
                ? '…'
                : p.ready
                  ? '✓'
                  : '—'
              : p.finish
                ? stamp(p.finish)
                : v?.phase === 'result'
                  ? l('Сход', 'DNF')
                  : !p.online
                    ? '…'
                    : Math.ceil(LENGTH - p.distance) + l(' м', ' m')}
          </strong>
        </div>
      ))}
    </div>
  );
  const content = (
    <main
      className={
        (room || connection ? 'tb tb-online ' : 'tb ') +
        (active || leave ? 'tb-active' : '') +
        (s.surge ? ' tb-surge' : '') +
        (leave ? ' tb-pass' : '') +
        (result ? ' tb-end' : '')
      }
      lang={s.lang}
    >
      <canvas
        ref={c}
        aria-label={l('Гонка на катерах по затопленному городу', 'Powerboat race through the flooded city')}
      />
      {!collection && <div className="tb-shade" />}
      {collection && (
        <Gallery
          en={en}
          index={s.showcase}
          inspect={d.inspect}
          close={d.closeCollection}
          descriptions={descriptions}
        />
      )}
      {load && (
        <div className="tb-loading">
          <Chevron />
          <b>TIDEBREAK</b>
          <div />
        </div>
      )}
      {s.panel === 'error' && (
        <div className="tb-sheet">
          <h2>WebGL 2</h2>
          <p>
            {l(
              'Не удалось запустить 3D. Включите аппаратное ускорение и перезагрузите игру.',
              'The 3D renderer could not start. Enable hardware acceleration and reload the game.',
            )}
          </p>
          <button className="tb-main" onClick={() => location.reload()}>
            {l('Перезагрузить', 'Reload')}
          </button>
        </div>
      )}
      {!load && !active && !leave && !collection && location.protocol !== 'file:' && (
        <a href={room || connection ? '/rooms' : '/games'} className="tb-home">
          <Icon name="back" /> {room || connection ? l('К комнатам', 'Rooms') : 'Iva Games'}
        </a>
      )}
      {!load && !leave && s.panel !== 'error' && (
        <div className="tb-tools">
          {!active && (
            <button aria-label={l('Switch to English', 'Переключить на русский')} onClick={d.locale}>
              {en ? 'RU' : 'EN'}
            </button>
          )}
          <button title={talk} aria-label={talk} onClick={d.toggle}>
            <Icon name={s.sound ? 'sound' : 'quiet'} />
          </button>
          {!active && document.fullscreenEnabled && (
            <button
              title={full}
              aria-label={full}
              onClick={() =>
                void (
                  document.fullscreenElement
                    ? document.exitFullscreen()
                    : document.documentElement.requestFullscreen()
                ).catch(() => {})
              }
            >
              <Icon name="expand" />
            </button>
          )}
          {active && (
            <>
              <button title={labelCamera + ' · C'} aria-label={labelCamera} onClick={d.changeView}>
                <Icon name="cam" />
              </button>
              <button
                title={l('Пауза', 'Pause') + ' · Esc'}
                aria-label={l('Пауза', 'Pause')}
                onClick={d.pause}
              >
                <Icon name="pause" />
              </button>
            </>
          )}
        </div>
      )}
      {connection && !load && (s.network !== 'live' || (s.panel === 'start' && !s.count)) && (
        <div className="tb-wire" role="status">
          {s.network === 'moved'
            ? l('Управление в другой вкладке', 'Control moved to another tab')
            : l('Подключение…', 'Connecting…')}{' '}
          <button onClick={() => location.reload()}>{l('Вернуться', 'Reconnect')}</button>
        </div>
      )}
      {friends?.failed && (
        <div role="alert" className="tb-wire">
          {l(
            'Не удалось выполнить действие. Повторите попытку.',
            'Could not complete the action. Please retry.',
          )}
        </div>
      )}
      {preview && room && menu && (
        <Paddock room={room} busy={friends.busy} tracks={trackNames} l={l} unlock={d.unlock} />
      )}
      {connection && v && menu && v.pilots.every((p) => p.ready) && (
        <div className="tb-wire">{l('Выходим на старт…', 'To the grid…')}</div>
      )}
      {connection && v && menu && !v.pilots.every((p) => p.ready) && (
        <section className="tb-online-grid">
          <div className="tb-label">
            <Chevron />
            {route} · {Math.ceil(v.remaining)} {l('с', 's')}
          </div>
          <h2>{l('Выбор катера', 'Choose a boat')}</h2>
          {board(true)}
          <div className="tb-boats">
            {hulls.map((h, i) => (
              <button
                key={h.name}
                disabled={s.ready}
                aria-pressed={i === s.hull}
                onClick={() => d.cycle('hull', i - s.hull)}
              >
                {h.name}
                <small>{[l('Баланс', 'Balance'), l('Манёвр', 'Handling'), l('Скорость', 'Speed')][i]}</small>
              </button>
            ))}
          </div>
          <button className="tb-main" disabled={s.ready || s.network !== 'live'} onClick={d.start}>
            {s.ready ? l('Ждём пилотов', 'Waiting for pilots') : l('К старту', 'Ready to race')}
            <Icon name="next" />
          </button>
        </section>
      )}
      {menu && !connection && !room && (
        <>
          <section className="tb-poster">
            <div className="tb-label tb-route">
              <Chevron />
              {l('Трасса', 'Track')} 0{s.track + 1}
              <div className="tb-picker">
                {arrow('track', -1)}
                <b aria-live="polite">{route}</b>
                {arrow('track', 1)}
              </div>
            </div>
            <h1>
              TIDE<span>BREAK</span>
            </h1>
            <div className="tb-meta">
              {l('2 круга × 4,48 км', '2 laps × 4.48 km')}
              <i /> {l('6 пилотов', '6 pilots')}
              <i />{' '}
              <button className="tb-collection-open" disabled={friends?.busy} onClick={() => d.inspect(0)}>
                {l('6 бонусов', '6 powers')} <Icon name="next" />
              </button>
            </div>
            <div className="tb-cta">
              {s.hasSave && s.same ? (
                <button className="tb-main" disabled={friends?.busy} onClick={d.restore}>
                  {l('Продолжить', 'Continue')} <Icon name="next" />
                </button>
              ) : (
                begin
              )}
              {friends && (
                <button
                  className="tb-minor tb-friends"
                  disabled={friends.busy}
                  onClick={() => friends.create(s.track, s.hull, s.color)}
                >
                  {friends.busy ? '…' : l('С другом', 'With a friend')}
                </button>
              )}
              <button className="tb-minor" disabled={friends?.busy} onClick={d.help}>
                {l('Как играть', 'How to play')}
              </button>
            </div>
            {s.hasSave && (
              <button className="tb-link" disabled={friends?.busy} onClick={s.same ? d.start : d.restore}>
                {s.same
                  ? l('Начать заново', 'New race')
                  : l('Продолжить', 'Continue') +
                    ' · ' +
                    trackNames[s.savedTrack ?? 0] +
                    ' / ' +
                    hulls[s.savedHull ?? 0].name}
              </button>
            )}
            {s.best > 0 && !s.hasSave && (
              <div className="tb-best">
                <Icon name="flag" />
                {l('Рекорд', 'Best')} <b>{stamp(s.best)}</b>
              </div>
            )}
          </section>
          <div className="tb-shortcuts">
            <span>
              <kbd>←</kbd>
              <kbd>→</kbd> {l('Руль', 'Steer')}
            </span>
            <span>
              <kbd>Shift</kbd> {l('Нитро', 'Boost')}
            </span>
            <span>
              <kbd>E</kbd>
              {l('бонус', 'power')}
            </span>
            <span>
              <kbd>C</kbd> {l('Камера', 'Camera')}
            </span>
          </div>
          <div className="tb-choose">
            <div className="tb-spec">
              <em>
                {
                  [
                    l('Баланс', 'Balanced'),
                    l('Манёвренность', 'Agility'),
                    l('Скорость', 'Speed'),
                    l('Дрифт', 'Drift'),
                    l('Разгон', 'Launch'),
                    l('Мощь', 'Power'),
                  ][s.hull]
                }
              </em>
              <span>
                {Math.round(3.6 * (model.base + NITRO + SURGE))} {l('км/ч', 'km/h')}
              </span>
              <span>
                {l('Руль', 'Steer')}{' '}
                <i
                  style={{ '--turn': (100 * model.rudder) / hulls[4].rudder + '%' } as React.CSSProperties}
                />
              </span>
            </div>
            <div className="tb-model tb-picker">
              {arrow('hull', -1)}
              <b aria-live="polite">
                {model.name} <em>{numbers[s.hull]}</em>
              </b>
              {arrow('hull', 1)}
            </div>
            <div className="tb-colors">
              {swatches.map((color, i) => (
                <button
                  key={color}
                  title={names[i]}
                  aria-label={names[i]}
                  aria-pressed={i === s.color}
                  onClick={() => d.paint(i)}
                >
                  <i style={{ backgroundColor: color }} />
                </button>
              ))}
            </div>
          </div>
        </>
      )}
      {active && (
        <>
          <div className="tb-standing">
            <div>
              <strong>{s.rank}</strong>
              <b> / {s.positions.length}</b>
            </div>
            <div className="tb-watch">
              <small>
                {l('Круг', 'Lap')} {lapAt(s.distance)}/{LAPS} <span className="tb-stage">· {stage}</span>
              </small>
              <time>{stamp(s.time)}</time>
            </div>
          </div>
          {v && <div className="tb-ranking">{board(false)}</div>}
          {s.panel === 'race' && <Bonus p={s.power} en={en} use={d.useItem} />}
          <div className="tb-track">
            <div>
              <span style={{ width: clamp((s.distance / LENGTH) * 100, 0, 100) + '%' }} />
              {s.positions.map((distance, i) => (
                <i
                  key={i}
                  style={{
                    backgroundColor: v ? s.online?.race.racers[i].paint : undefined,
                    left: clamp((distance / LENGTH) * 100, 0, 100) + '%',
                  }}
                />
              ))}
            </div>
            <Icon name="flag" />
          </div>
          {LENGTH - s.distance <= 400 && (
            <div className="tb-final-run">
              <i />
              {l('Финиш', 'Finish')}{' '}
              <b>
                {Math.ceil(LENGTH - s.distance)} {l('м', 'm')}
              </b>
            </div>
          )}
          {s.panel === 'start' && (!connection || (s.network === 'live' && s.count > 0)) ? (
            <div className="tb-count" key={s.count}>
              {s.count}
            </div>
          ) : null}
          <div className="tb-notices">
            {(s.notice || s.power.shock > 0 || s.power.spin > 0) &&
              s.panel === 'race' &&
              s.distance < LENGTH - 240 && (
                <div
                  className={
                    'tb-pop ' +
                    (s.notice === 'wall' || s.notice === 'rival' || (s.notice === 'debris' && !s.boost)
                      ? 'tb-danger'
                      : '')
                  }
                  key={s.notice}
                >
                  {s.power.shock > 0
                    ? l('Удар молнии', 'Lightning')
                    : s.power.spin > 0
                      ? l('Занос', 'Spin')
                      : msg[s.notice]}
                  {s.combo > 1 && (s.notice === 'buoy' || s.notice === 'lift') && ' ×' + s.combo}
                </div>
              )}
          </div>
          <div className="tb-steer">
            <button
              className={s.force < 0 ? 'tb-pressed' : ''}
              aria-label={l('Влево', 'Left')}
              onPointerDown={hold('left')}
            >
              <Icon name="left" />
            </button>
            <button
              className={s.force > 0 ? 'tb-pressed' : ''}
              aria-label={l('Вправо', 'Right')}
              onPointerDown={hold('right')}
            >
              <Icon name="right" />
            </button>
          </div>
          <div className={'tb-dash ' + (s.view === 2 ? 'tb-internal ' : '') + (s.boost ? 'tb-fast' : '')}>
            <div className="tb-speed">
              <strong>{s.speed}</strong> {l('км/ч', 'km/h')}
            </div>
            <div
              className="tb-fuel"
              role="meter"
              aria-label={l('Заряд', 'Charge')}
              aria-valuenow={Math.round(100 * s.fuel)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <i style={{ width: s.fuel * 100 + '%' }} />
            </div>
            <div className="tb-dashlabel">
              <span>{s.surge ? l('Супернитро', 'Super boost') : l('Нитро', 'Boost')}</span>
              <span>{Math.round(s.fuel * 100)}%</span>
            </div>
          </div>
          <div className="tb-reminder">
            <span>
              {keyButton('A', 'KeyA', s.force < 0)}
              {keyButton('D', 'KeyD', s.force > 0)}
              {l('руль', 'steer')}
            </span>
            <span>
              {keyButton('W', 'KeyW', s.gas > 0)}
              {keyButton('S', 'KeyS', s.gas < 0)}
              {l('газ / тормоз', 'gas / brake')}
            </span>
            <span>
              {keyButton('Shift', 'ShiftLeft', s.manual)}
              {l('нитро', 'boost')}
            </span>
            <button type="button" onClick={d.useItem}>
              <kbd>E</kbd>
              {l('бонус', 'bonus')}
            </button>
            <button type="button" onClick={d.changeView}>
              <kbd>C</kbd>
              {l('вид', 'view')}
            </button>
          </div>
          <button
            aria-label={l('Турбо', 'Boost')}
            className={'tb-throttle ' + (s.boost ? 'tb-pressed' : '')}
            onPointerDown={hold('boost')}
          >
            <Icon name="bolt" />
          </button>
        </>
      )}
      {result && v && (
        <section className="tb-online-grid">
          <div className="tb-label">
            <Chevron />
            {route} · {model.name}
          </div>
          <h2>
            {!v.pilots[v.me].finish
              ? l('Сход', 'DNF')
              : s.rank === 1
                ? l('Победа', 'Victory')
                : en
                  ? 'P' + s.rank
                  : s.rank + ' место'}
          </h2>
          {board(false)}
          {v.phase !== 'result' ? (
            <p>
              {l('Ждём финиша', 'Waiting for finish')} · {Math.ceil(v.remaining)} {l('с', 's')}
            </p>
          ) : (
            room && <Replay hull={v.race.hull} room={room} busy={friends.busy} l={l} unlock={d.unlock} />
          )}
        </section>
      )}
      {result && !connection && (
        <section className="tb-results">
          <div className="tb-label">
            <Chevron />
            {route} <span /> {model.name}
          </div>
          <h2>{s.rank === 1 ? l('Победа', 'Victory') : en ? 'P' + s.rank : s.rank + ' место'}</h2>
          <div className="tb-final-time">{stamp(s.time)}</div>
          <div className="tb-final-record">
            {s.newBest ? l('Новый рекорд', 'Personal best') : l('Рекорд', 'Best') + ' ' + stamp(s.best)}
          </div>
          <div className="tb-splits">
            {s.splits.map((v, i) => (
              <span key={i}>
                {l('Круг', 'Lap')} {i + 1} ·{' '}
                {stampMs(Math.floor(v * 1000) - Math.floor((s.splits[i - 1] ?? 0) * 1000))}
              </span>
            ))}
          </div>
          <div className="tb-stats">
            <span>
              {l('Заряды', 'Gates')}
              <b>
                {s.gates} / {courses[s.track].charges.length}
              </b>
            </span>
            <span>
              {l('Прыжки', 'Jumps')}
              <b>
                {s.jumps} / {courses[s.track].jumps.length}
              </b>
            </span>
            <span>
              {l('Серия', 'Combo')}
              <b>×{s.highest}</b>
            </span>
          </div>
          <div className="tb-cta">
            {begin}
            <button className="tb-minor" onClick={d.menu}>
              {l('В меню', 'Menu')}
            </button>
          </div>
        </section>
      )}
      {(help || paused) && (
        <section className="tb-sheet">
          <h2>
            {help
              ? l('Как играть', 'How to play')
              : connection
                ? l('Гонка идёт', 'Race in progress')
                : l('Пауза', 'Paused')}
          </h2>
          {help ? (
            <p>
              {l(
                'Обгони пять катеров. Разгон автоматический. W добавляет газ, S притормаживает.',
                'Beat five rivals. Auto throttle is on. Press W for more gas or S to brake.',
              )}
            </p>
          ) : (
            <div className="tb-pause-time">
              {s.rank} / {s.positions.length} · {stamp(s.time)}
            </div>
          )}
          <div className="tb-tips">
            <div>
              <b>E</b>
              <span>
                {l(
                  'Бери «?» на воде. Нажми E или значок бонуса, чтобы его применить.',
                  'Catch a ? on the water. Use E or tap the power icon to activate.',
                )}
              </span>
            </div>
            <div>
              <b>← →</b>
              <span>
                {l('Рули стрелками, A и D или веди пальцем.', 'Steer with arrows, A and D or drag a finger.')}
              </span>
            </div>
            <div>
              <b>
                <Icon name="bolt" />
              </b>
              <span>
                {l(
                  'Зажми Shift, пробел или молнию. Нитро пробивает барьеры без потери скорости.',
                  'Hold Shift, space or the bolt to boost through barriers.',
                )}
              </span>
            </div>
            <div>
              <b>
                <Icon name="next" />
              </b>
              <span>
                {l(
                  'Оранжевые стрелки сильнее нитро. Голубые трамплины дают прыжок и заряд.',
                  'Orange pads beat nitro. Blue ramps launch you and recharge your tank.',
                )}
              </span>
            </div>
            <div>
              <b>
                <Icon name="cam" />
              </b>
              <span>
                {l('Клавиша C или камера меняет вид.', 'Press C or tap the camera to change view.')}
              </span>
            </div>
          </div>
          <details className="tb-guide">
            <summary>{l('Все бонусы', 'All powers')}</summary>
            {Object.values(labels).map((text, i) => (
              <div key={text[1]}>
                <Thumbnail index={i} />
                <p>
                  <strong>{text[+en]}</strong> · {descriptions[i]}
                </p>
              </div>
            ))}
          </details>
          <div className="tb-cta">
            {paused ? (
              <button className="tb-main" onClick={d.resume}>
                {l('Продолжить', 'Resume')}
                <Icon name="next" />
              </button>
            ) : (
              <button className="tb-main" onClick={d.menu}>
                {l('Понятно', 'Got it')}
                <Icon name="next" />
              </button>
            )}
            {paused && !connection && (
              <button className="tb-minor" onClick={d.menu}>
                {l('В меню', 'Menu')}
              </button>
            )}
          </div>
          {paused && !connection && (
            <button className="tb-link" onClick={d.start}>
              {l('Начать заново', 'Restart')}
            </button>
          )}
        </section>
      )}
    </main>
  );
  return friends || connection ? createPortal(content, document.body) : content;
}
