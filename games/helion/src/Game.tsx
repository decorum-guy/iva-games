import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import '@fontsource/golos-text/latin-500.css';
import '@fontsource/golos-text/cyrillic-500.css';
import '@fontsource/roboto-condensed/latin-700.css';
import '@fontsource/roboto-condensed/cyrillic-700.css';
import { Session } from './control';
import type { RoomLink } from './network';
import { createScene, position, shot, aimPoint } from './scene';
import {
  cap,
  colours,
  contract,
  control,
  cost,
  count,
  END,
  executable,
  flow,
  HZ,
  light,
  permit,
  price,
  slot,
  totals,
  upgrade,
  valuation,
  type Good,
  type Offer,
  type Item,
} from './engine';
import './game.css';
type Language = 'ru' | 'en';
type Props = {
  lang: Language;
  connection?: RoomLink;
  resultActions?: (language: Language) => ReactNode;
  rooms?: (language: Language) => ReactNode;
};
const clock = (ticks: number) => {
  const sec = Math.max(0, Math.ceil(ticks / HZ));
  return [Math.floor(sec / 60), sec % 60].map((n) => String(n).padStart(2, '0')).join(':');
};
const credits = (n: number) => Math.floor(n).toLocaleString('ru-RU') + ' ¤';
const code = (i: number) => (i >= 6 ? 'A' : 'B') + (1 + (i % 6));
const pct = (x: number) => 100 * x + '%';
const messages: Record<string, string[]> = {
  limit: ['Цена автопродажи изменена', 'Sale limit updated'],
  hot: ['Перегрев! Откроется после охлаждения', 'Tripped! Reopens when cold'],
  ready: ['Охлаждение завершено', 'Cooling complete'],
  offer: ['Новое предложение', 'Incoming offer'],
  counter: ['Встречная цена', 'New counteroffer'],
  sent: ['Предложение отправлено', 'Offer sent'],
  deal: ['Сделка заключена', 'Trade complete'],
  declined: ['Предложение снято', 'Offer withdrawn'],
  expired: ['Предложение устарело', 'Offer expired'],
  busy: ['Проверь активные сделки и условия', 'Check active deals and terms'],
  funds: ['Не хватает средств, энергии или места', 'Check funds, energy and capacity'],
  empty: ['Накопи хотя бы 1 МВт·ч', 'Collect at least 1 MWh'],
  sold: ['Энергия продана', 'Energy sold'],
  paid: ['Контракт выполнен', 'Contract delivered'],
  signed: ['Контракт принят', 'Contract signed'],
  miss: ['Недопоставка! Списан штраф', 'Short delivery! Penalty charged'],
  built: ['Модуль установлен', 'Module online'],
  denied: ['Выбери свою станцию', 'Select your station'],
  locked: ['Зеркало закреплено договором', 'Under a binding agreement'],
  invalid: ['Проверь лимит накопителя и срок', 'Check capacity and deadline'],
};
const goods: Record<Good, string[]> = {
  energy: ['Энергия', 'Energy'],
  share: ['25% выработки и стоимости', '25% output and equity'],
  station: ['Продажа станции', 'Station sale'],
  lease: ['Управление и выработка · 90 с', 'Control and output · 90 s'],
  sun: ['Свернуть зеркало · 60 с', 'Fold array · 60 s'],
  shade: ['Держать тень · 60 с', 'Cast shadow · 60 s'],
};

