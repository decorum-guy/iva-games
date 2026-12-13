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
import { delta, sum, type View } from '../table'
import {
  powers,
  range,
  measure,
  routes,
  orderPrice,
  exchangeChoices,
  tradeName,
  type RailView,
  type Move,
} from './rules'
import { guidedMoves } from '../practice'
import { cartography } from './scene'

type Lang = 0 | 1
const icons = [
  new URL('./icons/tea.webp', import.meta.url).href,
  new URL('./icons/mail.webp', import.meta.url).href,
  new URL('./icons/steel.webp', import.meta.url).href,
]
function CargoIcon({ kind, l, labelled = false }: { kind: number; l: Lang; labelled?: boolean }) {
  const name = goods[kind][l]
  return (
    <img
      className="nl-cargo"
      src={icons[kind]}
      alt={labelled ? '' : name}
      title={name}
      width="26"
      height="26"
      draggable={false}
    />
  )
}
function Load({ counts, l, names = false }: { counts: number[]; l: Lang; names?: boolean }) {
  return (
    <span className="nl-load" title={cargo(counts)[l]}>
      {counts.map(
        (n, j) =>
          n > 0 && (
            <span key={j}>
              <CargoIcon kind={j} l={l} labelled={names} />
              {names && goods[j][l]}
              {n > 1 && ' ×' + n}
            </span>
          ),
      )}
    </span>
  )
}
function MoveTitle({ m, l }: { m: Move; l: Lang }) {
  if (m.kind !== 'exchange' || m.key < 0) return m.title[l]
  const give = Math.floor(m.key / 3),
    take = m.key % 3
  return (
    <>
      <CargoIcon kind={give} l={l} labelled />
      {goods[give][l]} → <CargoIcon kind={take} l={l} labelled />
      {goods[take][l]}
    </>
  )
}
function MoveDetail({ m, l, d, seats }: { m: Move; l: Lang; d: RailView; seats: View['seats'] }) {
  if (m.kind === 'auction' && d.concession.recent !== undefined)
    return (
      <>
        {m.key > 0 && m.detail[l] + ' · '}
        {l ? 'Crates in last 2 nights' : 'Ящиков за 2 прошлые ночи'} {d.concession.recent}
      </>
    )
  if (m.kind === 'order') return <Load counts={orders[m.key].need} l={l} names />
  const kind =
    m.kind === 'lay' || m.kind === 'travel' || m.kind === 'station' ? d.product[m.path.at(-1)!] : undefined
  return (
    <>
      {kind !== undefined && <CargoIcon kind={kind} l={l} labelled={m.kind !== 'station'} />} {m.detail[l]}
      {m.fees?.some(Boolean) && (
        <span className="nl-tolls">
          {m.fees.map((amount, j) =>
            amount ? (
              <span key={j} style={{ color: lines[j] }}>
                {' '}
                {seats[j].name} +{amount}{' '}
              </span>
            ) : null,
          )}
        </span>
      )}
    </>
  )
}
function outlook(d: RailView, i: number, m: Move | undefined, l: Lang, round: number) {
  const c = d.companies[i],
    t = (ru: string, en: string) => (l ? en : ru)
  if (m?.kind === 'lay') {
    const city = m.path[1]
    if (d.stations[city] === i) return t('Свой вокзал · только отправление', 'Home station · departures only')
    const owner = d.owner.slice()
    owner[m.key] = i
    if (!routes({ ...d, owner }, i).has(city))
      return t('Пока вне дальности · улучшите локомотив', 'Out of range · upgrade the engine')
    if (round === 1)
      return t(
        'Выберите путь от флага. Затем рейс за ящиком.',
        'Pick a track from your flag. Then collect a crate.',
      )
    if (!c.stock[d.product[city]] && c.stock.some(Boolean))
      return t('Другой товар · соберите пару для заказа', 'Another good · make a pair for an order')
  }
  if (m?.kind === 'station')
    return t('Отсюда можно уехать, забрать груз уже нельзя', 'Depart here instead of collecting this cargo')
  if (m?.kind === 'order') {
    const gain = m.net - sum(orders[m.key].need)
    const later = orderPrice(d.next, c.charter, m.key)
    return (
      (round === 24 ? t('Последняя продажа · ', 'Last sale · ') : '') +
      t('Капитал ', 'Worth ') +
      delta(gain) +
      (round < 24 && round !== 6 && later > m.net ? t(' · завтра цена ', ' · tomorrow ') + later : '')
    )
  }
  if (m?.kind === 'travel' && round < 24 && round !== 6) {
    const stock = c.stock.slice()
    stock[m.tab]++
    const sets = orders.flatMap(({ need, name }, k) =>
      need[m.tab] && need[m.tab] === stock[m.tab] && need.every((n, j) => stock[j] >= n)
        ? [{ name, price: orderPrice(d.next, c.charter, k) }]
        : [],
    )
    const best = sets.sort((a, b) => b.price - a.price)[0]
    if (best) return t('Завтра · ', 'Next · ') + best.name[l] + ' +' + best.price
  }
  return ''
}

