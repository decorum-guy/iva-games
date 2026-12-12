import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  cities,
  goods,
  lines,
  positions,
  edges,
  events,
  seasons,
  trophies,
  orders,
  cargo,
  goodsColor,
} from './data'
import { delta, type View } from '../table'
import { powers, range, measure, type RailView, type Move } from './rules'
import { cartography } from './scene'

type Lang = 0 | 1
function MapView({
  d,
  l,
  step,
  path,
  targets,
  focus,
}: {
  d: RailView
  l: Lang
  step: number
  path: number[]
  targets: number[]
  focus: (n: number) => void
}) {
  const ref = useRef<HTMLCanvasElement>(null),
    stage = useRef<ReturnType<typeof cartography> | null>(null)
  const [restart, setRestart] = useState(0),
    [plain, setPlain] = useState(false)
  useEffect(() => {
    const el = ref.current!
    const lost = (e: Event) => {
      e.preventDefault()
      setPlain(true)
    }
    const restore = () => setRestart((n) => n + 1)
    el.addEventListener('webglcontextlost', lost)
    el.addEventListener('webglcontextrestored', restore)
    try {
      stage.current = cartography(el, d.season)
      setPlain(false)
    } catch {
      setPlain(true)
    }
    return () => {
      stage.current?.close()
      stage.current = null
      el.removeEventListener('webglcontextlost', lost)
      el.removeEventListener('webglcontextrestored', restore)
    }
  }, [d.season, restart])
  useEffect(() => {
    stage.current?.update(d, path, step)
  }, [d, path, step, restart])
  const x = (i: number) => 50 + positions[i].x * 20,
    y = (i: number) => 50 + positions[i].y * 19.2
  return (
    <div className="nl-map">
      <canvas ref={ref} aria-hidden="true" />
      {plain && (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {edges.map(({ a, b }, j) => (
            <line
              key={j}
              x1={x(a)}
              x2={x(b)}
              y1={y(a)}
              y2={y(b)}
              stroke={lines[d.owner[j]] || '#507185'}
              strokeWidth={d.owner[j] < 0 ? 0.22 : 0.72}
            />
          ))}
          <polyline
            points={path.map((j) => x(j) + ',' + y(j)).join(' ')}
            stroke="#fff9ad"
            fill="none"
            strokeWidth="1"
          />
        </svg>
      )}
      {cities.map((city, j) => {
        const goal = d.today.city === j,
          here = path.includes(j),
          owner = d.stations[j],
          g = d.product[j]
        return (
          <button
            key={j}
            className={
              'nl-city' +
              (goal ? ' prize' : '') +
              (here ? ' chosen' : '') +
              (targets.includes(j) ? ' possible' : '')
            }
            disabled={!targets.includes(j)}
            onClick={() => focus(j)}
            title={city[l] + ' · ' + goods[g][l]}
            style={
              {
                left: x(j) + '%',
                top: y(j) + '%',
                '--goods': goodsColor[g],
                '--boss': lines[owner] || '#627889',
              } as CSSProperties
            }
          >
            <span>
              {goal ? '★ ' : ''}
              {city[l]}
            </span>
            <small>{goods[g][l]}</small>
          </button>
        )
      })}
    </div>
  )
}
// A shortcut from the toolbar transfers keyboard focus to the match.
// Tab navigation still gives the toolbar buttons their native Enter action.
function focusMove(button: HTMLButtonElement | null) {
  const active = document.activeElement
  if (!(active instanceof HTMLElement) || !active.closest('.pf-bar,.pf-training')) return
  if (button && !button.disabled) button.focus({ preventScroll: true })
  else active.blur()
}
type Props = {
  state: View
  l: Lang
  submit: (n: number) => void
  again?: () => void
  exit: () => void
  log: () => void
  finish: boolean
  blocked: boolean
  waiting?: ReactNode
}
export default function Board({ state: v, l, submit, again, exit, log, finish, blocked, waiting }: Props) {
  const t = (r: string, e: string) => (l ? e : r),
    d = v.world.rail!,
    i = v.mine,
    c = d.companies[i],
    result = !!v.result,
    build = !d.stage
  const market = d.stage === 3 || d.stage === 4,
    license = goods[d.concession.good][l]
  const charter = d.choices[0]?.kind === 'charter',
    all = d.choices,
    base = all.filter((m) => !m.premium)
  // Keep the index sent to the server independent of the order on screen.
  if (d.stage === 1) base.sort((a, b) => b.net - a.net)
  if (build)
    base.sort(
      (a, b) =>
        Number(b.kind === 'order') - Number(a.kind === 'order') ||
        (a.kind === 'order' && b.kind === 'order' ? b.net - a.net : 0),
    )
  const [cursor, setCursor] = useState<{ step: number; tab: number; index: number; bid: boolean }>()
  const [more, setMore] = useState(false)
  const show = (a: Move[], j: number) => a[(j + a.length) % a.length]
  const sealed = all[v.selected]
  const tab = sealed?.tab ?? (cursor?.step === v.step ? cursor.tab : (base[0]?.tab ?? 0))
  const options = base.filter((m) => m.tab === tab)
  const current = sealed ?? show(options, cursor?.step === v.step ? cursor.index : 0)
  const bid = current?.kind === 'lay' ? all.find((m) => m.premium && m.key === current.key) : undefined
  const chosen = bid && cursor?.step === v.step && cursor.bid ? bid : current
  const index = options.findIndex((m) => m.key === current?.key && m.kind === current?.kind)
  const pick = (tab: number, n = 0, bid = false) => setCursor({ step: v.step, tab, index: n, bid })
  const move = (by: number) => options.length && pick(tab, (index + by + options.length) % options.length)
  const choices =
    charter || market
      ? [t('Льгота', 'Perk')]
      : build
        ? [t('Пути', 'Rails'), t('Парк', 'Fleet'), t('Заказы', 'Orders'), t('Банк', 'Bank')]
        : [...goods.map((a) => a[l]), t('Пауза', 'Rest')]
  const reachable = build ? options : base
  const targets = reachable.flatMap((m) => (m.path.length ? [m.path.at(-1)!] : []))
  const focus = (id: number) => {
    const matches = reachable.filter((m) => m.path.at(-1) === id)
    const m = matches[(matches.indexOf(current) + 1) % matches.length]
    if (m) pick(m.tab, base.filter((a) => a.tab === m.tab).indexOf(m))
  }
  const action = () => {
    if (!v.waiting && !blocked && (result || chosen)) submit(result ? 0 : all.indexOf(chosen))
  }
  const primary = useRef<HTMLButtonElement>(null)
  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  keys.current = (e) => {
    if (blocked || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return
    if (e.code === 'KeyI') {
      setMore((a) => !a)
      return
    }
    if (
      v.end &&
      !more &&
      again &&
      e.code === 'Enter' &&
      !e.repeat &&
      !(e.target instanceof Element && e.target.closest('button'))
    ) {
      e.preventDefault()
      again()
    }
    if (more || v.end || v.waiting) return
    const num = Number(e.code.match(/^(?:Digit|Numpad)([1-4])$/)?.[1]) - 1
    if (!result && num >= 0 && num < choices.length) pick(num)
    else if (!result && ['ArrowLeft', 'ArrowUp'].includes(e.code)) move(-1)
    else if (!result && ['ArrowRight', 'ArrowDown'].includes(e.code)) move(1)
    else if (!result && bid && e.code === 'KeyB' && !e.repeat) pick(tab, index, !chosen.premium)
    else if (!e.repeat && ['Enter', 'NumpadEnter', 'Space'].includes(e.code)) {
      if (
        e.target instanceof HTMLElement &&
        e.target.matches('button:focus-visible') &&
        e.target.closest('.pf-bar,.pf-training')
      )
        return
      action()
    } else return
    e.preventDefault()
    focusMove(primary.current)
  }
  useEffect(() => {
    focusMove(primary.current)
    const fn = (e: KeyboardEvent) => keys.current(e)
    window.addEventListener('keydown', fn)
    return () => window.removeEventListener('keydown', fn)
  }, [])
  const cup = trophies[d.season][l],
    left = (d.season + 1) * 6 - v.round + Number(!result)
  const hot = orders[d.today.order]
  const preview = chosen?.path ?? []
  const pending = v.waiting || blocked
  const tip =
    chosen?.kind === 'order'
      ? t('Сдайте ящики сейчас или копите на больший заказ.', 'Sell the set now or save for a larger order.')
      : chosen?.kind === 'lay' && bid
        ? t(
            'Эта ветка доступна и сопернику. Ставка даёт приоритет.',
            'A rival can build here too. A bid buys priority.',
          )
        : tab === 1
          ? t('Выберите улучшение или вокзал на карте.', 'Choose an upgrade or a station on the map.')
          : v.round === 2
            ? t(
                'Соберите два разных ящика для первого заказа.',
                'Collect two different crates to fill an order.',
              )
            : t('← → варианты · Enter подтвердить', '← → options · Enter to confirm')
  const help = v.end
    ? t('Касса ', 'Cash ') + c.cash + t(' + активы ', ' + assets ') + (v.scores[i] - c.cash)
    : result
      ? v.help[l]
      : d.stage === 3
        ? license +
          t(
            ' · за доставку любой компанией +2 вам до конца сезона. Старшая ставка выигрывает.',
            ' · earn 2 per delivery by anyone this season. Highest bid wins.',
          )
        : d.stage === 4
          ? t(
              'Встречный обмен по +2 обоим. Без пары банк обменяет за 3.',
              'Matching trades earn 2 each. Otherwise the bank charges 3.',
            )
          : d.notice[i] && build
            ? d.notice[i][l]
            : !build
              ? d.work[i][l]
              : charter
                ? t('Навсегда. Бесплатно.', 'Free. Permanent.')
                : v.round === 1
                  ? t(
                      'Стрелками выберите путь от флага. Потом отправьте поезд.',
                      'Choose a track with ← →. Then send a train.',
                    )
                  : tip
  return (
    <main className="pf-play nl-shell" data-stage={d.stage}>
      <section className="nl-chart">
        <div className="nl-top">
          <strong>
            {seasons[d.season][l]} · {v.round}/24
          </strong>
          <span>{t('Цель · обойти всех по капиталу', 'Goal · highest net worth')}</span>
          <button onClick={() => setMore(!more)} aria-expanded={more}>
            {more ? t('К карте', 'Map') : t('Сводка', 'Report')} <kbd>I</kbd>
          </button>
        </div>
        <div className="nl-race">
          {v.seats.map(({ name }, j) => (
            <div key={j} style={{ '--company': lines[j] } as CSSProperties} className={j === i ? 'mine' : ''}>
              <span>
                {j === d.priority ? '♛ ' : ''}
                {v.locked[j] && !result ? '✓ ' : ''}
                {name}
              </span>
              <b>{v.scores[j]}</b>
            </div>
          ))}
        </div>
        <div className="nl-sea">
          <MapView d={d} l={l} path={preview} targets={pending ? [] : targets} focus={focus} step={v.step} />
          {more && (
            <aside className="nl-report">
              <h3>
                {t('Кубок сезона', 'Season cup')} · {cup} · 16
              </h3>
              <p>
                {t('Ночей до кубка', 'Nights left')} · {left}
              </p>
              {v.seats.map(({ name }, j) => (
                <p key={j}>
                  <b style={{ color: lines[j] }}>{name}</b> · {t('в зачёт', 'cup')} {measure(d, j, d.season)}{' '}
                  · {t('касса', 'cash')} {d.companies[j].cash} · {t('активы', 'assets')}{' '}
                  {v.scores[j] - d.companies[j].cash} ·{' '}
                  {cargo(d.companies[j].stock)[l] || t('нет груза', 'empty')}
                </p>
              ))}
              <h3>
                {t('Сегодня', 'Tonight')} · {events[d.today.event][l]}
              </h3>
              <p>
                ★ {cities[d.today.city][l]} · {t('разделите 8 между прибывшими', 'split 8 on arrival')}
              </p>
              {v.round < v.total && (
                <p>
                  {t('Завтра', 'Next')} · {events[d.next.event][l]} · ★ {cities[d.next.city][l]} ·{' '}
                  {orders[d.next.order].name[l]} +5
                </p>
              )}
              {c.charter >= 0 && (
                <p>
                  {t('Льгота', 'Perk')} · {powers[c.charter][l]}
                </p>
              )}
              {d.concession.owner >= 0 && (
                <p>
                  {t('Лицензия', 'License')} · {license} · {v.seats[d.concession.owner].name}
                </p>
              )}
              <h3>{t('Биржа заказов', 'Orders')}</h3>
              {orders.map((o, j) => (
                <p key={j}>
                  {o.name[l]} · {cargo(o.need)[l]} ·{' '}
                  <b>
                    +
                    {o.value +
                      (d.today.order === j ? 5 : 0) +
                      (c.charter === 1 ? 2 : 0) +
                      (d.today.event === 6 ? 4 : 0)}
                  </b>
                </p>
              ))}
              <button onClick={() => setMore(false)}>{t('К карте', 'Map')}</button>
            </aside>
          )}
        </div>
        <div className="nl-wire">
          <b>★ {cities[d.today.city][l]} +8</b>
          <span>{events[d.today.event][l]}</span>
        </div>
      </section>
      <section className="nl-ticket">
        <div className="nl-wallet">
          <b>
            {t('Касса', 'Cash')} {c.cash}
          </b>
          <span>
            {t('Ход', 'Range')} {range(d, i)}
          </span>
          {goods.map((item, k) => (
            <span key={k} style={{ color: goodsColor[k] }}>
              {item[l]} {c.stock[k]}
            </span>
          ))}
        </div>
        <div className="nl-signal">
          <div className="pf-kicker">
            {result
              ? v.end
                ? t('Финал', 'Final')
                : t('Итоги ночи', 'Night report')
              : market
                ? t('До стройки', 'Before building')
                : charter
                  ? t('Новая глава', 'New chapter')
                  : build
                    ? t('1 / 2 · Инвестиции', '1 / 2 · Invest')
                    : t('2 / 2 · Рейс', '2 / 2 · Dispatch')}
          </div>
          <h2>
            {v.end?.headline[l] ??
              (result
                ? v.headline[l]
                : market
                  ? v.headline[l]
                  : charter
                    ? t('Выберите льготу', 'Pick a perk')
                    : build
                      ? t('Вложение', 'Invest in…')
                      : t('Маршрут', 'All aboard!'))}
          </h2>
          <p>{help}</p>
        </div>
        {result ? (
          <div className="nl-receipt" role="status">
            <p>{d.work[i][l]}</p>
            <strong>{v.review?.[l]}</strong>
            <p>
              {t('Капитал', 'Worth')} {v.scores[i]} ({delta(v.scores[i] - d.opening[i])})
            </p>
            <button onClick={log}>{t('Все компании', 'All companies')} ↗</button>
          </div>
        ) : (
          <>
            {!charter && !market && (
              <nav>
                {choices.map((name, j) => (
                  <button key={j} onClick={() => pick(j)} disabled={pending} aria-pressed={tab === j}>
                    <kbd>{j + 1}</kbd>
                    {name}
                    {build && j === 2 && base.some((m) => m.tab === j) ? ' •' : ''}
                  </button>
                ))}
              </nav>
            )}
            {chosen ? (
              <div className="nl-picker" aria-live="polite">
                <button
                  aria-label={t('Предыдущий', 'Previous')}
                  disabled={pending || options.length < 2}
                  onClick={() => move(-1)}
                >
                  ‹
                </button>
                <div>
                  <small>
                    {index + 1} / {options.length}
                  </small>
                  <strong>{chosen.title[l]}</strong>
                  <p>{chosen.detail[l]}</p>
                </div>
                <button
                  aria-label={t('Следующий', 'Next')}
                  disabled={pending || options.length < 2}
                  onClick={() => move(1)}
                >
                  ›
                </button>
              </div>
            ) : (
              <div className="nl-blank">
                {tab === 2 && build
                  ? t(
                      'Соберите два разных ящика или три одинаковых.',
                      'Collect two different crates or three alike.',
                    )
                  : build
                    ? t(
                        'Нет доступных проектов. Выберите другой раздел.',
                        'No affordable projects. Switch tabs.',
                      )
                    : t(
                        'Сюда нет пути. Смените товар или возьмите паузу.',
                        'No route. Choose other goods or rest.',
                      )}
              </div>
            )}
            {bid && !pending && (
              <button
                className="nl-bid"
                aria-pressed={!!chosen.premium}
                onClick={() => pick(tab, index, !chosen.premium)}
              >
                <kbd>B</kbd>{' '}
                {chosen.premium ? t('Снять ставку', 'Undo bid') : t('Приоритет за 3', 'Bid 3 for priority')}
              </button>
            )}
          </>
        )}
        {waiting ??
          (v.end ? (
            <div className="nl-acts">
              {again && (
                <button className="nl-go" onClick={again} data-choice="1">
                  1 · {t('Реванш', 'Rematch')}
                </button>
              )}
              <button onClick={exit} data-choice="2">
                2 · {t('Выйти', 'Leave')}
              </button>
            </div>
          ) : (
            <button
              className="nl-go"
              ref={primary}
              data-choice="1"
              disabled={pending || (!result && !chosen)}
              onClick={action}
            >
              {result
                ? finish
                  ? t('Закончить обучение', 'End practice')
                  : t('Следующая ночь', 'Next night')
                : !chosen
                  ? t('Выберите раздел', 'Switch tabs')
                  : joinAction(chosen, l)}{' '}
              <kbd>Enter ↵</kbd>
            </button>
          ))}
        <div className="nl-bottom">
          {d.concession.owner >= 0 && (
            <div>
              <span>
                {t('Лицензия', 'License')} · {license}
              </span>
              <b>{v.seats[d.concession.owner].name}</b>
            </div>
          )}
          <div>
            <span>
              {t('Кубок', 'Cup')} · {cup}
            </span>
            <b>
              {measure(d, i, d.season)} · {t('лидер', 'lead')}{' '}
              {Math.max(...v.seats.map((_, j) => measure(d, j, d.season)))}
            </b>
          </div>
          <div>
            <span>
              {t('Спрос', 'Wanted')} · {cargo(hot.need)[l]}
            </span>
            <b>+5</b>
          </div>
          {v.round < v.total && (
            <div>
              <span>
                {t('Завтра', 'Next')} · {events[d.next.event][l]}
              </span>
              <b>★ {cities[d.next.city][l]}</b>
            </div>
          )}
        </div>
      </section>
    </main>
  )
}
function joinAction(m: Move, l: Lang) {
  const name = {
    auction: ['Выбрать', 'Choose'],
    exchange: ['Подтвердить', 'Confirm'],
    lay: ['Строить', 'Build'],
    fast: ['Ускорить', 'Upgrade'],
    order: ['Сдать заказ', 'Fill order'],
    station: ['Открыть', 'Open'],
    train: ['Улучшить', 'Upgrade'],
    travel: ['Отправить', 'Dispatch'],
    bank: ['Получить', 'Claim'],
    wait: ['Выйти на линию', 'Depart'],
    charter: ['Подтвердить', 'Confirm'],
  }[m.kind]
  return name[l] + (m.net ? ' · ' + delta(m.net) : '')
}
