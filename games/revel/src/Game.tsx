import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import '@fontsource/roboto-condensed/latin-700.css';
import '@fontsource/roboto-condensed/cyrillic-700.css';
import '@fontsource/golos-text/latin-400.css';
import '@fontsource/golos-text/cyrillic-400.css';
import {
  capacity,
  capital,
  colors,
  END,
  FINALE,
  here,
  HZ,
  isStage,
  near,
  season,
  nextStar,
  showValue,
  totals,
  venue,
} from './engine';
import { clock, hint, name, address, melodies } from './labels';
import { Market } from './Market';
import { Business } from './Business';
import { Session } from './session';
import type { RoomLink } from './network';
import './revel.css';

type Language = 'ru' | 'en';
type Props = {
  lang: Language;
  connection?: RoomLink;
  rooms?: (lang: Language) => ReactNode;
  resultActions?: (lang: Language) => ReactNode;
};
const icons = {
  play: 'M8 18V5l12-3v13M8 9l12-3 M8 18a3 2.5 0 1 1-6 0a3 2.5 0 1 1 6 0 M20 15a3 2.5 0 1 1-6 0a3 2.5 0 1 1 6 0',
  show: 'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  dash: 'M3 5l7 7-7 7m9-14 7 7-7 7',
  book: 'M2 9l10-6 10 6zM5 12v6m4-6v6m6-6v6m4-6v6M2 21h20',
  market: 'M2 7h20l-5-4m5 14H2l5 4',
  map: 'M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3z M9 3v15M15 6v15',
  pause: 'M7 4h3v16H7zM14 4h3v16h-3z',
  crowd:
    'M15 7a3 3 0 1 1-6 0a3 3 0 1 1 6 0 M5 20a7 7 0 0 1 14 0zM3 7a2 2 0 1 0 4 0M17 7a2 2 0 1 0 4 0M1 17q0-5 4-5m14 0q4 0 4 5',
  coin: 'M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 6l4 6-4 6-4-6z',
  zoom: 'M14 14l7 7M16 9a7 7 0 1 1-14 0a7 7 0 1 1 14 0M6 9h6M9 6v6',
  close: 'M5 5l14 14m0-14L5 19',
};
function Icon({ kind }: { kind: keyof typeof icons }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[kind]} />
    </svg>
  );
}
function Crest() {
  return (
    <svg
      className="rv-crest"
      aria-hidden="true"
      viewBox="0 0 260 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
    >
      {[1, -1].map((n) => (
        <g key={n} transform={'translate(130 0) scale(' + n + ' 1)'}>
          <path d="M0 43Q25 37 40 14Q16 17 0 43M0 43Q18 32 19 6Q6 16 0 43M0 43V1L-5 15Z" />
          <path d="M14 42Q28 26 57 30T112 32L79 37Q45 30 14 42Z" />
          <path d="M22 40Q47 27 57 41Q52 47 48 41Q45 36 58 34M122 29l-4 4 4 4 4-4z" />
          <path d="M10 44Q31 19 73 20Q31 20 10 44M29 42L44 36M34 44L45 40" />
        </g>
      ))}
    </svg>
  );
}
export default function Game({ lang, rooms, resultActions, connection }: Props) {
  const [s] = useState(() => new Session(lang, connection));
  const [, redraw] = useReducer((x) => x + 1, 0);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => s.mount(canvas.current!, redraw), [s]);
  useEffect(() => {
    if (connection?.finished) s.feed?.finish();
  }, [connection?.finished, s]);
  const i = s.lang === 'en' ? 1 : 0,
    t = (ru: string, en: string) => (i ? en : ru);
  const a = s.state,
    p = s.player,
    v = venue(a, p),
    panel = s.panel,
    learn = s.tut >= 0;
  const scores = totals(a),
    leaders = [...a.players].sort((x, y) => scores[y.id] - scores[x.id]);
  const place = 1 + new Set(leaders.filter((q) => scores[q.id] > scores[p.id]).map((q) => q.team)).size;
  const wait = (tick: number) => Math.max(0, Math.ceil((tick - a.tick) / HZ));
  const open = (dest: 'book' | 'market' | 'ranks') => {
    if (learn) {
      s.retry = true;
      redraw();
    } else s.choose(dest);
  };
  const listen = (
    <button
      aria-pressed={s.audio.enabled}
      onClick={() => {
        s.audio.toggle();
        redraw();
      }}
    >
      {s.audio.enabled ? t('Звук вкл', 'Sound on') : t('Звук выкл', 'Sound off')}
    </button>
  );
  const language = (
    <button
      onClick={() => {
        s.lang = i ? 'ru' : 'en';
        redraw();
      }}
    >
      {i ? 'RU' : 'EN'}
    </button>
  );
  const home = <a href="/games">{t('Все игры', 'All games')}</a>;
  const settings = (
    <div className="rv-line">
      {language}
      {listen}
      <button onClick={() => s.choose('rules')}>{t('Правила', 'Rules')}</button>
    </div>
  );
  const close = () =>
    s.choose(panel === 'rules' ? s.parent : panel === 'reset' || panel === 'settings' ? 'menu' : 'play');
  const bids = a.bids.filter((b) => b.to === s.me).length,
    canShow = v && (isStage(v) || p.gear[2] > 0) && p.crowd >= 10 && v.until <= a.tick;
  const spotlight = a.star >= 0 ? a.sites[a.star] : a.sites[nextStar(a.tick)];
  const starTime = season - (a.tick % season);
  const title =
    leaders.some((q) => q.team !== p.team && scores[q.id] === scores[p.id]) && place === 1
      ? t('Ничья', 'Tie')
      : place === 1
        ? t('Победа!', 'Victory!')
        : t('Место ', 'Place ') + place;
  const grade = ['easy', 'normal', 'hard'] as const;
  return (
    <div className="rv" lang={s.lang} data-screen={panel}>
      <canvas
        className="rv-canvas"
        ref={canvas}
        aria-label={t('Карнавальные улицы', 'Carnival streets')}
        onPointerDown={(e) => {
          if (panel === 'play' && !s.status && e.button === 0) s.point(e.clientX, e.clientY);
        }}
        onContextMenu={(e) => e.preventDefault()}
      />
      {s.fallback && !s.menu && (
        <div className="rv-board">
          {a.sites.map((b) => (
            <button
              key={b.id}
              aria-pressed={b.id === p.target}
              onClick={() => s.request({ act: 'go', at: b.id })}
            >
              {name(b, i)}
              <br />
              {b.fans}{' '}
              {a.players.map((q) =>
                here(q) === b.id ? (
                  <span key={q.id} style={{ color: colors[q.id] }}>
                    ●{q.crowd}
                  </span>
                ) : null,
              )}
            </button>
          ))}
        </div>
      )}
      {panel === 'menu' && !s.status && (
        <div className="rv-entry">
          <main>
            <Crest />
            <h1>REVEL</h1>
            <div className="rv-strap">{t('Ночной карнавал', 'Carnival after dark')}</div>
            <p>
              {t(
                'Соберите публику, дайте шоу и станьте богаче соперников за 30 минут.',
                'Gather a crowd, stage a show and become the richest band in 30 minutes.',
              )}
            </p>
            <nav>
              {s.saved && (
                <button className="rv-gold" onClick={() => s.start('continue')}>
                  {t('Продолжить', 'Continue')} · {clock(END - s.saved.tick)}
                </button>
              )}
              <button className={s.saved ? '' : 'rv-gold'} onClick={() => s.choose('settings')}>
                {t('Играть с ботами', 'Play with bots')}
              </button>
              <div className="rv-line">
                <button onClick={() => s.start('learn')}>{t('Обучение', 'Tutorial')}</button>
                <a href="/rooms?game=revel">{t('С друзьями', 'With friends')}</a>
              </div>
              {rooms?.(s.lang)}
            </nav>
            {settings}
            {home}
          </main>
        </div>
      )}
      {panel === 'play' && !s.status && (
        <>
          <div className="rv-top">
            <button
              className="rv-scores"
              aria-label={t('Капитал и соперники', 'Capital and rivals')}
              onClick={() => open('ranks')}
            >
              <span style={{ color: colors[p.id] }}>◆ {learn ? t('Урок', 'Lesson') : '#' + place}</span>
              <span>
                <Icon kind="coin" />
                {p.cash}
              </span>
              <span>
                <Icon kind="crowd" />
                {p.crowd}
                <small>/{capacity(p)}</small>
              </span>
            </button>
            <div className="rv-clock">{learn ? s.tut + 1 + ' / 4' : clock(END - a.tick)}</div>
            {!learn && !s.fallback && (
              <button
                className="rv-zoom"
                aria-label={t('Крупный план', 'Close view')}
                title={t('Крупный план · V', 'Close view · V')}
                aria-pressed={s.close && !s.map}
                onClick={() => {
                  s.close = s.map || !s.close;
                  s.map = false;
                  redraw();
                }}
              >
                <Icon kind="zoom" />
              </button>
            )}
            <button
              aria-label={t('Карта', 'Map')}
              className="rv-map"
              aria-pressed={s.map}
              onClick={() => {
                s.map = !s.map;
                redraw();
              }}
            >
              <Icon kind="map" />
              <span>{s.map ? t('Ближе', 'Zoom') : t('Карта', 'Map')}</span>
            </button>
            <button className="rv-pause" aria-label={t('Меню', 'Menu')} onClick={() => s.choose('pause')}>
              <Icon kind="pause" />
            </button>
          </div>
          {!learn && !s.map && !s.fallback && p.shows > 0 && (a.star >= 0 || a.tick < END - season) && (
            <button
              className="rv-star"
              onClick={() => {
                s.map = false;
                s.request({ act: 'go', at: spotlight.id });
              }}
            >
              {a.star >= 0 ? '★ ×2' : t('Скоро', 'Next')} · {address(spotlight)} ·{' '}
              {melodies[a.star >= 0 ? a.festival : (a.festival % 3) + 1]} ·{' '}
              {a.star >= 0 ? t('50 зрит. ·', '50 fans ·') : ''} {clock(starTime)}
            </button>
          )}
          <div className="rv-bottom">
            <div className="rv-tip" role="status">
              {hint(s, i)}
            </div>
            <div className="rv-dock">
              <div className="rv-spot">
                <strong>{v ? name(v, i) : t('На улице', 'Street')}</strong>
                <small>
                  {v
                    ? (v.owner < 0 ? t('Свободно', 'Available') : a.players[v.owner].name) +
                      (v.until > a.tick ? ' · ' + clock(v.until - a.tick) : '')
                    : t('Нажмите на место', 'Tap a destination')}
                </small>
              </div>
              <button
                data-act="play"
                className={'rv-gold ' + (learn && (s.tut === 0 || s.tut === 3) ? 'rv-pulse' : '')}
                disabled={p.ready > a.tick}
                onClick={() => s.request({ act: 'play' })}
              >
                <Icon kind="play" />
                <span>{wait(p.ready) ? wait(p.ready) + t(' с', 's') : t('Играть', 'Music')}</span>
                <kbd>{t('Пробел', 'Space')}</kbd>
              </button>
              <button
                data-act="show"
                className={canShow && (!learn || (s.tut === 2 && near(p, 13) === 0)) ? 'rv-pulse' : ''}
                onClick={() => s.request({ act: 'show' })}
              >
                <Icon kind="show" />
                <span>{t('Шоу', 'Show')}</span>
                {canShow && <small>{showValue(a, p, v).net} ◈</small>}
                <kbd>{canShow ? 'E · ' + showValue(a, p, v).net + ' ◈' : 'E'}</kbd>
              </button>
              <button data-act="dash" disabled={p.tired > a.tick} onClick={() => s.request({ act: 'dash' })}>
                <Icon kind="dash" />
                <span>{wait(p.tired) ? wait(p.tired) + t(' с', 's') : t('Рывок', 'Dash')}</span>
                <kbd>Shift</kbd>
              </button>
              <button data-act="book" onClick={() => open('book')}>
                <Icon kind="book" />
                <span>{t('Дело', 'Business')}</span>
                <kbd>B</kbd>
              </button>
              <button data-act="market" onClick={() => open('market')}>
                <Icon kind="market" />
                <span>{t('Сделки', 'Deals')}</span>
                <kbd>T</kbd>
                {bids > 0 && <b>{bids}</b>}
              </button>
              <div className="rv-arrows">
                {['W', 'A', 'S', 'D'].map((key, j) => (
                  <kbd
                    key={key}
                    className={
                      s.key === 'Key' + key ||
                      s.key === ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'][j]
                        ? 'rv-held'
                        : ''
                    }
                  >
                    {key}
                  </kbd>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
      {((panel !== 'menu' && panel !== 'play') || s.status) && (
        <div className="rv-veil">
          <section key={s.status || panel} className="rv-sheet" role="dialog" aria-modal="true">
            {s.status ? (
              <>
                <h2>
                  {s.status === 'moved'
                    ? t('Партия открыта в другой вкладке', 'Playing in another tab')
                    : s.status === 'offline'
                      ? t('Восстанавливаем связь…', 'Reconnecting…')
                      : t('Выходим на площадь…', 'Joining the parade…')}
                </h2>
                <button onClick={() => location.reload()}>{t('Подключиться', 'Reconnect')}</button>
                <a href="/rooms">{t('К комнатам', 'Rooms')}</a>
              </>
            ) : (
              <>
                {!['result', 'complete'].includes(panel) && (
                  <header>
                    <span>REVEL {s.active && ' · ' + clock(END - a.tick)}</span>
                    <button aria-label={t('Закрыть', 'Close')} onClick={close}>
                      <Icon kind="close" />
                    </button>
                  </header>
                )}
                {panel === 'settings' && (
                  <>
                    <h2>{t('Соперники', 'Rivals')}</h2>
                    <div className="rv-line">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          aria-pressed={s.count === n}
                          onClick={() => {
                            s.count = n;
                            redraw();
                          }}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                    <p>{t('Сила ботов', 'Bot skill')}</p>
                    <div className="rv-line">
                      {grade.map((g, j) => (
                        <button
                          key={g}
                          aria-pressed={s.level === g}
                          onClick={() => {
                            s.level = g;
                            redraw();
                          }}
                        >
                          {[t('Легко', 'Easy'), t('Средне', 'Normal'), t('Сложно', 'Hard')][j]}
                        </button>
                      ))}
                    </div>
                    <button
                      className="rv-gold"
                      onClick={() => (s.saved ? s.choose('reset') : s.start('new'))}
                    >
                      {t('Начать', 'Start')} · 30:00
                    </button>
                  </>
                )}
                {panel === 'reset' && (
                  <>
                    <h2>{t('Заменить сохранение?', 'Replace your save?')}</h2>
                    <button onClick={() => s.start('continue')}>
                      {t('Продолжить прежнюю игру', 'Resume saved game')}
                    </button>
                    <button onClick={() => s.start('new')}>{t('Начать заново', 'Start over')}</button>
                  </>
                )}
                {panel === 'book' && <Business s={s} />}
                {panel === 'market' && (
                  <>
                    <Market s={s} />
                    {a.tick - p.when < 25 && <p role="status">{hint(s, i)}</p>}
                  </>
                )}
                {panel === 'pause' && (
                  <>
                    <h2>{connection ? t('Карнавал', 'Carnival') : t('Пауза', 'Paused')}</h2>
                    <button className="rv-gold" onClick={close}>
                      {t('Продолжить', 'Resume')}
                    </button>
                    {settings}
                    {learn && (
                      <button onClick={() => s.start('learn')}>{t('Повторить урок', 'Retry lesson')}</button>
                    )}
                    {connection ? (
                      <>
                        {rooms?.(s.lang)}
                        <a href="/rooms">{t('К комнатам', 'Rooms')}</a>
                      </>
                    ) : (
                      <>
                        {s.failed && (
                          <p>{t('Браузер заблокировал сохранение.', 'Browser storage is blocked.')}</p>
                        )}
                        <button onClick={() => s.lobby()}>
                          {learn
                            ? t('Пропустить урок', 'Skip tutorial')
                            : s.failed
                              ? t('Выйти без сохранения', 'Exit without saving')
                              : t('Сохранить и выйти', 'Save and exit')}
                        </button>
                      </>
                    )}
                  </>
                )}
                {panel === 'rules' && (
                  <>
                    <h2>{t('Как победить', 'How to win')}</h2>
                    <p>
                      {t(
                        'Через 30 минут сравним деньги и стоимость долей за вычетом долга. У союзников капитал общий. Нажмите на монеты, чтобы узнать счёт.',
                        'After 30 minutes, cash plus shares minus debt wins. Teammates combine capital. Tap the coins for scores.',
                      )}
                    </p>
                    <h3>{t('От улицы до театра', 'From street to stage')}</h3>
                    <p>
                      {t(
                        'Нажмите на место или идите по улицам клавишами WASD. Числа рядом со значками показывают свободных зрителей. Сыграйте на остановке кнопкой «Играть» или пробелом. Нажмите место под собой, чтобы открыть «Дело».',
                        'Tap a place or move with WASD. Numbers beside icons show available fans. At a stop, press Music or Space. Tap your own spot to open Business.',
                      )}
                    </p>
                    <p>
                      {t(
                        'Соберите 10 зрителей. На площади с фонтаном или в театре нажмите «Шоу» (E). Театр дороже. После шоу часть зрителей разойдётся, сцена закроется на 75 секунд.',
                        'Gather 10 fans. Press Show (E) at a fountain square or theatre. Theatres pay more. Some fans leave and the stage closes for 75 seconds.',
                      )}
                    </p>
                    <p>
                      {t(
                        'На одной сцене с союзником, у которого есть 10 зрителей, выступаете дуэтом. Он получает четверть выручки после аренды.',
                        'Perform with an ally who has 10 fans on the same stage. The ally earns a quarter after rent.',
                      )}
                    </p>
                    <p>
                      {t(
                        'Каждые две минуты новая афиша. Приведите от 50 зрителей и выберите нужную мелодию в «Деле». Первое такое шоу в указанном театре удваивает кассу. Нажмите на звезду для маршрута.',
                        'A new bill every two minutes. Bring 50 fans and select the featured tune in Business. The first matching show at that theatre doubles sales. Tap the star to travel.',
                      )}
                    </p>
                    <h3>{t('Перехват', 'Stealing fans')}</h3>
                    <p>
                      {t(
                        'Пересеките цветной хвост соперника и нажмите «Играть». Чем ближе к голове, тем больше людей уйдёт с вами. После потери есть 10 секунд защиты. Рывок (Shift) ускоряет движение, но оркестр отдыхает 5,5 секунды.',
                        'Cross your rival’s coloured tail and press Music. Steal more near the front. Losses grant ten seconds of protection. Dash (Shift) speeds you up but rests the band for 5.5 seconds.',
                      )}
                    </p>
                    <h3>{t('Дело и сделки', 'Business and deals')}</h3>
                    <p>
                      {t(
                        'Меняйте мелодию и улучшайте оркестр в «Деле». На месте покупайте права и назначайте сборы. В последние пять минут за 600 можно удвоить кассу шоу.',
                        'Change tunes and upgrade the parade in Business. Buy rights and set fees at a stop. In the last five minutes, pay 600 to double gross sales.',
                      )}
                    </p>
                    <p>
                      {t(
                        'Владелец получает сборы за билеты, мелодии или улучшения. В «Сделках» продают доли или пропуск без сборов на три минуты. Самый крупный акционер выбирает тариф.',
                        'Earn fees on tickets, tunes or upgrades. Trade shares or three-minute passes in Deals. The largest shareholder sets the fee.',
                      )}
                    </p>
                    <button onClick={close}>{t('Назад', 'Back')}</button>
                  </>
                )}
                {panel === 'complete' && (
                  <>
                    <Crest />
                    <h2>{t('Перехват удался!', 'Fans won over!')}</h2>
                    <p>
                      {t(
                        'Теперь ведите оркестр к новой публике. За 30 минут соберите самый большой капитал.',
                        'Lead the band to a new audience. Build the largest fortune in 30 minutes.',
                      )}
                    </p>
                    <button className="rv-gold" onClick={() => s.lobby()}>
                      {t('В меню', 'Main menu')}
                    </button>
                    <button onClick={() => s.start('learn')}>{t('Повторить урок', 'Retry lesson')}</button>
                  </>
                )}
                {(panel === 'ranks' || panel === 'result') && (
                  <>
                    {panel === 'result' && <Crest />}
                    <h2>{panel === 'result' ? title : t('Капитал', 'Capital')}</h2>
                    <p>
                      {t('Наличные и доли за вычетом долга', 'Cash plus shares minus debt')} · {capital(a, p)}{' '}
                      ◈
                    </p>
                    {leaders.map((q) => (
                      <section key={q.id}>
                        <strong>
                          <span style={{ color: colors[q.id] }}>◆ </span>
                          {q.name} · {capital(a, q)} ◈
                        </strong>
                        {a.mode !== 'rivals' && (
                          <p>
                            {t('Команда', 'Team')} {q.team + 1} · {scores[q.id]} ◈
                          </p>
                        )}
                        <small>
                          {t('Шоу', 'Shows')} {q.shows} · {t('Перехватили', 'Stolen')} {q.stolen} ·{' '}
                          {t('Сборы', 'Fees')} {q.royalties}
                        </small>
                      </section>
                    ))}
                    <p>
                      {t('Касса', 'Gross')} {p.gross} · {t('Улучшения', 'Upgrades')} {p.spent} ·{' '}
                      {t('Долг', 'Debt')} {p.debt}
                    </p>
                    {panel === 'result' ? (
                      connection ? (
                        <>
                          {resultActions?.(s.lang)}
                          <a href="/rooms">{t('К комнатам', 'Rooms')}</a>
                        </>
                      ) : (
                        <>
                          <button className="rv-gold" onClick={() => s.start('new')}>
                            {t('Реванш', 'Rematch')}
                          </button>
                          <button onClick={() => s.lobby()}>{t('В меню', 'Main menu')}</button>
                          {home}
                        </>
                      )
                    ) : (
                      <>
                        <p>
                          {a.tick >= FINALE
                            ? t('Финал', 'Finale')
                            : t('До финала ', 'Finale in ') + clock(FINALE - a.tick)}
                        </p>
                        <button onClick={close}>{t('К игре', 'Resume')}</button>
                      </>
                    )}
                  </>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