function Icon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    pause: 'M8 5v14M16 5v14',
    map: 'M12 2a10 10 0 1 1-10 10 M12 7a5 5 0 1 1-5 5 M12 2v3M5 5l5 5M12 11v2',
    market: 'M3 19h18M4 14l6-6 4 4 6-7M15 5h5v5',
    deal: 'M3 8h17l-5-5M21 16H4l5 5',
    tools: 'M12 2l9 5-9 5-9-5zM3 12l9 5 9-5M3 17l9 5 9-5',
    rank: 'M3 21V11h6v10M9 21V4h6v17M15 21v-8h6v8',
    next: 'M5 5l7 7-7 7M13 5l7 7-7 7',
    close: 'M5 5l14 14M19 5L5 19',
    mute: 'M3 9h4l5-5v16l-5-5H3zM16 9l5 6M21 9l-5 6',
    sound: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 4q8 8 0 16',
    star: 'M12 7a5 5 0 1 0 .01 0M12 1v3M12 20v3M1 12h3M20 12h3M4 4l2 2M18 18l2 2M20 4l-2 2M6 18l-2 2',
    power: 'M14 2L5 14h6l-1 8 9-13h-6z',
  };
  return (
    <svg
      className="hl-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
function Stage({ s }: { s: Session }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, resize] = useState([800, 600]);
  const [err, setErr] = useState(false);
  useEffect(() => {
    const c = canvas.current!;
    const resizeWatch = new ResizeObserver(() => resize([c.clientWidth || 1, c.clientHeight || 1]));
    resizeWatch.observe(c);
    let dispose: (() => void) | undefined;
    try {
      dispose = createScene(c, () => s);
    } catch {
      setErr(true);
    }
    return () => {
      resizeWatch.disconnect();
      dispose?.();
    };
  }, [s]);
  const [w, h] = size,
    wide = w / h > 1.3,
    st = s.state,
    x = st.sites[s.focus],
    sun = light(st),
    i = s.lang === 'ru' ? 0 : 1,
    view = s.view,
    pose = shot(w, h, view);
  const point = aimPoint(x.aim, wide);
  const active = x.open && !sun.eclipse && flow(st, x).rate > 0,
    owned = control(x) === s.me;
  const handledUntil = useRef(0);
  const drag = useRef<{ x: number; y: number; lastX: number; lastY: number } | null>(null);
  return (
    <div className={'hl-space hl-' + view}>
      <canvas ref={canvas} />
      {err && (
        <div className="hl-webgl">WebGL 2 · {i ? 'Switch on 3D acceleration' : 'Включи 3D-ускорение'}</div>
      )}
      {view === 'close' && (
        <>
          <svg className="hl-links" viewBox={'0 0 ' + w + ' ' + h}>
            {[-1, 0, 1].map((a) => {
              const p = aimPoint(a, wide),
                lit = x.aim === a && active;
              return (
                <polyline
                  key={a}
                  points={
                    pose.sx * w +
                    ',' +
                    pose.sy * h +
                    ' ' +
                    p.x * w +
                    ',' +
                    p.y * h +
                    ' ' +
                    pose.x * w +
                    ',' +
                    pose.y * h
                  }
                  stroke={lit ? '#fff5b4' : x.aim === a ? '#ff9651' : '#a0b0c9'}
                  opacity={lit ? 1 : 0.48}
                  fill="none"
                  strokeWidth={lit ? 2.75 : 1}
                  strokeDasharray={lit ? '10 3' : '4 7'}
                  className={lit ? 'hl-on-beam' : ''}
                />
              );
            })}
            {active && (
              <line
                x1={point.x * w}
                y1={point.y * h}
                x2={pose.x * w}
                y2={pose.y * h}
                stroke="#ffc65d"
                strokeWidth="13"
                opacity=".19"
              />
            )}
          </svg>
          <button
            className={'hl-array ' + (owned && !x.open && !x.trip ? 'hl-pulse' : '')}
            style={{
              left: pct(pose.x),
              top: pct(pose.y),
              width: Math.min(pose.r * h * 1.72, w * 0.8),
              height: pose.r * h * 1.72,
            }}
            aria-label={i ? 'Mirror' : 'Зеркало'}
            onPointerDown={(e) => {
              if (!e.isPrimary) return;
              handledUntil.current = 0;
              drag.current = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY };
              if (e.currentTarget.hasPointerCapture(e.pointerId) || e.pointerType === 'mouse')
                e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (drag.current && e.isPrimary && (e.clientX || e.clientY)) {
                drag.current.lastX = e.clientX;
                drag.current.lastY = e.clientY;
              }
            }}
            onPointerCancel={(e) => {
              if (e.isPrimary) drag.current = null;
            }}
            onPointerUp={(e) => {
              if (!drag.current || !e.isPrimary) return;
              handledUntil.current = performance.now() + 700;
              // Mobile Safari can end a touch at (0, 0) even when click retains the
              // real coordinates. Keep the last sample so a tap cannot become a swipe.
              const lost = e.pointerType === 'touch' && e.clientX === 0 && e.clientY === 0;
              const dx = (lost ? drag.current.lastX : e.clientX) - drag.current.x;
              const dy = (lost ? drag.current.lastY : e.clientY) - drag.current.y;
              drag.current = null;
              if (!owned) return s.choose('deals');
              if (Math.hypot(dx, dy) > 20)
                s.action({
                  act: 'turn',
                  site: x.id,
                  aim: Math.max(
                    -1,
                    Math.min(1, Math.round((wide ? dy : dx) / Math.max(28, Math.min(h, w) * 0.19))),
                  ),
                });
              else s.action({ act: 'toggle', site: x.id });
            }}
            onClick={() => {
              // iOS accessibility can send click alone. Pointer release already applied taps and drags.
              drag.current = null;
              if (performance.now() < handledUntil.current) {
                handledUntil.current = 0;
                return;
              }
              if (owned) s.action({ act: 'toggle', site: x.id });
              else s.choose('deals');
            }}
          />
          {[-1, 0, 1].map((a) => {
            const p = aimPoint(a, wide),
              f = flow(st, x, a);
            return (
              <button
                key={a}
                className={
                  'hl-ray ' +
                  (x.aim === a ? 'current ' : '') +
                  (s.lesson === 1 && a === 1 ? 'hl-pulse ' : '') +
                  (f.shade ? 'shade' : '')
                }
                style={{ left: pct(p.x), top: pct(p.y) }}
                disabled={!owned}
                onClick={() => s.action({ act: 'turn', site: x.id, aim: a })}
              >
                <b>
                  {f.ray === sun.hot && !sun.eclipse ? '☀ ' : ''}
                  {String(f.ray + 1).padStart(2, '0')}
                </b>
                <small>{f.shade && !x.relay ? (i ? 'Shadow' : 'Тень') : '+' + f.rate.toFixed(1)}</small>
              </button>
            );
          })}
        </>
      )}
      {view === 'map' && (
        <div className="hl-chart" style={{ width: Math.min(w, h), height: Math.min(w, h) }}>
          <svg className="hl-links" viewBox="0 0 100 100">
            {[23.3, 41.6].map((r) => (
              <circle
                key={r}
                cx={50}
                cy={50}
                r={r}
                fill="none"
                stroke="#719ac9"
                strokeWidth=".25"
                strokeDasharray="1 1"
              />
            ))}
            {st.sites.map((z) => {
              const p = position(z.id),
                q = position(slot(z)),
                block = z.id >= 6 && z.open;
              return (
                <g key={z.id}>
                  {z.id < 6 && (
                    <line
                      x1="50"
                      y1="50"
                      x2={p.x * 100}
                      y2={p.y * 100}
                      stroke={z.id === sun.hot ? '#ffd183' : '#899fb7'}
                      strokeWidth={z.id === sun.hot ? 1.1 : 0.25}
                      opacity=".45"
                    />
                  )}
                  {block && (
                    <line
                      x1={p.x * 100}
                      y1={p.y * 100}
                      x2={q.x * 100}
                      y2={q.y * 100}
                      stroke="#ec6234"
                      strokeDasharray="2 1"
                      strokeWidth=".7"
                    />
                  )}
                  {z.open && (
                    <line
                      x1={p.x * 100}
                      y1={p.y * 100}
                      x2={50 + (q.x * 100 - 50) * 0.292}
                      y2={50 + (q.y * 100 - 50) * 0.292}
                      stroke={colours[control(z)]}
                      strokeWidth=".45"
                    />
                  )}
                </g>
              );
            })}
          </svg>
          {st.sites.map((z) => {
            const pos = position(z.id),
              tone = colours[control(z)] || '#abd0ec';
            return (
              <button
                key={z.id}
                style={{ left: pct(pos.x), top: pct(pos.y), color: tone }}
                className={
                  'hl-site ' +
                  (z.owner < 0 ? 'empty ' : '') +
                  (z.id === s.focus ? 'current ' : '') +
                  ((s.lesson === 3 || s.lesson === 4) && z.id === 9 ? 'hl-pulse' : '')
                }
                onClick={() => s.select(z.id)}
              >
                <span>{z.owner < 0 ? '+' : z.trip ? '!' : flow(st, z).shade ? '◐' : ''}</span>
                <b>{code(z.id)}</b>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Deals({ s }: { s: Session }) {
  const st = s.state,
    m = s.me,
    x = st.sites[s.focus],
    i = s.lang === 'ru' ? 0 : 1,
    t = (a: string, b: string) => (i ? b : a);
  const [other, partner] = useState(x.owner >= 0 && x.owner !== m ? x.owner : m ? 0 : 1);
  const [sell, side] = useState(x.owner === m);
  const [kind, pick] = useState<Good>('energy');
  const [amount, volume] = useState(30),
    [money, cost] = useState(120),
    [station, choose] = useState(x.id);
  const seller = sell ? m : other,
    buyer = sell ? other : m;
  const eligible = st.sites.filter(
    (z) =>
      z.owner === seller &&
      (kind === 'share'
        ? z.share < 0
        : kind === 'lease'
          ? z.lease < 0 && !z.right
          : kind === 'station'
            ? !z.home && z.lease < 0 && !z.right && z.share !== buyer
            : z.id >= 6 && z.lease < 0 && !z.right && !z.trip),
  );
  const site = eligible.find((z) => z.id === station) ?? eligible[0];
  const bid = { kind, seller, buyer, amount, price: money, station: site?.id ?? 0 };
  const name = (j: number) => (m === j ? t('Ты', 'You') : st.firms[j]?.name);
  const offer = (o: Offer) => {
    const inward = o.to === m;
    return (
      <article className="hl-offer" key={o.id}>
        <div className="hl-line">
          <b>
            {name(o.seller)} → {name(o.buyer)}
          </b>
          <strong>{credits(o.price)}</strong>
          <small>{clock(o.expires - st.tick)}</small>
        </div>
        <p>
          {goods[o.kind][i]} · {o.kind === 'energy' ? o.amount : code(o.station)}{' '}
          {['shade', 'sun'].includes(o.kind) && '☀ ' + (o.ray + 1)}
        </p>
        <div className="hl-line">
          {inward && (
            <>
              <button
                className="prime"
                disabled={!executable(st, o)}
                onClick={() => s.action({ act: 'accept', id: o.id })}
              >
                {t('Принять', 'Accept')}
              </button>
              <button onClick={() => s.action({ act: 'counter', id: o.id, price: money })}>
                {t('Предложить', 'Counter')} {money}
              </button>
            </>
          )}
          <button onClick={() => s.action({ act: 'cancel', id: o.id })}>{t('Снять', 'Cancel')}</button>
        </div>
        {inward && !executable(st, o) && (
          <small>
            {t(
              'Не хватает места, энергии или денег, либо станция сменила режим',
              'Capacity, power, funds or station mode changed',
            )}
          </small>
        )}
      </article>
    );
  };
  return (
    <>
      <h2>{t('Сделки', 'Trade')}</h2>
      {st.offers.filter((o) => o.by === m || o.to === m).map(offer)}
      <div className="hl-line">
        <select value={other} onChange={(e) => partner(+e.target.value)} aria-label={t('Партнёр', 'Partner')}>
          {st.firms.map(
            (p, j) =>
              j !== m && (
                <option key={j} value={j}>
                  {p.name}
                  {p.team === st.firms[m].team ? ' · ' + t('союзник', 'ally') : ''}
                </option>
              ),
          )}
        </select>
        <button className={sell ? 'chosen' : ''} onClick={() => side(true)}>
          {t('Продаю', 'Sell')}
        </button>
        <button className={!sell ? 'chosen' : ''} onClick={() => side(false)}>
          {t('Покупаю', 'Buy')}
        </button>
      </div>
      <div className="hl-line">
        <select
          aria-label={t('Условия', 'Terms')}
          value={kind}
          onChange={(e) => pick(e.target.value as Good)}
        >
          {(Object.keys(goods) as Good[]).map((k) => (
            <option key={k} value={k}>
              {goods[k][i]}
            </option>
          ))}
        </select>
        {kind === 'energy' ? (
          <select aria-label={t('Объём', 'Volume')} value={amount} onChange={(e) => volume(+e.target.value)}>
            {[10, 30, 60, 100, 150].map((q) => (
              <option key={q}>{q}</option>
            ))}
          </select>
        ) : (
          <select
            aria-label={t('Станция', 'Station')}
            value={site?.id ?? ''}
            onChange={(e) => choose(+e.target.value)}
          >
            {eligible.map((z) => (
              <option key={z.id} value={z.id}>
                {code(z.id)} · ☀ {slot(z) + 1}
              </option>
            ))}
          </select>
        )}
      </div>
      <small>
        {kind === 'energy'
          ? t('У продавца', 'Seller holds') +
            ' ' +
            Math.floor(st.firms[seller].stock) +
            ' · ' +
            t('свободно у покупателя', 'buyer space') +
            ' ' +
            Math.floor(cap(st.firms[buyer]) - st.firms[buyer].stock)
          : !site
            ? t('Нет доступных станций', 'No eligible station')
            : kind === 'sun' || kind === 'shade'
              ? t(
                  'Фиксируется этот луч. Во время сделки станция не даёт энергии. Другие станции по-прежнему могут перекрыть свет.',
                  'Locks this ray and stops production. Other stations can still block it.',
                )
              : kind === 'lease'
                ? t(
                    'Покупателю переходят управление и доход за вычетом долей.',
                    'Buyer controls mirror and keeps output after royalties.',
                  )
                : kind === 'station'
                  ? t(
                      'База не продаётся. Доля совладельца сохраняется.',
                      'Base stations are protected. Existing shares remain.',
                    )
                  : t(
                      'Четверть выработки и стоимости до конца партии.',
                      'One quarter of output and equity until settlement.',
                    )}
      </small>
      <label className="hl-price">
        {t('Моя цена для сделки или ответа', 'My bid or counteroffer')} <strong>{credits(money)}</strong>
        <input
          type="range"
          min="0"
          max="5000"
          step="10"
          value={money}
          onChange={(e) => cost(+e.target.value)}
        />
      </label>
      <div className="hl-line">
        <button onClick={() => cost(Math.max(0, money - 10))}>−10</button>
        <button
          className="prime"
          disabled={
            (kind !== 'energy' && !site) ||
            st.tick - st.firms[m].sent < 3 * HZ ||
            st.offers.some((o) => o.by === m && o.to === other)
          }
          onClick={() => s.action({ act: 'offer', bid })}
        >
          {t('Отправить', 'Send')} · {credits(money)}
        </button>
        <button onClick={() => cost(Math.min(5000, money + 10))}>+10</button>
      </div>
      <small>
        {t(
          'Ответ в течение 30 с. Сделка исполняется только при согласии обоих.',
          '30 seconds to respond. Both parties must agree.',
        )}
      </small>
    </>
  );
}

export default function Game({ lang, rooms, resultActions, connection }: Props) {
  const [s] = useState(() => new Session(lang, connection));
  const [, paint] = useReducer((v) => v + 1, 0);
  useEffect(() => s.attach(paint), [s]);
  useEffect(() => {
    if (connection?.finished) s.watch?.finish();
  }, [connection?.finished, s]);
  const i = s.lang === 'ru' ? 0 : 1,
    t = (a: string, b: string) => (i ? b : a);
  const st = s.state,
    m = s.me,
    p = st.firms[m],
    x = st.sites[s.focus],
    owned = control(x) === m,
    title = s.view === 'title',
    chart = s.view === 'map',
    sun = light(st),
    rate = price(st),
    f = flow(st, x),
    scores = totals(st);
  const money = credits(p.cash),
    balance = Math.floor(p.stock),
    d = contract(st);
  const teams = st.firms
    .map((q) => q.team)
    .filter((v, j, a) => a.indexOf(v) === j)
    .sort(
      (a, b) =>
        scores[st.firms.findIndex((q) => q.team === b)] - scores[st.firms.findIndex((q) => q.team === a)],
    );
  const rank =
    1 + teams.filter((team) => scores[st.firms.findIndex((q) => q.team === team)] > scores[m]).length;
  const fresh = st.tick - p.at < 3.6 * HZ ? messages[p.notice]?.[i] : '';
  const opts = (
    <div className="hl-line hl-options">
      <button
        onClick={() => {
          s.lang = i ? 'ru' : 'en';
          paint();
        }}
      >
        {i ? 'RU' : 'EN'}
      </button>
      <button
        aria-label={t('Звук', 'Sound')}
        aria-pressed={s.sound.enabled}
        onClick={() => {
          s.sound.enabled = !s.sound.enabled;
          if (s.sound.enabled) {
            s.sound.unlock();
            s.sound.play('tap');
          }
          paint();
        }}
      >
        <Icon name={s.sound.enabled ? 'sound' : 'mute'} />
      </button>
    </div>
  );
  const shadow = st.sites.find((y) => y.id >= 6 && y.open && slot(y) === f.ray);
  const label =
    x.owner < 0
      ? t('Свободная орбита', 'Empty orbit')
      : x.right
        ? (x.right === 'shade' ? t('Заслон', 'Shield') : t('Пропуск', 'Pass')) +
          ' · ' +
          clock(x.expires - st.tick)
        : x.trip
          ? t('Автоохлаждение', 'Cooling down')
          : !x.open
            ? t('Зеркала сложены', 'Mirrors folded')
            : sun.eclipse
              ? t('Затмение', 'Eclipse')
              : f.shade
                ? x.relay
                  ? t('Через спутник', 'Relay')
                  : t('Тень от ', 'Shade by ') + (shadow ? code(shadow.id) : '')
                : f.blocked
                  ? t('Перехват', 'Intercept')
                  : f.peers
                    ? t('Делим поток', 'Shared ray')
                    : t('Генерация', 'Generating');
  const helper = () => {
    if (!s.writing)
      return t('Хранилище недоступно. Не закрывай вкладку.', 'Storage unavailable. Keep this tab open.');
    if (s.lesson >= 0 && s.lesson < 5) {
      const text = [
        t('Раскрой зеркало в центре станции.', 'Tap the mirror in the centre of your station.'),
        t(
          'Сектор 02 даёт больше света. Выбери его и накопи 1 ед.',
          'Select brighter sector 02 and collect one unit.',
        ),
        t('Открой рынок и продай заряд.', 'Open the market and sell your charge.'),
        t('Перекрой луч соперника. Нажми A4 перед B4.', 'Block a rival. Pick A4 in front of B4.'),
        t('Купи A4. Тень остановит B4.', 'Buy A4. Its shadow cuts off B4.'),
      ];
      return (s.correction ? t('Ещё раз · ', 'Retry · ') : '') + text[s.lesson];
    }
    if (fresh) return fresh;
    if (chart)
      return x.owner < 0
        ? x.id >= 6
          ? t('Ближнее кольцо затеняет дальнее', 'Inner orbit blocks the outer ring')
          : t('Дальнее кольцо дешевле, но уязвимо', 'Cheaper outer orbit is vulnerable')
        : t('Выбери станцию или свободный участок +', 'Choose a station or an empty slot +');
    if (!owned)
      return t('Здесь можно договориться об аренде или доле', 'Negotiate a lease or buy a share here');
    if (x.right)
      return t('Положение закреплено до окончания сделки', 'Position fixed until this agreement ends');
    if (x.trip) return t('При 0° станция откроется сама.', 'Reopens at 0°.');
    if (!x.open) return t('Нажми на зеркало, чтобы поймать свет', 'Tap the mirror to catch light');
    if (sun.eclipse)
      return t('Солнце скрыто. Проверь цену продажи.', 'Sun is hidden. Check the market price.');
    if (f.shade && !x.relay && shadow)
      return (
        st.firms[control(shadow)].name.slice(0, 14) +
        t(
          ' перекрыл луч. Смени сектор или поставь спутник.',
          ' blocked this ray. Reroute or install a relay.',
        )
      );
    if (x.heat > 82) return t('Сложи зеркало до перегрева', 'Fold the array before it trips');
    if (p.stock >= cap(p) - 6)
      return t('Мало места. Настрой автопродажу на рынке.', 'Nearly full. Set up market auto-sales.');
    if (p.quota)
      return t('Поставка', 'Due') + ' · ' + balance + ' / ' + p.quota + ' · ' + clock(p.due - st.tick);
    if (st.tick < 24 * HZ)
      return t('Выбери луч ☀ или продай энергию на рынке', 'Tap a ☀ ray or sell energy on the market');
    if (
      p.cash >= 695 &&
      count(st, m) < permit(st) &&
      st.sites.some((y) => y.owner < 0 && cost(st, m, y) <= p.cash)
    )
      return t('Открой карту и займи свободную орбиту', 'Open the map to claim a free orbit');
    return (
      t('Смена яркого луча', 'Bright ray shifts') +
      ' · ' +
      clock((45 - (Math.floor(st.tick / HZ) % 45)) * HZ - (st.tick % HZ))
    );
  };
  const act = (k: Item) => s.action({ act: 'upgrade', site: x.id, item: k });
  const close = () => s.choose(s.panel === 'guide' && !title ? 'pause' : 'none');
  const topMessage = helper();
  const inward = st.offers.filter((o) => o.to === m).length;
  const livePanel =
    s.panel !== 'none' &&
    s.panel !== 'pause' &&
    s.panel !== 'guide' &&
    s.panel !== 'result' &&
    s.panel !== 'learned' &&
    !title;
  return (
    <main
      className="hl-root"
      lang={s.lang}
      onPointerDownCapture={() => s.sound.unlock()}
      onKeyDownCapture={() => s.sound.unlock()}
    >
      <div inert={s.panel !== 'none' || !!s.status}>
        <Stage s={s} />
        {title ? (
          <div className="hl-title">
            <div className="hl-north">
              <a href="/games">← Iva Games</a>
              {opts}
            </div>
            <div className="hl-launch">
              <span className="hl-eyebrow">
                <Icon name="star" />
                {t('Орбитальная стратегия', 'Orbital strategy')}
              </span>
              <h1 aria-label="Helion">
                HELI<span>O</span>N
              </h1>
              <p>{t('Продавай свет. Покупай тень.', 'Sell the light. Own the shadow.')}</p>
              <div className="hl-actions">
                {s.saved && (
                  <button className="prime" onClick={() => s.start(false, true)}>
                    {t('Продолжить', 'Continue')} <b>{clock(END - s.saved.tick)}</b>
                  </button>
                )}
                <button className={s.saved ? '' : 'prime'} onClick={() => s.choose('setup')}>
                  {s.saved ? t('Новая игра', 'New game') : t('Играть с ботами', 'Play with bots')}{' '}
                  <small>30:00</small>
                </button>
                <a href="/rooms?game=helion">
                  {t('С друзьями', 'With friends')}
                  <small>2 — 6</small>
                </a>
                <div className="hl-line">
                  <button onClick={() => s.start(true)}>{t('Обучение', 'Tutorial')}</button>
                  <button onClick={() => s.choose('guide')}>{t('Правила', 'Rules')}</button>
                </div>
                {rooms?.(s.lang)}
              </div>
            </div>
          </div>
        ) : (
          <>
            <header className="hl-top">
              <button className="hl-word" onClick={() => s.choose('scores')}>
                <Icon name="rank" />
                <em>HELION</em> <b>#{rank}</b>
              </button>
              <button className="hl-data" onClick={() => s.choose('market')}>
                <small>{t('Баланс', 'Cash')}</small>
                <strong>{money}</strong>
              </button>
              <button className="hl-data" onClick={() => s.choose('market')}>
                <small>{t('Энергия', 'Charge')}</small>
                <strong>
                  {balance}/{cap(p)}
                </strong>
              </button>
              <button className="hl-data hl-rate" onClick={() => s.choose('market')}>
                <small>{t('Рынок', 'Market')}</small>
                <strong>{rate} ¤</strong>
              </button>
              <div className="hl-data">
                <small>{s.lesson >= 0 ? t('Урок', 'Lesson') : t('Осталось', 'Time left')}</small>
                <strong>{s.lesson >= 0 ? Math.min(5, s.lesson + 1) + ' / 5' : clock(END - st.tick)}</strong>
              </div>
              <button aria-label={t('Меню', 'Menu')} onClick={() => s.choose('pause')}>
                <Icon name="pause" />
              </button>
            </header>
            <div className="hl-rail">
              <span>
                <i style={{ background: colours[m] }} />
                {t('Ты', 'You')} · {credits(scores[m])}
              </span>
              <span>
                {sun.eclipse ? t('До света', 'To light') : t('До затмения', 'To eclipse')} ·{' '}
                {clock(sun.next * HZ)}
              </span>
            </div>
            <div className="hl-deck">
              <div className={'hl-tip ' + (s.correction ? 'warn' : '')} role="status">
                {topMessage}
              </div>
              <div className="hl-control">
                <button className="hl-info" onClick={() => s.cycle()}>
                  <div>
                    <b style={{ color: colours[control(x)] ?? 'white' }}>
                      {code(x.id)} · {owned ? t('Ты', 'You') : x.owner < 0 ? '+' : st.firms[control(x)].name}
                    </b>
                    <span>
                      {label}
                      {x.lease >= 0 ? ' · ' + clock(x.until - st.tick) : ''}
                    </span>
                  </div>
                  <Icon name="next" />
                </button>
                <div className="hl-heat">
                  <b>{Math.round(x.heat)}°</b>
                  <div>
                    <em style={{ width: pct(x.heat / 100), background: x.heat > 80 ? '#ff8b67' : '' }} />
                  </div>
                  <small>
                    +{(x.open ? f.rate * (x.share < 0 ? 1 : 0.75) : 0).toFixed(1)} / {i ? 's' : 'с'}
                  </small>
                </div>
                {chart && x.owner < 0 ? (
                  <button
                    className="prime hl-switch"
                    disabled={p.cash < cost(st, m, x) || count(st, m) >= permit(st)}
                    onClick={() => s.action({ act: 'buy', site: x.id })}
                  >
                    {count(st, m) >= permit(st)
                      ? t('Лимит', 'At limit')
                      : t('Купить ', 'Buy ') + credits(cost(st, m, x))}
                  </button>
                ) : owned ? (
                  <button
                    className={'prime hl-switch ' + (s.held === 'Space' ? 'held' : '')}
                    disabled={x.trip || !!x.right}
                    onClick={() => s.action({ act: 'toggle', site: x.id })}
                  >
                    {x.trip
                      ? t('Остывает', 'Cooling')
                      : x.open
                        ? t('Сложить', 'Fold')
                        : t('Раскрыть', 'Deploy')}{' '}
                    <kbd>Space</kbd>
                  </button>
                ) : (
                  <button className="prime hl-switch" onClick={() => s.choose('deals')}>
                    {t('Договор', 'Trade')}
                  </button>
                )}
              </div>
              <nav className="hl-nav">
                <button className={chart ? 'chosen' : ''} onClick={() => s.map()}>
                  <Icon name="map" />
                  {chart ? t('Назад', 'Back') : t('Карта', 'Map')} <kbd>M</kbd>
                </button>
                <button className={s.lesson === 2 ? 'hl-pulse' : ''} onClick={() => s.choose('market')}>
                  <Icon name="market" />
                  {t('Рынок', 'Market')} <kbd>B</kbd>
                </button>
                <button onClick={() => s.choose('build')}>
                  <Icon name="tools" />
                  {t('Верфь', 'Shipyard')} <kbd>U</kbd>
                </button>
                <button onClick={() => s.choose('deals')}>
                  <Icon name="deal" />
                  {t('Сделки', 'Trade')}
                  {inward > 0 ? <b>{inward}</b> : <kbd>T</kbd>}
                </button>
                <div className="hl-short">
                  <kbd className={['KeyA', 'ArrowLeft'].includes(s.held) ? 'held' : ''}>A</kbd>{' '}
                  <kbd className={['KeyD', 'ArrowRight'].includes(s.held) ? 'held' : ''}>D</kbd>{' '}
                  {t('луч', 'ray')} <kbd className={s.held === 'KeyQ' ? 'held' : ''}>Q</kbd>{' '}
                  {t('станция', 'station')}
                </div>
              </nav>
            </div>
          </>
        )}
      </div>
      {(s.panel !== 'none' || s.status) && (
        <div className="hl-dim">
          <section className="hl-dialog" role="dialog" aria-modal="true" key={s.status || s.panel}>
            {s.status ? (
              <>
                <h2>
                  {s.status === 'moved'
                    ? t('Игра открыта в другой вкладке', 'Playing in another tab')
                    : s.status === 'offline'
                      ? t('Восстанавливаем связь…', 'Reconnecting…')
                      : t('Выход на орбиту…', 'Entering orbit…')}
                </h2>
                <button onClick={() => location.reload()}>{t('Подключиться', 'Reconnect')}</button>
                <a href="/rooms">{t('К комнатам', 'Rooms')}</a>
              </>
            ) : (
              <>
                {s.panel !== 'result' && s.panel !== 'learned' && (
                  <button aria-label={t('Закрыть', 'Close')} className="hl-x" onClick={close}>
                    <Icon name="close" />
                  </button>
                )}
                {s.panel === 'setup' && (
                  <>
                    <h2>{t('Новая игра', 'New game')}</h2>
                    <p>
                      {t(
                        'Собери самый большой капитал за 30 минут. Заходи в тень, чтобы охладиться.',
                        'Build the largest fortune in 30 minutes. Use shadows to cool off.',
                      )}
                    </p>
                    <h3>{t('Соперники', 'Rivals')}</h3>
                    <div className="hl-line">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          className={s.opponents === n ? 'chosen' : ''}
                          onClick={() => {
                            s.opponents = n;
                            paint();
                          }}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                    <h3>{t('Сложность', 'Difficulty')}</h3>
                    <div className="hl-line">
                      {(['easy', 'normal', 'hard'] as const).map((lvl, j) => (
                        <button
                          key={lvl}
                          className={s.difficulty === lvl ? 'chosen' : ''}
                          onClick={() => {
                            s.difficulty = lvl;
                            paint();
                          }}
                        >
                          {[t('Легко', 'Easy'), t('Средне', 'Normal'), t('Сложно', 'Hard')][j]}
                        </button>
                      ))}
                    </div>
                    <button className="prime" onClick={() => (s.saved ? s.choose('confirm') : s.start())}>
                      {t('Начать', 'Start')}
                    </button>
                  </>
                )}
                {s.panel === 'confirm' && (
                  <>
                    <h2>{t('Начать заново?', 'Start over?')}</h2>
                    <p>
                      {t(
                        'Текущая одиночная игра будет заменена.',
                        'Your current solo save will be replaced.',
                      )}
                    </p>
                    <button className="prime" onClick={() => s.start()}>
                      {t('Заменить и начать', 'Replace and start')}
                    </button>
                    <button onClick={close}>{t('Отмена', 'Cancel')}</button>
                  </>
                )}
                {s.panel === 'market' && (
                  <>
                    <h2>{t('Рынок', 'Market')}</h2>
                    <div className="hl-line">
                      <b>
                        {balance} / {cap(p)} {t('МВт·ч', 'MWh')}
                      </b>
                      <strong>{money}</strong>
                    </div>
                    <p>
                      {t('Цена за единицу', 'Spot price')} · <strong>{rate} ¤</strong> ·{' '}
                      {t('Сделка снижает цену для всех.', 'Sales depress the spot price.')}
                    </p>
                    <div className="hl-line hl-contract">
                      {[10, 50, 1000].map((q) => (
                        <button
                          className={q === 1000 ? 'prime' : ''}
                          key={q}
                          disabled={q === 1000 ? !balance : balance < q}
                          onClick={() => s.action({ act: 'sell', amount: q })}
                        >
                          {q === 1000 ? t('Продать всё', 'Sell all') : t('Сдать ', 'Sell ') + q}
                          <small>{credits(rate * Math.min(q, balance))}</small>
                        </button>
                      ))}
                    </div>
                    <p>
                      {t(
                        'Цена до продаж · 5 → 7 → 9 ¤ каждые 100 с. В затмение до 15 ¤. Излишки уходят по 1,5 ¤.',
                        'Base price · 5 → 7 → 9 ¤ every 100 s. Up to 15 ¤ in eclipse. Overflow sells for 1.5 ¤.',
                      )}
                    </p>
                    {s.lesson < 0 && (
                      <>
                        <h3>{t('Автопродажа от', 'Sell automatically at')}</h3>
                        <div className="hl-line">
                          {[0, 5, 7, 9, 12].map((q) => (
                            <button
                              key={q}
                              className={(p.limit || 0) === q ? 'chosen' : ''}
                              onClick={() => s.action({ act: 'limit', amount: q })}
                            >
                              {q ? q + ' ¤' : t('Выкл', 'Off')}
                            </button>
                          ))}
                        </div>
                        <small>
                          {t(
                            'Каждые 5 с, кроме запаса по контракту.',
                            'Every 5 s. Contract reserves stay in storage.',
                          )}
                        </small>
                      </>
                    )}
                    <h3>
                      {t('Поставка через', 'Delivery in')} {clock(d.due - st.tick)}
                    </h3>
                    {p.quota ? (
                      <p>
                        {t('Накопи', 'Reserve')} {p.quota} × {p.premium} ¤ · {t('в наличии', 'available')}{' '}
                        {balance}
                      </p>
                    ) : (
                      <>
                        <p>
                          {d.rate} ¤ /{' '}
                          {t(
                            'ед. · штраф 6 ¤ за каждую недостающую.',
                            'unit · 6 ¤ penalty per missing unit.',
                          )}
                        </p>
                        <div className="hl-line hl-contract">
                          {[50, 100, 200, 350].map((q) => (
                            <button
                              key={q}
                              disabled={d.seconds < 10 || cap(p) < q || s.lesson >= 0}
                              onClick={() => s.action({ act: 'contract', amount: q })}
                            >
                              {q}
                              <small>{credits(q * d.rate)}</small>
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                    <small>
                      {t(
                        'Списание автоматическое. За 10 с до срока приём закрывается. Для крупных поставок нужен накопитель.',
                        'Energy is collected automatically. Booking closes 10 s early. Upgrade storage to take larger orders.',
                      )}
                    </small>
                  </>
                )}
                {s.panel === 'deals' && <Deals s={s} />}
                {s.panel === 'build' && (
                  <>
                    <h2>
                      {t('Верфь', 'Shipyard')} · {code(x.id)}
                    </h2>
                    <div className="hl-line">
                      <b>
                        {count(st, m)} / {permit(st)} {t('станций', 'stations')}
                      </b>
                      <strong>{money}</strong>
                    </div>
                    {x.owner === m && owned ? (
                      (['wings', 'cool', 'battery', 'relay'] as Item[]).map((k, j) => {
                        if (k === 'relay' && x.id >= 6) return null;
                        const bill = upgrade(p, x, k),
                          loan = k === 'relay' && x.home && p.cash < bill;
                        return (
                          <button
                            className="hl-part"
                            key={k}
                            disabled={!bill || (p.cash < bill && !loan)}
                            onClick={() => act(k)}
                          >
                            <span>
                              {
                                [
                                  t('Зеркала', 'Mirrors'),
                                  t('Радиатор', 'Radiator'),
                                  t('Накопитель', 'Battery'),
                                  t('Спутник', 'Relay'),
                                ][j]
                              }{' '}
                              · {k === 'battery' ? p.battery : x[k]}
                              <small>
                                {
                                  [
                                    t('+0,6 выработки в секунду', '+0.6 power per second'),
                                    t('Медленнее нагрев, быстрее остывание', 'Less heat, faster cooling'),
                                    t('+70 к общему запасу', '+70 storage for all stations'),
                                    loan
                                      ? t(
                                          '68% в тени · в кредит, сбор 120 ¤',
                                          '68% in shade · credit fee 120 ¤',
                                        )
                                      : t('68% мощности в тени станции', '68% power in station shadows'),
                                  ][j]
                                }
                              </small>
                            </span>
                            <b>{bill ? credits(bill + (loan ? 120 : 0)) : 'MAX'}</b>
                          </button>
                        );
                      })
                    ) : (
                      <p>
                        {t('Выбери свою станцию без арендатора.', 'Select one of your unleased stations.')}
                      </p>
                    )}
                    <button
                      onClick={() => {
                        s.choose('none');
                        if (!chart) s.map();
                      }}
                    >
                      {t('Купить станцию на карте', 'Buy a station on the map')}
                    </button>
                  </>
                )}
                {s.panel === 'pause' && (
                  <>
                    <h2>{connection ? t('Игра идёт', 'Game running') : t('Пауза', 'Paused')}</h2>
                    <button className="prime" onClick={close}>
                      {t('Продолжить', 'Continue')}
                    </button>
                    <button onClick={() => s.choose('guide')}>{t('Как играть', 'How to play')}</button>
                    {opts}
                    {connection ? (
                      <>
                        {rooms?.(s.lang)}
                        <a href="/rooms">{t('К комнатам', 'Rooms')}</a>
                      </>
                    ) : (
                      <>
                        {s.lesson >= 0 && (
                          <button onClick={() => s.start(true)}>{t('Повторить урок', 'Retry lesson')}</button>
                        )}
                        <button onClick={() => s.menu()}>
                          {s.lesson >= 0
                            ? t('Выйти из урока', 'Leave tutorial')
                            : t('Сохранить и выйти', 'Save and exit')}
                        </button>
                        {!s.writing && (
                          <p>
                            {t(
                              'Не удалось записать игру. Освободи место в браузере.',
                              'Save failed. Check browser storage.',
                            )}
                          </p>
                        )}
                      </>
                    )}
                  </>
                )}
                {s.panel === 'guide' && (
                  <>
                    <h2>{t('Правила', 'Rules')}</h2>
                    <p>
                      {t(
                        'За 30 минут заработай больше всех. К деньгам прибавляется 65% вложений в технику и 3 ¤ за единицу энергии. У союзников общий результат.',
                        'Build the biggest fortune in 30 minutes. Score cash, 65% of hardware value and 3 ¤ per unit in storage. Allies pool their scores.',
                      )}
                    </p>
                    <h3>{t('Поймай свет', 'Catch the light')}</h3>
                    <p>
                      {t(
                        'Тронь зеркало или нажми пробел. Выбери один из трёх лучей, проведи по зеркалу или нажми A/D. ☀ даёт ×1,7, боковые лучи теряют 10%. На одном кольце общий луч делится поровну.',
                        'Tap the array or use Space. Pick one of three rays, drag the mirror or use A/D. ☀ yields ×1.7, side rays lose 10%. Stations on the same ring split shared light.',
                      )}
                    </p>
                    <p>
                      {t(
                        'При 100° станция отключится до полного остывания. Сложи зеркало заранее или уйди в тень. Раз в пять минут приходит затмение на 40 секунд, последнее длится 70 секунд.',
                        'At 100° the array trips until fully cool. Fold early or seek shade. Each five-minute orbit ends with 40 seconds of eclipse, 70 seconds in the last orbit.',
                      )}
                    </p>
                    <h3>{t('Открой карту', 'Open the map')}</h3>
                    <p>
                      {t(
                        'Нажми + для покупки. Кольцо A перехватывает лучи кольца B. Красная линия показывает тень. Спутник вернёт 68% мощности. Станцию можно выбрать касанием, свои перелистывай клавишей Q.',
                        'Tap + to buy. Ring A blocks matching rays on B. Red lines mark shadows. A relay restores 68% power. Tap stations to inspect or cycle yours with Q.',
                      )}
                    </p>
                    <h3>{t('Перехитри соперника', 'Outsmart a rival')}</h3>
                    <p>
                      {t(
                        'Продавай энергию дороже в затмение или обещай поставку по фиксированной цене. Избыток снижает цены, недопоставка штрафуется. Договорись о доле, аренде или тени. Встречная цена заменяет прежнюю.',
                        'Sell during eclipse or commit at a fixed price. Flooding the market hurts prices, missing a quota costs cash. Trade shares, leases and shade. Counteroffers replace the last price.',
                      )}
                    </p>
                    <button onClick={close}>{t('Назад', 'Back')}</button>
                  </>
                )}
                {s.panel === 'learned' && (
                  <>
                    <h2>{t('Свет перехвачен', 'Light captured')}</h2>
                    <p>
                      {t(
                        'Твоя A4 затенила B4. Соперник может повернуть зеркало, купить спутник или заплатить за свет. Победит тот, кто за 30 минут соберёт больше капитала.',
                        'Your A4 blocked B4. A rival can redirect, build a relay or pay you for light. Highest net worth after 30 minutes wins.',
                      )}
                    </p>
                    <button className="prime" onClick={() => s.menu()}>
                      {t('В меню', 'Main menu')}
                    </button>
                    <button onClick={() => s.start(true)}>{t('Повторить', 'Try again')}</button>
                  </>
                )}
                {(s.panel === 'result' || s.panel === 'scores') && (
                  <>
                    <h2>
                      {s.panel === 'scores'
                        ? t('Капитал', 'Standings')
                        : rank === 1
                          ? teams.length > 1 &&
                            scores[st.firms.findIndex((q) => q.team === teams[1])] === scores[m]
                            ? t('Ничья', 'Draw')
                            : t('Победа', 'Victory')
                          : t('Итоги', 'Results')}
                    </h2>
                    {teams.map((team, j) => (
                      <div className="hl-team" key={team}>
                        <b>{j + 1}</b>
                        <div>
                          {st.firms.map(
                            (q, id) =>
                              team === q.team && (
                                <span key={id} style={{ color: colours[id] }}>
                                  {q.name}
                                  {q.bot ? ' · ' + t('бот', 'bot') : id === m ? ' ◀' : ''}
                                </span>
                              ),
                          )}
                        </div>
                        <strong>{credits(scores[st.firms.findIndex((q) => q.team === team)])}</strong>
                      </div>
                    ))}
                    <p>
                      {t('Твой вклад', 'Your share')} · {credits(valuation(st, m))}
                      <br />
                      {t('Контракты', 'Contracts')} ✓ {p.hits} ✕ {p.miss} · {t('Сделки', 'Trades')} {p.traded}{' '}
                      · {t('Перехват', 'Intercept')} {p.intercepts} {t('с', 's')}
                    </p>
                    <small>
                      {t(
                        'Деньги + 65% стоимости техники + запас × 3 ¤',
                        'Cash + 65% hardware value + stock × 3 ¤',
                      )}
                    </small>
                    {s.panel === 'result' && (
                      <p>
                        {p.miss
                          ? t(
                              'В реванше оставь резерв на поставку. Автопродажа учитывает его.',
                              'Reserve energy for deliveries in your rematch. Auto-sales respect that reserve.',
                            )
                          : !p.hits
                            ? t(
                                'В реванше попробуй взять контракт на рынке до затмения.',
                                'Try taking a market contract before the eclipse next time.',
                              )
                            : p.intercepts < 10
                              ? t(
                                  'Попробуй направить зеркало кольца A на луч соперника.',
                                  'Try targeting a rival’s ray from ring A.',
                                )
                              : t(
                                  'Рассмотри аренду чужой станции для следующей поставки.',
                                  'Try leasing another station for the next delivery.',
                                )}
                      </p>
                    )}
                    {s.panel === 'result' &&
                      (connection ? (
                        <>
                          {resultActions?.(s.lang)}
                          <a href="/rooms">{t('Мои комнаты', 'Rooms')}</a>
                        </>
                      ) : (
                        <>
                          <button className="prime" onClick={() => s.start()}>
                            {t('Реванш', 'Rematch')}
                          </button>
                          <button onClick={() => s.menu()}>{t('В меню', 'Main menu')}</button>
                        </>
                      ))}
                  </>
                )}
                {livePanel && (
                  <div className="hl-toast" role="status">
                    {fresh || clock(END - st.tick)}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
