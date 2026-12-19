import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import '@fontsource/roboto-condensed/latin-700.css';
import '@fontsource/roboto-condensed/cyrillic-700.css';
import { Session } from './session';
import { clock, left, selectOnMap } from './hud';
import {
  core,
  W,
  capacity,
  load,
  bill,
  totals,
  HZ,
  metals,
  hues,
  paints,
  value,
  offer,
  Y,
  unlocks,
  price,
  type Tool,
  type Pilot,
} from './mine';
import type { RoomLink } from './network';
import './game.css';
type Language = 'ru' | 'en';
type Props = {
  lang: Language;
  connection?: RoomLink;
  resultActions?: (language: Language) => ReactNode;
  rooms?: (language: Language) => ReactNode;
};
const labels = {
  scan: ['Радар', 'Radar', 'E'],
  blast: ['Взрыв', 'Blast', 'B'],
  grab: ['Захват', 'Grapple', 'G'],
  brace: ['Опоры', 'Prop', 'F'],
  pump: ['Насос', 'Pump', 'R'],
};
const descriptions = [
  ['Бур', 'Cutter', 'Быстрее врезается в породу', 'Cuts rock faster'],
  ['Вагоны', 'Carts', 'Ещё два места для руды', 'Two extra loads'],
  ['Мотор', 'Engine', 'Быстрее в тоннелях', 'Faster travel'],
  ['Георадар', 'Scanner', 'Шире обзор и радиус импульса', 'Longer vision and pulse range'],
  ['Броня', 'Armour', 'Ещё 6 с защиты после кражи', '6 more seconds of protection after theft'],
];
const text: Record<string, string[]> = {
  locked: ['До вскрытия смотри карту', 'Check the map for opening time'],
  poor: ['Нужна ещё одна доставка', 'Make another delivery'],
  upgrade: ['Улучшение установлено', 'Upgrade fitted'],
  scanned: ['Разведка нанесена на карту', 'Scan added to map'],
  below: ['Сначала спустись', 'Descend first'],
  safe: ['Тоннель укреплён', 'Tunnel secured'],
  adjacent: ['Выбери соседнюю стену или проход', 'Pick an adjacent wall or passage'],
  protected: ['Здесь опоры или машина', 'Occupied or reinforced'],
  closed: ['Проход завален', 'Passage blocked'],
  open: ['Забери руду в проходе', 'Collect any loose ore'],
  water: ['Нужен тоннель рядом', 'Pick a nearby tunnel'],
  flood: ['Проход затоплен', 'Passage flooded'],
  dry: ['Вода откачана', 'Drained'],
  miss: ['Нужен свободный вагон и цель рядом', 'Need space and a nearby exposed rival'],
  blocked: ['Скала мешает захвату', 'Rock blocks the cable'],
  range: ['Захват достаёт на два шага', 'Grapple reaches two steps'],
  sent: ['Передано', 'Handed over'],
  received: ['От напарника', 'From teammate'],
  handoffMiss: ['Нужен груз и напарник с местом под землёй', 'Carry ore to an ally with room underground'],
  robbed: ['Украли', 'Lost'],
  stole: ['Перехват', 'Stolen'],
  full: ['Груз полон · пора на базу', 'Full · head home'],
  found: ['Добыто', 'Mined'],
  sold: ['Зачислено', 'Delivered'],
};
function message(s: Session) {
  const i = s.lang === 'ru' ? 0 : 1,
    p = s.p,
    m = s.view;
  const tx = (a: string, b: string) => (i ? b : a);
  if (s.retry) return tx('Попробуй ещё раз · ', 'Try again · ') + lesson(s, i);
  if (s.tutorial) return lesson(s, i);
  if (s.tool === 'blast')
    return tx('Соседняя стена — вскрыть, тоннель — завалить', 'Adjacent rock opens, open passage collapses');
  if (s.tool === 'grab')
    return m.rigs.some((q) => q !== p && q.team === p.team)
      ? tx(
          'До 2 шагов · соперник — отнять, союзник — передать',
          'Within 2 steps · steal from rival, give to ally',
        )
      : tx('Выбери чужую машину или вагон в двух шагах', 'Tap a rival or cart within two steps');
  if (s.tool === 'pump')
    return tx('Выбери воду или пустой проход в двух шагах', 'Tap water or tunnel within two steps');
  if (m.tick - p.when < 47 && p.notice) {
    const amount =
      p.notice === 'sold'
        ? ' +' + p.amount
        : ['stole', 'robbed', 'found', 'sent', 'received'].includes(p.notice)
          ? ' · ' + metals[p.amount][i]
          : '';
    return (text[p.notice]?.[i] ?? '') + amount;
  }
  if (m.fault.length)
    return (
      tx('Обвал через ', 'Cave-in in ') +
      Math.ceil((m.quake - m.tick) / HZ) +
      tx(' с · укрепи проход', ' s · use props')
    );
  if (m.tick > 1740 * HZ && p.ore.length) return tx('Конец смены! Возвращайся', 'Shift ending! Return now');
  if (core(p)) return tx('Сердце жилы! Тебя видно. На базу', 'Core aboard! You are visible. Go home');
  if (p.ore.length === capacity(p)) return text.full[i];
  if (p.score === 0 && !p.ore.length)
    return p.pos === p.base && m.tiles[p.base + W] === 5
      ? tx('Нажми на медь под машиной', 'Tap the copper under the drill')
      : tx('Выбери цветную руду или включи радар', 'Pick coloured ore or use Radar');
  if (!p.score) return tx('Отвези руду на базу', 'Take the ore home');
  if (!p.gear.some(Boolean) && p.cash >= 85)
    return tx('Открой мастерскую · очки сохранятся', 'Try an upgrade · points are safe');
  if (m.tick - p.cool.scan + 24 * HZ < 7 * HZ)
    return tx('Радар активен · открой карту', 'Radar active · open the map');
  const t = m.loose[s.hover]?.at(-1) ?? m.tiles[s.hover];
  if (value[t]) return metals[t][i] + ' · ' + price(m.tick, t);
  const marked = m.rigs.find((q) => q.team !== p.team && core(q));
  if (marked)
    return (
      tx('Сердце везёт ', 'Core carrier · ') + marked.name.slice(0, 12) + tx(' · смотри карту', ' · see map')
    );
  const rare = m.vaults.find((j) => m.tiles[j] >= 12);
  if (rare) return tx('Сердце жилы · карта · +', 'Core · map · +') + value[m.tiles[rare]];
  const v = unlocks.find((n) => n > m.tick / HZ);
  return v
    ? tx('Вскрытие через ', 'Seam opens in ') + clock(Math.ceil(v - m.tick / HZ))
    : tx('Глубокая жила открыта', 'Deep seam is open');
}
function lesson(s: Session, i: number) {
  return (
    [
      ['Нажми на зелёную медь под машиной', 'Tap green copper below the drill'],
      ['Верни груз кнопкой «На базу»', 'Deliver the load with Home'],
      ['Открой мастерскую и купи улучшение', 'Open Upgrades and buy a part'],
      ['Включи радар для поиска жил', 'Use Radar to reveal more ore'],
      ['Нажми на подсвеченное золото', 'Select the gold in the frame'],
      ['Верни золото на базу', 'Take the gold home'],
    ][s.lesson]?.[i] ?? ''
  );
}
export default function Game({ lang, rooms, resultActions, connection }: Props) {
  const [s] = useState(() => {
    const a = new Session();
    a.lang = lang;
    a.link = connection;
    return a;
  });
  const canvas = useRef<HTMLCanvasElement>(null),
    over = useRef<HTMLCanvasElement>(null),
    map = useRef<HTMLCanvasElement>(null);
  const [, redraw] = useReducer((x) => x + 1, 0);
  const [count, countTo] = useState(2),
    [level, setLevel] = useState<NonNullable<Pilot['bot']>>('easy');
  useEffect(() => s.mount(canvas.current!, over.current!, () => map.current, redraw), [s]);
  useEffect(() => {
    if (connection?.finished) s.feed?.finish();
  }, [s, connection?.finished]);
  const i = s.lang === 'ru' ? 0 : 1,
    t = (a: string, b: string) => (i ? b : a);
  const { p, view: m, panel } = s;
  const scores = totals(m),
    ranking = Object.keys(scores)
      .map(Number)
      .sort((a, b) => scores[b] - scores[a]);
  const place = ranking.filter((k) => scores[k] > scores[p.team]).length + 1;
  const gap = scores[p.team] - (scores[ranking.find((k) => k !== p.team) ?? p.team] ?? 0);
  const pay = offer(m.tick),
    lessonStyle = s.tutorial ? ' lesson' : '';
  const close = () => s.choose('play');
  const paused = () => s.choose(panel === 'play' ? 'pause' : 'play');
  const gameLink = <a href="/games">{t('Все игры', 'All games')}</a>;
  const sound = (
    <button aria-pressed={s.on} onClick={() => s.toggleSound()}>
      {s.on ? t('Звук вкл', 'Sound on') : t('Звук выкл', 'Sound off')}
    </button>
  );
  const languages = (
    <button
      onClick={() => {
        s.lang = i ? 'ru' : 'en';
        redraw();
      }}
    >
      {i ? 'RU' : 'EN'}
    </button>
  );
  const openShop = () => {
    if (s.tutorial && s.lesson !== 2) {
      s.retry = true;
      redraw();
      return;
    }
    s.choose('shop');
  };
  const button = (a: Tool) => {
    const seconds = Math.ceil((p.cool[a] - m.tick) / HZ);
    return (
      <button
        key={a}
        data-act={a}
        aria-pressed={s.tool === a}
        className={a === 'scan' && s.lesson === 3 ? 'shine' : ''}
        disabled={seconds > 0}
        onClick={() => s.use(a)}
      >
        <kbd>{labels[a][2]}</kbd>
        {labels[a][i]}
        {seconds > 0 && <em>{seconds}</em>}
      </button>
    );
  };
  const legend = (
    <div className="gv-legend">
      {metals.slice(3, 9).map((a, j) => (
        <span key={j} style={{ color: hues[j + 3] }}>
          {a[i]} {value[j + 3]}
        </span>
      ))}
    </div>
  );
  return (
    <div className="gv" data-screen={panel} lang={s.lang}>
      <canvas className="gv-world" ref={canvas} />
      <canvas
        className="gv-hud"
        ref={over}
        onPointerMove={(e) => {
          s.hover = s.pick(e.clientX, e.clientY);
        }}
        onPointerLeave={() => (s.hover = -1)}
        onPointerDown={(e) => {
          if (e.button === 0) s.target(s.pick(e.clientX, e.clientY));
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          s.tool = null;
          redraw();
        }}
      />
      {s.intro ? (
        <div className="gv-entrance">
          <div className="gv-menu-head">
            {gameLink}
            {languages}
            {sound}
          </div>
          <div className="gv-intro">
            {panel === 'error' ? (
              <>
                <h2>{t('Не удалось открыть шахту', 'Mine unavailable')}</h2>
                <p>
                  {t(
                    'Проверь поддержку WebGL 2 и подключение.',
                    'Check WebGL 2 support and your connection.',
                  )}
                </p>
                <button onClick={() => location.reload()}>{t('Повторить', 'Try again')}</button>
              </>
            ) : panel === 'setup' ? (
              <>
                <h2>{t('Новая смена', 'New shift')}</h2>
                <p>{t('Соперники', 'Rivals')}</p>
                <div className="gv-row">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} aria-pressed={count === n} onClick={() => countTo(n)}>
                      {n}
                    </button>
                  ))}
                </div>
                <p>{t('Сила ботов', 'Bot skill')}</p>
                <div className="gv-row">
                  {(['easy', 'normal', 'hard'] as const).map((a, j) => (
                    <button key={a} aria-pressed={level === a} onClick={() => setLevel(a)}>
                      {
                        [
                          ['Легко', 'Easy'],
                          ['Обычно', 'Normal'],
                          ['Сложно', 'Hard'],
                        ][j][i]
                      }
                    </button>
                  ))}
                </div>
                {s.saved && <p>{t('Новая смена заменит сохранённую.', 'This replaces your saved shift.')}</p>}
                <button className="primary" onClick={() => s.start(level, count)}>
                  {t('Начать смену', 'Start shift')}
                </button>
                <button onClick={() => s.choose('menu')}>{t('Назад', 'Back')}</button>
              </>
            ) : (
              <>
                <small>{t('ШАХТА № 07   /   30 МИНУТ', 'MINE 07   /   30 MINUTES')}</small>
                <h1>
                  {t('ЗОЛОТАЯ', 'GOLD')}
                  <br />
                  <strong>{t('ЖИЛА', 'VEIN')}</strong>
                </h1>
                <p>
                  {t(
                    'Пробей путь к руде. Доставь на базу больше, чем соперники.',
                    'Dig for ore. Deliver the richest haul before the shift ends.',
                  )}
                </p>
                {!s.ready ? (
                  <p role="status">{t('Спускаем буровую…', 'Lowering the drill…')}</p>
                ) : (
                  <>
                    {s.saved && (
                      <button className="primary" onClick={() => s.start()}>
                        {t('Продолжить', 'Continue')} · {left(s.saved)}
                      </button>
                    )}
                    <button className={s.saved ? '' : 'primary'} onClick={() => s.choose('setup')}>
                      {t('С ботами', 'Play bots')}
                    </button>
                    <a
                      href="/rooms?game=gold-vein"
                      onClick={() => {
                        try {
                          localStorage.setItem('iva.portal.language', s.lang);
                        } catch {
                          /* storage unavailable */
                        }
                      }}
                    >
                      {t('С друзьями', 'With friends')}
                    </a>
                    <button onClick={() => s.start(undefined, 0, true)}>
                      {t('Обучение', 'Learn to play')}
                    </button>
                    {rooms?.(s.lang)}
                  </>
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="gv-top">
            <button className="gv-time" onClick={paused} aria-label={t('Меню', 'Menu')}>
              <span>Ⅱ</span> {s.tutorial ? t('Урок', 'Lesson') : left(m)}
            </button>
            <button className="gv-score" onClick={() => s.choose('scores')}>
              <small>{t('Сдано', 'Bank')}</small> {scores[p.team]}
            </button>
            <div className="gv-load">
              <small>
                {t('Груз', 'Load')} {p.ore.length}/{capacity(p)}
              </small>{' '}
              +{load(p, m.tick)}
            </div>
            <button className="gv-up" data-act="shop" onClick={openShop}>
              <small>{t('Мастерская', 'Upgrades')}</small> {p.cash}
            </button>
          </div>
          {panel === 'play' && (
            <>
              <div className="gv-compass">
                <button data-act="map" onClick={() => s.choose('map')}>
                  <canvas ref={map} />
                  <span>
                    {t('Карта', 'Map')} · {Math.max(0, Y(p.pos) - 1) * 5} {t('м', 'm')}
                  </span>
                </button>
                <div className="gv-prices" style={{ color: hues[pay] }}>
                  {metals[pay][i]} ×3 · {clock(180 - (Math.floor(m.tick / HZ) % 180))}
                </div>
                {!s.tutorial && ranking.length > 1 && (
                  <div
                    className="gv-prices gv-place"
                    title={t(
                      'Место и отрыв от ближайшего соперника в борьбе за первое место',
                      'Rank and margin against the best opposing team',
                    )}
                  >
                    {place}/{ranking.length} · {gap > 0 ? '+' : ''}
                    {gap}
                  </div>
                )}
              </div>
              <div className="gv-zoom">
                <button
                  onClick={() => {
                    s.zoom = s.zoom >= 1.25 ? 0.75 : s.zoom + 0.25;
                    redraw();
                  }}
                  aria-label={t('Масштаб', 'Zoom')}
                >
                  {Math.round(100 / s.zoom)}%
                </button>
              </div>
              <div className={'gv-message' + lessonStyle} role="status">
                {s.tutorial && <b>{s.lesson + 1}/6 </b>}
                {s.saveWarning ? t('Не удалось сохранить', 'Save unavailable') : message(s)}
              </div>
              <div className="gv-controls">
                {button('scan')}
                {button('blast')}
                {button('grab')}
                {button('brace')}
                {button('pump')}
                <button data-act="stop" onClick={() => s.action('stop')}>
                  <kbd>X</kbd>
                  {t('Стоп', 'Stop')}
                </button>
                <button data-act="home" className="primary" onClick={() => s.action('home')}>
                  <kbd>␣</kbd>
                  {t('На базу', 'Home')}
                </button>
              </div>
              <div className="gv-keys">
                {t('Ход · мышь или ', 'Move · click or ')}
                {Array.from('WASD', (key) => (
                  <kbd key={key} className={s.direction === key ? 'held' : ''}>
                    {key}
                  </kbd>
                ))}
                {t(
                  '   /   M карта   /   U мастерская   /   Esc меню',
                  '   /   M map   /   U upgrades   /   Esc menu',
                )}
              </div>
            </>
          )}
          {panel !== 'play' && (
            <div className="gv-dim">
              <section className={'gv-card gv-' + panel}>
                {panel !== 'result' && panel !== 'lessonEnd' && (
                  <button className="gv-close" aria-label={t('Закрыть', 'Close')} onClick={close}>
                    ×
                  </button>
                )}
                {panel === 'map' && (
                  <>
                    <h2>{t('План выработок', 'Mine survey')}</h2>
                    <p>
                      {t(
                        'Нажми на место, чтобы проложить маршрут. На закрытых жилах идёт отсчёт.',
                        'Tap a destination to set a route. Timers show when seams open.',
                      )}
                    </p>
                    <canvas
                      ref={map}
                      onPointerDown={(e) => {
                        const j = selectOnMap(e.currentTarget, e.clientX, e.clientY, m);
                        close();
                        s.target(j);
                      }}
                    />
                    {legend}
                    <p>
                      {t(
                        'Розовое кольцо — везут сердце жилы. При перехвате оно достанется тебе. Красные клетки — риск обвала.',
                        'Pink ring marks the core carrier. Grapple to steal it first. Red marks cave-ins.',
                      )}
                    </p>
                  </>
                )}
                {panel === 'shop' && (
                  <>
                    <h2>{t('Мастерская', 'Upgrades')}</h2>
                    <p>
                      {t('В кошельке', 'Cash')} <strong>{p.cash}</strong> ·{' '}
                      {t('Покупки не уменьшают счёт', 'Your score is safe')}
                    </p>
                    {descriptions.map((a, j) => (
                      <button
                        key={j}
                        className="gv-part"
                        disabled={bill(p, j) > p.cash}
                        onClick={() => s.action('buy', j)}
                      >
                        <span>
                          {a[i]} · {p.gear[j]}/3<small>{a[i + 2]}</small>
                        </span>
                        <strong>{bill(p, j) === Infinity ? '✓' : bill(p, j)}</strong>
                      </button>
                    ))}
                  </>
                )}
                {panel === 'pause' && (
                  <>
                    <h2>{connection ? t('Смена идёт', 'Still running') : t('Пауза', 'Paused')}</h2>
                    <button className="primary" onClick={close}>
                      {t('Продолжить', 'Continue')}
                    </button>
                    <button onClick={() => s.choose('help')}>{t('Как играть', 'How to play')}</button>
                    <div className="gv-row">
                      {sound}
                      {languages}
                    </div>
                    {!s.tutorial && (
                      <button
                        disabled={!p.ore.length}
                        onClick={() => {
                          s.action('drop');
                          close();
                        }}
                      >
                        {t('Сбросить последний груз', 'Drop last load')}
                      </button>
                    )}
                    {connection ? (
                      <>
                        {rooms?.(s.lang)}
                        <a href="/rooms">{t('К комнатам', 'Rooms')}</a>
                      </>
                    ) : (
                      <>
                        {s.tutorial && (
                          <button onClick={() => s.start(undefined, 0, true)}>
                            {t('Повторить урок', 'Retry lesson')}
                          </button>
                        )}
                        <button onClick={() => s.menu()}>
                          {s.tutorial
                            ? t('Выйти из урока', 'Leave lesson')
                            : t('Сохранить и выйти', 'Save and exit')}
                        </button>
                      </>
                    )}
                  </>
                )}
                {panel === 'help' && (
                  <>
                    <h2>{t('Добыча', 'How to mine')}</h2>
                    <p>
                      {t(
                        'Нажми на руду или удерживай WASD. Машина сама бурит путь. В тоннеле она быстрее. «На базу» ведёт к союзному подъёмнику.',
                        'Tap ore or hold WASD. The drill cuts its own path. Tunnels are faster. Home routes you to a friendly lift.',
                      )}
                    </p>
                    {legend}
                    <p>
                      {t(
                        'Каждые 3 минуты меняется заказ ×3. Цена определяется при сдаче. Грузы в пути к концу смены сгорают.',
                        'The ×3 order changes every 3 minutes. Prices lock on delivery. Cargo left underground at the end is lost.',
                      )}
                    </p>
                    <p>
                      {t(
                        'Радар открывает карту. Взрыв вскрывает соседнюю породу или заваливает пустой тоннель. Опоры защищают здесь и по соседству.',
                        'Radar reveals the map. Blast an adjacent wall to open it, or a tunnel to block it. Props protect this spot and its neighbours.',
                      )}
                    </p>
                    <p>
                      {t(
                        'Захват действует через два шага по тоннелю. Выбери соперника или его вагон, чтобы украсть груз. Выбери союзника под землёй, чтобы передать свой. Сердце жилы переходит первым. Насос осушает или затапливает проход, вода замедляет ход.',
                        'Grapple reaches two steps through open tunnels. Target a rival or cart to steal, or a teammate underground to hand over cargo. Cores go first. Pump drains or floods tunnels. Water slows you down.',
                      )}
                    </p>
                    <p>
                      {t(
                        'Обвалы приносят новую руду. На 8-й, 17-й и 25-й минутах откроются сердца жилы за 3000, 5000 и 8000. Перевозчика видят все. Победит команда с наибольшей суммой доставок.',
                        'Quakes expose new ore. At minutes 8, 17 and 25 cores worth 3000, 5000 and 8000 appear. Their carriers are visible to all. The team with the largest delivered total wins.',
                      )}
                    </p>
                    <button onClick={() => s.choose('pause')}>{t('Назад', 'Back')}</button>
                  </>
                )}
                {panel === 'lessonEnd' && (
                  <>
                    <h2>{t('Первые две доставки', 'Two deliveries')}</h2>
                    <p>
                      {t('Ты сдал руду на', 'You banked')} {p.score}.{' '}
                      {t(
                        'В полной смене выигрывает тот, кто сдаст больше за 30 минут.',
                        'In a full shift, bank the most in 30 minutes to win.',
                      )}
                    </p>
                    <button className="primary" onClick={() => s.menu()}>
                      {t('В меню', 'Main menu')}
                    </button>
                    <button onClick={() => s.start(undefined, 0, true)}>
                      {t('Повторить урок', 'Retry lesson')}
                    </button>
                  </>
                )}
                {(panel === 'result' || panel === 'scores') && (
                  <>
                    <h2>
                      {panel === 'scores'
                        ? t('Добыча команд', 'Standings')
                        : scores[p.team] !== scores[ranking[0]]
                          ? t('Смена окончена', 'Shift over')
                          : scores[p.team] === scores[ranking[1]]
                            ? t('Ничья', 'Draw')
                            : t('Победа', 'Victory')}
                    </h2>
                    {ranking.map((team, j) => (
                      <div className="gv-rank" key={team}>
                        <b>{j + 1}</b>
                        <span>
                          {m.rigs
                            .filter((q) => q.team === team)
                            .map((q) => (
                              <span key={q.id} style={{ color: paints[q.id % 6] }}>
                                {q.name}
                                {q.bot ? ' · ' + t('бот', 'bot') : ''}
                                {q.id === s.me ? ' ◀' : ''}{' '}
                              </span>
                            ))}
                        </span>
                        <strong>{scores[team]}</strong>
                      </div>
                    ))}
                    <p>
                      {t('Рейсы', 'Trips')} {p.trips} · {t('Перехваты', 'Steals')} {p.stolen} ·{' '}
                      {t('В пути', 'In transit')} {load(p, m.tick)}
                    </p>
                    {panel === 'result' &&
                      (connection ? (
                        <>
                          {resultActions?.(s.lang)}
                          <a href="/rooms">{t('Мои комнаты', 'Rooms')}</a>
                        </>
                      ) : (
                        <>
                          <button
                            className="primary"
                            onClick={() => s.start(m.rigs[1].bot, m.rigs.length - 1)}
                          >
                            {t('Реванш', 'Rematch')}
                          </button>
                          <button onClick={() => s.menu()}>{t('В меню', 'Main menu')}</button>
                        </>
                      ))}
                  </>
                )}
              </section>
            </div>
          )}
          {s.status && (
            <div className="gv-dim">
              <section className="gv-card">
                <h2>
                  {s.status === 'moved'
                    ? t('Игра открыта в другой вкладке', 'Playing in another tab')
                    : s.status === 'offline'
                      ? t('Восстанавливаем связь…', 'Reconnecting…')
                      : t('Спускаемся…', 'Descending…')}
                </h2>
                <button onClick={() => location.reload()}>{t('Подключиться', 'Reconnect')}</button>
                <a href="/rooms">{t('К комнатам', 'Rooms')}</a>
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