function Standings({ v, l }: { v: View; l: Lang }) {
  const d = v.world.rail!
  const ranking = v.seats.map((_, j) => j).sort((a, b) => v.scores[b] - v.scores[a])
  return (
    <div className="nl-standing">
      {ranking.map((j) => (
        <div
          key={j}
          style={{ '--company': lines[j] } as CSSProperties}
          className={j === v.mine ? 'mine' : ''}
        >
          <span>{j === v.mine ? (l ? 'You' : 'Вы') : v.seats[j].name}</span>
          <span>
            {d.companies[j].cash} + {v.scores[j] - d.companies[j].cash}
          </span>
          <b>{v.scores[j]}</b>
        </div>
      ))}
    </div>
  )
}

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
      stage.current = cartography(el)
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
  }, [restart])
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
          {edges.map(
            ({ a, b }, j) =>
              d.fast[j] && (
                <line
                  key={'fast' + j}
                  x1={x(a)}
                  y1={y(a)}
                  x2={x(b)}
                  y2={y(b)}
                  stroke="#fff1ba"
                  strokeDasharray=".6 .75"
                  strokeWidth=".29"
                />
              ),
          )}
          {cities.map((_, j) => (
            <circle
              key={'stop' + j}
              cx={x(j)}
              cy={y(j)}
              r={0.92}
              fill={lines[d.stations[j]] || '#98cfe3'}
              stroke="#042139"
              strokeWidth=".24"
            />
          ))}
          <polyline
            points={path.map((j) => x(j) + ',' + y(j)).join(' ')}
            stroke="#fff9ad"
            fill="none"
            strokeWidth=".32"
          />
        </svg>
      )}
      {cities.map((city, j) => {
        // A diagonal arrival from the foreground falls behind the city's tag.
        // Shift only its non-interactive recap label, keeping input hit boxes fixed.
        const lower = plain
          ? []
          : d.runs.flatMap((route) =>
              route.flatMap((id, k) =>
                id === j ? [route[k - 1], route[k + 1]].filter((n) => positions[n]?.y > positions[j].y) : [],
              ),
            )
        const incoming = lower.length
          ? lower.every((n) => positions[n].x < positions[j].x)
            ? ' dock-right'
            : lower.every((n) => positions[n].x > positions[j].x)
              ? ' dock-left'
              : ' dock-top'
          : ''
        const goal = d.today.city === j,
          here = path.includes(j),
          owner = d.stations[j],
          g = d.product[j]
        return (
          <button
            key={j}
            className={
              'nl-city' +
              incoming +
              (goal ? ' prize' : '') +
              (here ? ' chosen' : '') +
              (targets.includes(j) ? ' possible' : '')
            }
            disabled={!targets.includes(j)}
            aria-label={[city[l], goods[g][l], owner >= 0 ? (l ? 'Station ' : 'Вокзал ') + (owner + 1) : '']
              .filter(Boolean)
              .join(' · ')}
            onClick={() => focus(j)}
            title={city[l] + ' · ' + goods[g][l]}
            style={
              {
                left: x(j) + '%',
                top: y(j) + '%',
                '--boss': lines[owner] || '#627889',
              } as CSSProperties
            }
          >
            <span>
              {plain && owner >= 0 && <i aria-hidden className="nl-pennant" />}
              <CargoIcon kind={g} l={l} />
              {goal && <i className="nl-star">★ </i>}
              {city[l]}
            </span>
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
  if (!(active instanceof HTMLElement) || !active.closest('.pf-bar,.pf-training,.nl-shell button')) return
  if (button && !button.disabled) button.focus({ preventScroll: true })
  else active.blur()
}
type Cursor = { step: number; tab: number; index: number; bid: boolean }
function usePanel() {
  const [cursor, setCursor] = useState<Cursor>()
  const [more, setMore] = useState(false)
  return { cursor, setCursor, more, setMore }
}
type Props = {
  state: View
  l: Lang
  submit: (n: number) => void
  again?: () => void
  exit: () => void
  log: () => void
  tutorial: boolean
  finish: boolean
  blocked: boolean
  waiting?: ReactNode
}
export default function Board({
  state: v,
  l,
  submit,
  again,
  exit,
  log,
  tutorial,
  finish,
  blocked,
  waiting,
}: Props) {
  const t = (r: string, e: string) => (l ? e : r),
    d = v.world.rail!,
    i = v.mine,
    c = d.companies[i],
    result = !!v.result,
    build = !d.stage
  const market = d.stage === 3 || d.stage === 4,
    license = goods[d.concession.good][l]
  const post = result && v.options.length > 1
  const charter = d.choices[0]?.kind === 'charter',
    all = d.choices,
    base =
      d.stage === 4
        ? exchangeChoices(d, i)
        : (tutorial ? guidedMoves(d, v.round) : all).filter((m) => !m.premium)
  // Keep the index sent to the server independent of the order on screen.
  if (d.stage === 1) base.sort((a, b) => b.net - a.net)
  if (build)
    base.sort(
      (a, b) =>
        Number(b.kind === 'order') - Number(a.kind === 'order') ||
        (a.kind === 'order' && b.kind === 'order' ? b.net - a.net : 0),
    )
  // Both tables start on step 1. Practising must leave an unfinished
  // investment (including its bid and the report) exactly as the player left it.
  const game = usePanel(),
    lesson = usePanel()
  const { cursor, setCursor, more, setMore } = tutorial ? lesson : game
  const { setCursor: clearLessonCursor, setMore: clearLessonReport } = lesson
  useEffect(() => {
    if (!tutorial) {
      clearLessonCursor(undefined)
      clearLessonReport(false)
    }
  }, [tutorial, clearLessonCursor, clearLessonReport])
  useEffect(() => {
    if (v.end) setCursor(undefined)
  }, [v.end, setCursor])
  const show = (a: Move[], j: number) => a[(j + a.length) % a.length]
  const sealed = all[v.selected]
  const selectedTab = cursor?.step === v.step && (!tutorial || base.some((m) => m.tab === cursor.tab))
  const tab = sealed?.tab ?? (selectedTab ? cursor.tab : (base[0]?.tab ?? 0))
  const options = base.filter((m) => m.tab === tab)
  const current = sealed ?? show(options, cursor?.step === v.step ? cursor.index : 0)
  const bid =
    !tutorial && current?.kind === 'lay' ? all.find((m) => m.premium && m.key === current.key) : undefined
  const bank = current?.safe ? all.find((m) => !m.safe && m.key === current.key) : undefined
  const alternate = bid ?? bank
  const chosen = !sealed && alternate && cursor?.step === v.step && cursor.bid ? alternate : current
  const postChoice = v.selected >= 0 ? v.selected : cursor?.step === v.step ? cursor.index : 0
  const postIndex = post && v.options[postChoice] ? postChoice : 0
  const index = options.findIndex((m) => m.key === current?.key && m.kind === current?.kind)
  const pick = (tab: number, n = 0, bid = false) => setCursor({ step: v.step, tab, index: n, bid })
  const groups =
    build && tab === 1
      ? [
          { kind: 'train', label: t('Локомотив', 'Engine') },
          { kind: 'fast', label: t('Экспресс', 'Express') },
          { kind: 'station', label: t('Вокзал', 'Station') },
        ]
          .map((item) => ({ ...item, index: options.findIndex((m) => m.kind === item.kind) }))
          .filter((item) => item.index >= 0)
      : []
  const selectTab = (next: number) => {
    if (tutorial && !base.some((m) => m.tab === next)) return
    if (next === 1 && groups.length > 1) {
      const currentGroup = groups.findIndex((g) => g.kind === current.kind)
      pick(1, groups[(currentGroup + 1) % groups.length].index)
    } else pick(next)
  }
  const move = (by: number) => {
    const n = post ? v.options.length : options.length
    if (n) pick(tab, ((post ? postIndex : index) + by + n) % n)
  }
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
    if (!v.waiting && !blocked && (result || chosen)) submit(result ? postIndex : all.indexOf(chosen))
  }
  const report = useRef<HTMLElement>(null)
  useEffect(() => {
    if (more) report.current?.focus({ preventScroll: true })
  }, [more])
  const primary = useRef<HTMLButtonElement>(null)
  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  keys.current = (e) => {
    if (blocked || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return
    if (e.code === 'KeyI' || (more && e.code === 'Escape')) {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.repeat) return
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
    if (!result && e.code === 'KeyG' && targets.includes(d.today.city)) focus(d.today.city)
    else if (!result && num >= 0 && num < choices.length) selectTab(num)
    else if ((!result || post) && ['ArrowLeft', 'ArrowUp'].includes(e.code)) move(-1)
    else if ((!result || post) && ['ArrowRight', 'ArrowDown'].includes(e.code)) move(1)
    else if (!result && alternate && e.code === 'KeyB' && !e.repeat) pick(tab, index, chosen !== alternate)
    else if (!e.repeat && ['Enter', 'NumpadEnter', 'Space'].includes(e.code)) {
      if (
        e.target instanceof HTMLElement &&
        e.target.matches('button:focus-visible') &&
        !e.target.matches('.nl-go')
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
    window.addEventListener('keydown', fn, true)
    return () => window.removeEventListener('keydown', fn, true)
  }, [])
  const cup = trophies[d.season][l],
    left = (d.season + 1) * 6 - v.round + Number(!result)
  const hot = orders[d.today.order]
  const preview = chosen?.path ?? []
  const pending = v.waiting || blocked
  const tip =
    chosen?.kind === 'order'
      ? t('Сдайте ящики вместо стройки.', 'Sell crates instead of building.')
      : chosen?.kind === 'lay' && bid
        ? t(
            'Эта ветка доступна и сопернику. Ставка даёт приоритет.',
            'A rival can build here too. A bid buys priority.',
          )
        : tab === 1
          ? t('Нажмите «Парк» снова, чтобы сменить тип.', 'Select Fleet again to switch types.')
          : v.round === 2
            ? t(
                'Соберите два разных ящика для первого заказа.',
                'Collect two different crates to fill an order.',
              )
            : t('Выберите вариант стрелками или на карте.', 'Use arrows or tap a destination.')
  const gain = v.scores[i] - d.opening[i]
  const cashChange = c.cash - (d.openingCash?.[i] ?? c.cash)
  const forecast = outlook(d, i, chosen, l, v.round)
  const help = v.end
    ? t('Касса + активы = капитал', 'Cash + assets = net worth') +
      (v.end.winners.includes(i)
        ? ''
        : t(' · до первого места ', ' · to tie ') + (Math.max(...v.scores) - v.scores[i]))
    : result
      ? v.help[l]
      : d.stage === 3
        ? license +
          t(
            ' · 4 ночи по +2 за каждый ящик, даже чужой. При равенстве решает ♛.',
            ' · 4 nights, +2 per crate, even rivals’ deliveries. ♛ breaks ties.',
          )
        : d.stage === 4
          ? chosen?.safe
            ? t(
                'По +2 за встречный обмен. Без пары груз останется.',
                'Both earn 2. No match keeps your crate.',
              )
            : chosen?.key >= 0
              ? t('С парой +2, без пары банк возьмёт 3.', 'Match +2, otherwise bank −3.')
              : t('Выберите, что отдать → что получить.', 'Choose what to give → what to get.')
          : d.notice[i] && build
            ? d.notice[i][l] + (forecast ? ' · ' + forecast : '')
            : !build
              ? d.outbid?.[i]
                ? d.work[i][l]
                : forecast || d.work[i][l]
              : charter
                ? t(
                    'Льгота до конца игры вместо стройки. Затем рейс.',
                    'A permanent perk instead of building. Then dispatch.',
                  )
                : forecast || tip
  return (
    <main className="pf-play nl-shell" data-stage={d.stage}>
      <section className="nl-chart">
        <div className="nl-top">
          <strong>
            {seasons[d.season][l]} · {v.round}/24
          </strong>
          <span>{t('Цель · максимум капитала', 'Goal · highest net worth')}</span>
          <button onClick={() => setMore(!more)} aria-expanded={more}>
            {more ? t('К карте', 'Map') : t('Сводка', 'Report')} <kbd>I</kbd>
          </button>
        </div>
        <div className="nl-race">
          {v.seats.map(({ name }, j) => (
            <div key={j} style={{ '--company': lines[j] } as CSSProperties} className={j === i ? 'mine' : ''}>
              <span>
                {j === d.priority && !v.end && (
                  <abbr title={t('При равной ставке ходит первым', 'First on tied bids')}>♛ </abbr>
                )}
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
            <aside className="nl-report" ref={report} tabIndex={-1}>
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
                  {d.companies[j].stock.some(Boolean) ? (
                    <Load counts={d.companies[j].stock} l={l} />
                  ) : (
                    t('нет груза', 'empty')
                  )}
                </p>
              ))}
              {!v.end && (
                <p>
                  ♛ {v.seats[d.priority].name} ·{' '}
                  {t(
                    'При равной ставке начинает эта компания, затем по кругу. Корона переходит каждую ночь.',
                    'First on tied bids, then clockwise. The crown rotates nightly.',
                  )}
                </p>
              )}
              <h3>
                {t('Сегодня', 'Tonight')} · {events[d.today.event][l]}
              </h3>
              <p>
                ★ {cities[d.today.city][l]} · {t('разделите 8 между прибывшими', 'split 8 on arrival')}
              </p>
              {v.round < v.total && (
                <p>
                  {t('Завтра', 'Next')} · {events[d.next.event][l]} · ★ {cities[d.next.city][l]} ·{' '}
                  {v.round === 6 ? (
                    t('Выбор льготы вместо стройки', 'Perk replaces building')
                  ) : (
                    <>
                      <Load counts={orders[d.next.order].need} l={l} names /> +5
                    </>
                  )}
                </p>
              )}
              {c.charter >= 0 && (
                <p>
                  {t('Льгота', 'Perk')} · {powers[c.charter][l]}
                </p>
              )}
              {d.concession.owner >= 0 && (
                <p>
                  {t('Лицензия', 'License')} · <CargoIcon kind={d.concession.good} l={l} labelled /> {license}{' '}
                  · {v.seats[d.concession.owner].name}
                  {d.concession.price !== undefined &&
                    d.concession.earned !== undefined &&
                    ' · ' +
                      t('выручка ', 'earned ') +
                      d.concession.earned +
                      t(' при ставке ', ' on bid ') +
                      d.concession.price}
                </p>
              )}
              {d.stage === 4 &&
                d.telegrams?.map(
                  (key, j) =>
                    key >= 0 && (
                      <p key={j}>
                        {v.seats[j].name} · {tradeName(key)[l]}
                      </p>
                    ),
                )}
              <h3>{t('Биржа заказов', 'Orders')}</h3>
              {orders.map((o, j) => (
                <p key={j}>
                  {o.name[l]} · <Load counts={o.need} l={l} names /> ·{' '}
                  <b>
                    +{orderPrice(d.today, c.charter, j)}
                    {v.round < v.total &&
                      v.round !== 6 &&
                      d.next.order === j &&
                      t(' · завтра +', ' · tomorrow +') + orderPrice(d.next, c.charter, j)}
                  </b>
                </p>
              ))}
              <button onClick={() => setMore(false)}>{t('К карте', 'Map')}</button>
            </aside>
          )}
        </div>
        <div className="nl-wire">
          <button
            className="nl-gold"
            disabled={pending || !targets.includes(d.today.city)}
            onClick={() => focus(d.today.city)}
          >
            ★ {cities[d.today.city][l]}{' '}
            {d.stations[d.today.city] === i ? t('· ваш вокзал', '· your station') : '+8'}
            {targets.includes(d.today.city) && <kbd>G</kbd>}
          </button>
          <span>{events[d.today.event][l]}</span>
          {v.round < v.total && v.round !== 6 && (
            <span className="nl-next">
              {t('Завтра', 'Next')} +5 <Load counts={orders[d.next.order].need} l={l} />
            </span>
          )}
        </div>
      </section>
      <section className="nl-ticket">
        <div className="nl-wallet">
          <b>
            {t('Касса', 'Cash')} {c.cash}
          </b>
          <span>
            {t('Дальность', 'Range')} {range(d, i)}
          </span>
          {goods.map((_, k) => (
            <span key={k} style={{ color: goodsColor[k] }}>
              <CargoIcon kind={k} l={l} /> {c.stock[k]}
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
          <p>
            {!result && d.stage === 3 && <CargoIcon kind={d.concession.good} l={l} labelled />} {help}
          </p>
        </div>
        {result ? (
          <div className="nl-receipt" role="status">
            {v.end ? (
              <>
                <Standings v={v} l={l} />
                <strong>
                  {delta(gain)} · {d.work[i][l]} · {v.review?.[l]}
                </strong>
              </>
            ) : (
              <>
                <p>
                  {d.notice[i] && d.notice[i][l] + ' · '}
                  {d.work[i][l]}
                </p>
                <strong>{v.review?.[l]}</strong>
                <p>
                  {t('Капитал', 'Worth')} {v.scores[i]} ({delta(v.scores[i] - d.opening[i])})
                </p>
              </>
            )}
            {!!d.openingCash && (
              <span className="nl-delta">
                {t('Касса', 'Cash')} {delta(cashChange)} · {t('активы', 'assets')} {delta(gain - cashChange)}
              </span>
            )}
            {post && (
              <div className="nl-post">
                <button disabled={pending} onClick={() => move(-1)} aria-label={t('Предыдущий', 'Previous')}>
                  ‹
                </button>
                <span>
                  {t('Предложить всем', 'Public offer')}
                  <b>{v.options[postIndex].title[l]}</b>
                </span>
                <button disabled={pending} onClick={() => move(1)} aria-label={t('Следующий', 'Next')}>
                  ›
                </button>
              </div>
            )}
            <button onClick={log}>{t('Все компании', 'All companies')} ↗</button>
          </div>
        ) : (
          <>
            {!charter && !market && (
              <nav>
                {choices.map((name, j) => (
                  <button
                    key={j}
                    onClick={() => selectTab(j)}
                    disabled={pending || (tutorial && !base.some((m) => m.tab === j))}
                    aria-pressed={tab === j}
                  >
                    <kbd>{j + 1}</kbd>
                    {!build && j < goods.length && <CargoIcon kind={j} l={l} labelled />}
                    {name}
                    {build && j === 2 && base.some((m) => m.tab === j) && (
                      <span className="nl-dot" aria-label={t('Есть заказ', 'Ready to fill')}>
                        •
                      </span>
                    )}
                  </button>
                ))}
              </nav>
            )}
            {groups.length > 1 && (
              <div className="nl-fleet">
                {groups.map((g) => (
                  <button
                    key={g.kind}
                    onClick={() => pick(1, g.index)}
                    disabled={pending}
                    aria-pressed={current?.kind === g.kind}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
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
                  <strong>
                    <MoveTitle m={chosen} l={l} />
                  </strong>
                  <p>
                    <MoveDetail m={chosen} l={l} d={d} seats={v.seats} />
                  </p>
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
            {bank && !pending && (
              <button
                className="nl-bid"
                aria-pressed={chosen === bank}
                onClick={() => pick(tab, index, chosen !== bank)}
              >
                <kbd>B</kbd>{' '}
                {chosen === bank
                  ? t('Отключить банк', 'Disable bank')
                  : t('Если нет пары · банк за 3', 'If unmatched · bank for 3')}
              </button>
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
                  : post && postIndex
                    ? t('Предложить и дальше', 'Post and continue')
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
                {t('Лицензия', 'License')} · <CargoIcon kind={d.concession.good} l={l} labelled /> {license}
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
              {t('Спрос', 'Wanted')} · <Load counts={hot.need} l={l} />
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
  if (m.kind === 'exchange' && m.key >= 0)
    return (l ? 'Give ' : 'Отдать · ') + goods[Math.floor(m.key / 3)][l] + ' → ' + goods[m.key % 3][l]
  return name[l] + (m.net ? ' · ' + delta(m.net) : '')
}
