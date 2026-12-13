import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { cities, goods, lines, edges, seasons, trophies, orders, goodsColor } from './data'
import { CargoIcon, Load } from './Cargo'
import { Report } from './Report'
import { Network } from './Network'
import { type View } from '../table'
import {
  Arithmetic,
  LicenseResult,
  NightChange,
  Plans,
  closing,
  cupProgress,
  cupRace,
  amount,
  sale,
  tripAmount,
  nightEvent,
} from './Desk'
import { advice } from './advice'
import { seasonAlternative, cupForecast, starFare } from './outlook'
import { compareTrips, compareInvestments, goldRoute, project, unlock } from './projection'
import {
  cupReward,
  starReward,
  licensee,
  licenseFee,
  fare,
  range,
  measure,
  exchangeChoices,
  competingOffer,
  replyValue,
  type RailView,
  type Move,
} from './rules'
import { guidedMoves, railGoal } from '../practice'
import { cartography } from './scene'
import { labels, mapX, mapY } from './labels'

type Lang = 0 | 1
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
function MoveDetail({
  m,
  l,
  d,
  seats,
  mine,
}: {
  m: Move
  l: Lang
  d: RailView
  seats: View['seats']
  mine: number
}) {
  if (m.kind === 'exchange') {
    const race = competingOffer(d, mine, m.key)
    if (race) {
      const from = seats[race.from].name,
        other = seats[race.rival].name
      return l
        ? from + ' offered · ' + other + ' has priority'
        : from + ' предлагает · ' + other + ' может опередить'
    }
  }
  if (m.kind === 'auction' && d.concession.recent !== undefined)
    return (
      <>
        {m.key > 0 && m.detail[l] + ' · '}
        {l ? 'Last two nights' : 'За две прошлые ночи'} · {d.concession.recent}{' '}
        {l ? (d.concession.recent === 1 ? 'crate' : 'crates') : 'ящ.'}
      </>
    )
  if (m.kind === 'order') return <Load counts={orders[m.key].need} l={l} names />
  const reward = starFare(d, m)
  const owner = licensee(d, m)
  const toll = m.fees?.reduce((a, b) => a + b, 0) ?? 0
  const included = toll && m.kind === 'travel' ? fare(d, mine, m.path, toll).perk : 0
  const kind =
    (m.kind === 'lay' && !m.link) || m.kind === 'travel' || m.kind === 'station'
      ? d.product[m.path.at(-1)!]
      : undefined
  return (
    <>
      {kind !== undefined && <CargoIcon kind={kind} l={l} labelled={m.kind !== 'station'} />} {m.detail[l]}
      {reward && (
        <>
          {' '}
          · {l ? 'fare ' : 'рейс '}
          {amount(m.net)} · ★{amount(reward.share)}
          {reward.share !== starReward && '…' + amount(starReward)}
        </>
      )}
      {owner >= 0 && (
        <span className="nl-royalty" style={{ color: lines[owner] }}>
          {l ? 'License' : 'Лицензия'} {amount(licenseFee)} →{' '}
          {owner === mine ? (l ? 'you' : 'вам') : seats[owner].name}
        </span>
      )}
      {toll > 0 && m.fees && (
        <span className="nl-tolls">
          {included > 0 && (
            <span>
              {l ? 'Incl. Conductor +' : 'В цене Проводник +'}
              {included}
            </span>
          )}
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
  mine,
  l,
  step,
  path,
  targets,
  focus,
  covered,
  network,
  seats,
}: {
  d: RailView
  mine: number
  l: Lang
  step: number
  path: number[]
  targets: number[]
  focus: (n: number) => void
  covered: boolean
  network: boolean
  seats: View['seats']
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
      stage.current = cartography(el, mine)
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
  }, [restart, mine])
  useEffect(() => {
    stage.current?.update(d, path, step)
  }, [d, path, step, restart, mine])
  const trackKey = JSON.stringify(d.runs)
  const arrivals = !plain && d.runs.some((run) => run.length > 1)
  useLayoutEffect(() => {
    if (!arrivals) return
    const map = ref.current!.parentElement!
    const tags = Array.from(map.querySelectorAll<HTMLElement>('.nl-city > span'))
    const paths: number[][] = JSON.parse(trackKey)
    const arrange = () => {
      const measurements = tags.map((tag) => ({ width: tag.offsetWidth, height: tag.offsetHeight }))
      const placement = labels(map.clientWidth, map.clientHeight, paths, measurements, mine, d.today.city)
      tags.forEach((tag, j) => {
        const pos = placement[j]
        tag.style.visibility = pos ? '' : 'hidden'
        const stop = tag.parentElement!
        stop.style.removeProperty('--leader')
        if (pos) {
          tag.style.transform = 'translate(calc(-50% + ' + pos.x + 'px), ' + pos.y + 'px)'
          const x = Math.sign(pos.x) * Math.max(0, Math.abs(pos.x) - measurements[j].width / 2 + 3)
          const y = pos.y >= 0 ? pos.y : Math.min(0, pos.y + measurements[j].height)
          const length = Math.hypot(x, y)
          if (length > 3) {
            stop.style.setProperty('--leader', length + 2 + 'px')
            stop.style.setProperty('--direction', Math.atan2(y, x) + 'rad')
          }
        }
      })
    }
    const observer = new ResizeObserver(arrange)
    observer.observe(map)
    tags.forEach((tag) => observer.observe(tag))
    arrange()
    return () => {
      observer.disconnect()
      tags.forEach((tag) => {
        tag.style.visibility = ''
        tag.style.transform = ''
        tag.parentElement?.style.removeProperty('--leader')
        tag.parentElement?.style.removeProperty('--direction')
      })
    }
  }, [trackKey, arrivals, mine, l, d.today.city])
  const x = mapX,
    y = mapY
  return (
    <div
      className="nl-map"
      inert={covered}
      data-arrivals={arrivals || undefined}
      data-network={network || undefined}
      data-market={d.stage === 3 || d.stage === 4 || undefined}
    >
      <canvas ref={ref} aria-hidden="true" />
      {arrivals && d.runs[mine]?.length > 1 && (
        <div className="nl-route-plate" aria-hidden="true">
          {cities[d.runs[mine][0]][l]} → {cities[d.runs[mine].at(-1)!][l]}
          <CargoIcon kind={d.product[d.runs[mine].at(-1)!]} l={l} labelled />
        </div>
      )}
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
            stroke="#fffbe6"
            fill="none"
            strokeWidth=".26"
          />
          {path.slice(1).map((b, j) => {
            const a = path[j]
            const turn = (Math.atan2(y(b) - y(a), x(b) - x(a)) * 180) / Math.PI
            return (
              <path
                key={'arrow' + j}
                transform={
                  'translate(' + (x(a) + x(b)) / 2 + ' ' + (y(a) + y(b)) / 2 + ') rotate(' + turn + ')'
                }
                d="M-1 -1.3 L0.7 0 L-1 1.3"
                stroke="#fffbe6"
                strokeWidth=".6"
                fill="none"
              />
            )
          })}
        </svg>
      )}
      {network && <Network d={d} path={path} seats={seats} l={l} />}
      {cities.map((city, j) => {
        const goal = d.today.city === j,
          here = arrivals ? d.runs[mine]?.at(-1) === j : path.includes(j),
          owner = d.stations[j],
          g = d.product[j]
        const label = [
          city[l],
          goods[g][l],
          owner >= 0 ? (l ? 'Station · ' : 'Вокзал · ') + seats[owner].name : '',
        ]
          .filter(Boolean)
          .join(' · ')
        return (
          <button
            key={j}
            className={
              'nl-city' +
              (goal ? ' prize' : '') +
              (here ? ' chosen' : '') +
              (targets.includes(j) ? ' possible' : '')
            }
            data-departure={(arrivals && d.runs[mine]?.[0] === j) || undefined}
            data-important={goal || here || targets.includes(j) || owner === mine || undefined}
            data-interest={goal || owner >= 0 || (d.stage === 3 && g === d.concession.good) || undefined}
            data-stop={(arrivals && d.runs.some((p) => p.at(-1) === j)) || undefined}
            disabled={!targets.includes(j)}
            aria-label={label}
            onClick={() => focus(j)}
            title={label}
            style={
              {
                left: x(j) + '%',
                top: y(j) + '%',
                '--boss': lines[owner] || '#627889',
              } as CSSProperties
            }
          >
            <span>
              {plain && !network && owner >= 0 && <i aria-hidden className="nl-pennant" />}
              {network && owner >= 0 && (
                <i aria-hidden className="nl-symbol" data-kind="station" style={{ color: lines[owner] }} />
              )}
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
  const [hint, setHint] = useState<number>()
  const [calculation, setCalculation] = useState<number>()
  return { cursor, setCursor, more, setMore, hint, setHint, calculation, setCalculation }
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
  repeat?: () => void
  start?: () => void
  returning?: boolean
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
  repeat,
  start,
  returning,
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
        (a.kind === 'order' && b.kind === 'order' ? b.net - a.net : 0) ||
        (a.kind === 'fast' && b.kind === 'fast' && d.traffic ? d.traffic[b.key] - d.traffic[a.key] : 0),
    )
  // Both tables start on step 1. Practising must leave an unfinished
  // investment (including its bid and the report) exactly as the player left it.
  const game = usePanel(),
    lesson = usePanel()
  const { cursor, setCursor, more, setMore, hint, setHint, calculation, setCalculation } = tutorial
    ? lesson
    : game
  const helping = hint === v.step
  const calculate = calculation === v.step
  const toggleHint = () => setHint(helping ? undefined : v.step)
  useEffect(() => {
    setHint(undefined)
    setCalculation(undefined)
  }, [v.step, tutorial, setHint, setCalculation])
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
  const sealed = v.selected >= 0 ? all[v.selected] : undefined
  const selectedTab = cursor?.step === v.step && (!tutorial || base.some((m) => m.tab === cursor.tab))
  const tab = sealed?.tab ?? (selectedTab ? cursor.tab : (base[0]?.tab ?? 0))
  const options = base.filter((m) => m.tab === tab)
  const spotlight = tutorial && v.round < 3
  const fork =
    d.stage === 1 && v.round >= 2
      ? compareTrips(d, i, v.round, base)
      : build && v.round === 3
        ? compareInvestments(d, i, base)
        : []
  const deciding = tutorial && !sealed && fork.length === 2 && !selectedTab
  const plans = deciding || (spotlight && fork.length === 2)
  const current = deciding ? undefined : (sealed ?? show(options, cursor?.step === v.step ? cursor.index : 0))
  const bid =
    !spotlight && current?.kind === 'lay' ? all.find((m) => m.premium && m.key === current.key) : undefined
  const bank = current?.safe ? all.find((m) => !m.safe && m.key === current.key) : undefined
  const alternate = bid ?? bank
  const reply = d.stage === 4 && current?.key === -1 ? replyValue(d, i, base[1]) : undefined
  const chosen = !sealed && alternate && cursor?.step === v.step && cursor.bid ? alternate : current
  const postChoice = v.selected >= 0 ? v.selected : cursor?.step === v.step ? cursor.index : 0
  const postIndex = post && v.options[postChoice] ? postChoice : 0
  const index = options.findIndex((m) => m.key === current?.key && m.kind === current?.kind)
  const pick = (tab: number, n = 0, bid = false) => setCursor({ step: v.step, tab, index: n, bid })
  const selectMove = (m: Move) => pick(m.tab, base.filter((a) => a.tab === m.tab).indexOf(m))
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
  // Keep the original arrow cycle across the fleet. Count and jump within
  // the marked group so a longer list doesn't turn a station into an upgrade.
  const group = groups.findIndex((g) => g.kind === current?.kind)
  const firstInGroup = groups[group]?.index ?? 0
  const groupSize = group >= 0 ? (groups[group + 1]?.index ?? options.length) - firstInGroup : options.length
  const offset = index - firstInGroup
  const jumpList = !plans && !market && groupSize > 1
  const quickJump = jumpList && groupSize > 6
  const selectTab = (next: number) => {
    if (tutorial && !base.some((m) => m.tab === next)) return
    if (next === 1 && groups.length > 1) {
      pick(1, groups[(group + 1) % groups.length].index)
    } else pick(next)
  }
  const move = (by: number) => {
    if (plans) {
      // These two cards display fixed key labels. Repeating the same
      // direction must keep the marked trip, including after an undo.
      selectMove(fork[by < 0 ? 0 : 1])
      return
    }
    const n = post ? v.options.length : options.length
    if (n) pick(tab, ((post ? postIndex : index) + by + n) % n)
  }
  const choices =
    charter || market
      ? [t('Льгота', 'Perk')]
      : build
        ? [t('Пути', 'Rails'), t('Парк', 'Fleet'), t('Заказы', 'Orders'), t('Банк', 'Bank')]
        : [...goods.map((a) => a[l]), t('Пауза', 'Rest')]
  // A station and an express can share a city. Respect the player's active
  // fleet group, and let either end of a bridge select the express.
  const reachable =
    !build || deciding
      ? base.filter((m) => !build || m.kind === 'lay')
      : group >= 0 && current?.kind !== 'train'
        ? options.slice(firstInGroup, firstInGroup + groupSize)
        : options
  const stops = (m: Move) => (m.kind === 'fast' ? m.path : m.path.slice(-1))
  const targets = reachable.flatMap(stops)
  const gold = goldRoute(d, i, base, current)
  const goldTrip = gold?.kind === 'travel' ? tripAmount(d, gold, i) : undefined
  if (gold && !targets.includes(d.today.city)) targets.push(d.today.city)
  const focus = (id: number) => {
    const matches = reachable.filter((m) => stops(m).includes(id))
    if (id === d.today.city && gold && (!build || tab === 0 || !matches.length)) {
      selectMove(gold)
      return
    }
    const m = matches[current ? (matches.indexOf(current) + 1) % matches.length : 0]
    if (m) selectMove(m)
  }
  const action = () => {
    if (v.waiting || blocked) return
    if (deciding) {
      // Enter switches the two live quotes to their balance sheets. Choosing a
      // route (arrows, map, tab or touch) always makes Enter the normal submit.
      setCalculation(calculate ? undefined : v.step)
      return
    }
    if (result) submit(postIndex)
    else if (chosen) submit(all.indexOf(chosen))
  }
  const report = useRef<HTMLElement>(null)
  const forecast = useRef<HTMLDivElement>(null)
  const openForecast = useRef(false)
  function jumpToReport(prices: boolean) {
    const panel = report.current
    if (!panel) return
    panel.focus({ preventScroll: true })
    panel.scrollTop = prices && forecast.current ? forecast.current.offsetTop - 5 : 0
  }
  useLayoutEffect(() => {
    if (!more) return
    jumpToReport(openForecast.current)
    openForecast.current = false
  }, [more])
  const primary = useRef<HTMLButtonElement>(null)
  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  keys.current = (e) => {
    if (blocked || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return
    if (!v.end && (e.code === 'KeyH' || (!more && helping && e.code === 'Escape'))) {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!e.repeat) toggleHint()
      return
    }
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
    if (more && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
      e.preventDefault()
      e.stopImmediatePropagation()
      jumpToReport(e.code === 'ArrowRight')
      return
    }
    if (more || v.end || v.waiting) return
    const num = Number(e.code.match(/^(?:Digit|Numpad)([1-4])$/)?.[1]) - 1
    if (finish && e.code === 'KeyR' && repeat && !e.repeat) repeat()
    else if (finish && num === 0 && start && !e.repeat) start()
    else if (!result && e.code === 'KeyG' && gold) selectMove(gold)
    else if (!result && e.code === 'KeyC' && alternative && !e.repeat) selectMove(alternative)
    else if (!result && num >= 0 && num < choices.length) selectTab(num)
    else if (!result && jumpList && (e.code === 'Home' || e.code === 'End'))
      pick(tab, firstInGroup + (e.code === 'End' ? groupSize - 1 : 0))
    else if (!result && quickJump && e.shiftKey && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
      const next = offset + (e.code === 'ArrowRight' ? 4 : -4)
      pick(tab, firstInGroup + ((next + groupSize) % groupSize))
    } else if ((!result || post) && ['ArrowLeft', 'ArrowUp'].includes(e.code)) move(-1)
    else if ((!result || post) && ['ArrowRight', 'ArrowDown'].includes(e.code)) move(1)
    else if (!result && alternate && e.code === 'KeyB' && !e.repeat) pick(tab, index, chosen !== alternate)
    else if (!e.repeat && ['Enter', 'NumpadEnter', 'Space'].includes(e.code)) {
      if (
        e.target instanceof HTMLElement &&
        e.target.matches('button:focus-visible') &&
        !e.target.matches('.nl-go:not(.nl-start)')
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
  const perkDay = v.round === 7
  const today = nightEvent(v.round, d.today.event, l)
  const tomorrow = nightEvent(v.round + 1, d.next.event, l)
  const hot = orders[d.today.order]
  const quote = chosen?.kind === 'lay' ? project(d, i, chosen) : undefined
  const preview = result
    ? (d.runs[i] ?? [])
    : quote?.reverse && chosen
      ? [...chosen.path].reverse()
      : (chosen?.path ?? [])
  const pending = v.waiting || blocked
  const awarded = d.stage === 1 && v.round % 6 === 0 && d.season > 0 ? cupForecast(d, i).next : undefined
  const contest = !tutorial && v.round > 1 && !v.end && left > 0
  const help = v.end
    ? closing(v, l)
    : calculate && deciding && build && !helping
      ? t(
          'Пример с рейсом. Чужие ходы могут изменить расчёт.',
          'Example trip. Rivals can change the outcome.',
        )
      : advice(v, l, chosen, helping, deciding, !!bid, postIndex)
  const bill = d.receipts?.[i]
  const early = v.round <= 3
  const swing = chosen && v.round % 6 === 0 && build ? seasonAlternative(d, i, base, chosen) : undefined
  const gap = Math.max(...v.scores) - v.scores[i]
  const alternative =
    !deciding &&
    !plans &&
    !sealed &&
    chosen &&
    !market &&
    (swing ??
      fork.find((m) => m !== chosen) ??
      (build && v.round === 1 && chosen.kind === 'lay' ? show(options, index + 1) : undefined))
  const alternateOrder =
    alternative && alternative.kind === 'travel' ? unlock(d, i, alternative.tab, v.round) : undefined
  const context =
    !result &&
    !market &&
    !(tutorial && v.round === 3 && bill?.kind !== 'order') &&
    (build
      ? d.notice[i]?.[l]
      : d.outbid?.[i]
        ? d.work[i][l]
        : bill?.kind === 'order'
          ? sale(bill.cash, bill.worth, l, true)
          : early && bill
            ? d.work[i][l] + ' · ' + t('капитал ', 'worth ') + amount(bill.worth)
            : !bill
              ? d.work[i]?.[l]
              : undefined)
  return (
    <main
      className="pf-play nl-shell"
      data-stage={d.stage}
      data-early={early || undefined}
      data-focus={spotlight || undefined}
      data-choosing={deciding || undefined}
    >
      <section className="nl-chart">
        <div className="nl-top">
          <strong>
            {tutorial
              ? t('Практика', 'Practice') + ' ' + v.round + '/3'
              : seasons[d.season][l] + ' · ' + v.round + '/' + v.total}
            {contest && <span className="nl-pot">{t('Кубок +', 'Cup +') + cupReward}</span>}
          </strong>
          <span>
            {tutorial ? (
              t('Капитал ', 'Worth ') + v.scores[i] + ' / ' + railGoal
            ) : v.round === 1 ? (
              t('Победит лидер по капиталу', 'Highest worth wins')
            ) : v.end ? (
              t('Касса + активы = капитал', 'Cash + assets = worth')
            ) : (
              <>
                {cup}
                {!contest && t(' · итог', ' · result')}
                {contest && (
                  <span className="nl-cup-race">
                    {awarded !== undefined
                      ? t('Вам за кубок ', 'Your cup ') + amount(awarded)
                      : cupRace(d, i, l)}
                  </span>
                )}
                {left > 0 && (
                  <span className="nl-wide">
                    {' '}
                    · {t('осталось ночей ', 'nights left ')}
                    {left}
                  </span>
                )}
              </>
            )}
          </span>
          <div className="nl-tools">
            {!v.end && (
              <button
                type="button"
                aria-pressed={helping}
                onClick={toggleHint}
                title={t('Подсказка к ходу', 'Hint for this step')}
              >
                {quote && !early ? t('Расчёт', 'Estimate') : t('Подсказка', 'Hint')} <kbd>H</kbd>
              </button>
            )}
            <button onClick={() => setMore(!more)} aria-expanded={more}>
              {more ? t('К карте', 'Map') : t('Сводка', 'Report')} <kbd>I</kbd>
            </button>
          </div>
        </div>
        <div className="nl-race">
          {v.seats.map(({ name }, j) => (
            <div key={j} style={{ '--company': lines[j] } as CSSProperties} className={j === i ? 'mine' : ''}>
              <span>
                {j === d.priority && (market || !!bid) && !spotlight && (
                  <abbr
                    title={
                      d.stage === 4
                        ? t('С этой компании начинаем подбирать пары', 'First in the matching queue')
                        : t('При равной ставке ходит первым', 'First on tied bids')
                    }
                  >
                    ♛{' '}
                  </abbr>
                )}
                {v.locked[j] && !result && !tutorial && <i className="nl-ready">✓ </i>}
                {name}
              </span>
              <b>{v.scores[j]}</b>
            </div>
          ))}
        </div>
        <div className="nl-sea">
          <MapView
            d={d}
            mine={i}
            l={l}
            path={preview}
            targets={pending ? [] : targets}
            covered={more}
            network={build && tab === 1 && !deciding && !charter && !result}
            seats={v.seats}
            focus={focus}
            step={v.step}
          />
          {more && (
            <aside className="nl-report" ref={report} tabIndex={-1}>
              <Report v={v} l={l} chosen={chosen} forecast={forecast} />
              <button onClick={() => setMore(false)}>{t('К карте', 'Map')}</button>
            </aside>
          )}
        </div>
        <div className="nl-wire">
          <button className="nl-gold" disabled={pending || !gold} onClick={() => gold && selectMove(gold)}>
            ★ {cities[d.today.city][l]}{' '}
            {d.stations[d.today.city] === i
              ? t('· ваш вокзал', '· your station')
              : goldTrip
                ? t('· рейс ', '· trip ') + goldTrip
                : t('до ', 'up to ') + amount(starReward)}
            {gold && <kbd>G</kbd>}
          </button>
          <span>{today}</span>
          {v.round > 1 && v.round < v.total && !tutorial && (
            <button
              type="button"
              className="nl-next"
              aria-expanded={more}
              onClick={() => {
                openForecast.current = true
                setMore(true)
              }}
            >
              {v.round === 6 ? (
                t('Завтра льгота', 'Perk next')
              ) : (
                <>
                  {t('Завтра', 'Next')} +5 <Load counts={orders[d.next.order].need} l={l} names="wide" />
                </>
              )}{' '}
              ↗
            </button>
          )}
          {more && (
            <nav aria-label={t('Разделы сводки', 'Report sections')} className="nl-sections">
              <button onClick={() => jumpToReport(false)}>← {t('Компании', 'Companies')}</button>
              <button onClick={() => jumpToReport(true)}>
                {v.round === v.total ? t('Цены', 'Prices') : t('Прогноз и цены', 'Outlook & prices')} →
              </button>
            </nav>
          )}
        </div>
      </section>
      <section className="nl-ticket">
        <div className="nl-wallet">
          <b>
            {t('Касса', 'Cash')} {c.cash}
          </b>
          <span>
            {early
              ? '+' + t(' активы ', ' assets ') + (v.scores[i] - c.cash) + ' = ' + v.scores[i]
              : t('Дальность ', 'Range ') + range(d, i)}
          </span>
          {goods.map((_, k) => (
            <span key={k} style={{ color: goodsColor[k] }}>
              <CargoIcon kind={k} l={l} /> {c.stock[k]}
            </span>
          ))}
        </div>
        {d.coveredNight !== undefined && (
          <div className="nl-past" role="status">
            {t('Ночь ', 'Night ')}
            {d.coveredNight}
            {t(' · один ход за вас сделал бот', ' · a bot covered one choice for you')}
          </div>
        )}
        {context && (
          <div className="nl-past">
            <span>✓</span> {context}
          </div>
        )}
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
              (v.waiting ? (
                t('✓ Принято', '✓ Locked in') +
                (sealed && (sealed.net || sealed.kind === 'travel') && !market
                  ? ' · ' + tripAmount(d, sealed, i)
                  : '')
              ) : result ? (
                v.round % 6 === 0 ? (
                  v.headline[l]
                ) : (
                  <>
                    <span className="nl-en-route">{t('В пути', 'En route')}</span>
                    <span className="nl-arrived">{v.headline[l]}</span>
                  </>
                )
              ) : market ? (
                v.headline[l]
              ) : charter ? (
                t('Выберите льготу', 'Pick a perk')
              ) : build ? (
                deciding ? (
                  t('Ваш план', 'Your plan')
                ) : spotlight && build && options.length === 1 ? (
                  t('Учебный путь', 'Practice line')
                ) : spotlight || (v.round === 1 && chosen?.kind === 'lay') ? (
                  t('Проложите путь', 'Build a track')
                ) : (
                  t('Вложение', 'Invest in…')
                )
              ) : plans ? (
                t('Куда ехать?', 'Which stop?')
              ) : (
                t('Маршрут', 'All aboard!')
              ))}
          </h2>
          <p className={helping ? 'nl-hint' : ''} aria-live="polite">
            {!result && !v.waiting && d.stage === 3 && <CargoIcon kind={d.concession.good} l={l} labelled />}{' '}
            {finish && !helping
              ? v.scores[i] >= railGoal
                ? t('Практика пройдена', 'Practice complete')
                : t('Можно повторить', 'Try again')
              : help}
          </p>
        </div>
        {result ? (
          <div className="nl-receipt" role="status">
            {v.end ? (
              <>
                <Standings v={v} l={l} />
                <NightChange v={v} l={l} />
                <strong>
                  {d.work[i][l]} · {v.review?.[l]}
                </strong>
              </>
            ) : (
              <>
                <p>
                  {d.notice[i] && v.round % 6 !== 3 && d.notice[i][l] + ' · '}
                  {d.work[i][l]}
                </p>
                <strong>{v.review?.[l]}</strong>
                <Arithmetic v={v} l={l} />
              </>
            )}
            <LicenseResult v={v} l={l} />
            {post && (
              <div className="nl-post">
                <button disabled={pending} onClick={() => move(-1)} aria-label={t('Предыдущий', 'Previous')}>
                  ‹
                </button>
                <span>
                  {t('Всем · обмен завтра', 'Public · swap tomorrow')}
                  <b>{v.options[postIndex].title[l]}</b>
                </span>
                <button disabled={pending} onClick={() => move(1)} aria-label={t('Следующий', 'Next')}>
                  ›
                </button>
              </div>
            )}
            <button onClick={log}>{t('Все компании', 'All companies')} ↗</button>
            {finish && (
              <div className="nl-again">
                {repeat && (
                  <button onClick={repeat}>
                    <kbd>R</kbd> {t('Повторить', 'Repeat')}
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            {!charter && !market && !spotlight && (
              <nav>
                {choices.map((name, j) => (
                  <button
                    key={j}
                    onClick={() => selectTab(j)}
                    disabled={pending || (tutorial && !base.some((m) => m.tab === j))}
                    aria-pressed={!deciding && tab === j}
                  >
                    <kbd>{j + 1}</kbd>
                    {!build && j < goods.length && <CargoIcon kind={j} l={l} labelled />}
                    {name}
                    {j === 1 && groups.length > 1 && (
                      <span aria-hidden className="nl-cycle">
                        ↻
                      </span>
                    )}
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
                    {g.kind !== 'train' && <i aria-hidden className="nl-symbol" data-kind={g.kind} />}
                    {g.label}
                  </button>
                ))}
              </div>
            )}
            {plans ? (
              <Plans
                v={v}
                l={l}
                plans={fork}
                choose={(plan) => {
                  selectMove(plan)
                  // A pointer selection otherwise consumes the next Enter on the
                  // plan button, even though the ticket says Enter dispatches.
                  focusMove(primary.current)
                }}
                selected={chosen}
                arithmetic={calculate && deciding}
                disabled={pending}
              />
            ) : chosen ? (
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
                    {groupSize > 1 ? offset + 1 + ' / ' + groupSize : null}
                    {quickJump && <span className="nl-skip"> · Shift + ← → ×4</span>}
                  </small>
                  <strong>
                    <MoveTitle m={chosen} l={l} />
                  </strong>
                  <p>
                    {reply && !pending ? (
                      t('Предложение · ', 'Offer from ') + v.seats[reply.partner].name
                    ) : (
                      <MoveDetail m={chosen} l={l} d={d} seats={v.seats} mine={i} />
                    )}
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
                      'Соберите два или три разных ящика либо три одинаковых.',
                      'Collect two or three different crates, or three alike.',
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
            <div className="nl-extras">
              {quote && chosen && (early || helping) && !plans && (
                <div className="nl-quote">
                  <span>
                    {t('Путь', 'Track')} {amount(quote.cash)} · {t('актив', 'asset')} +{quote.asset}
                  </span>
                  <b>
                    {t('Капитал ', 'Worth ')}
                    {v.scores[i]} → {v.scores[i] + quote.worth}
                  </b>
                  {quote.trip && (
                    <span>
                      {quote.trip.key !== chosen.path[1]
                        ? cities[quote.trip.key][l] + ' '
                        : quote.royalty
                          ? t('Рейс ', 'Trip ')
                          : t('Затем рейс ', 'Then a trip ')}
                      {amount(quote.payout)}
                      {quote.royalty > 0 && t(' (лицензия +', ' (license +') + quote.royalty + ')'} ·{' '}
                      {goods[quote.trip.tab][l]} +1
                      {quote.trip.key === d.today.city && t(' · ★ до +', ' · ★ up to +') + starReward}
                    </span>
                  )}
                </div>
              )}
              {alternative && alternative !== chosen && !pending && (
                <button type="button" className="nl-other" onClick={() => selectMove(alternative)}>
                  <span>
                    <kbd>C</kbd> {t('Или', 'Or')} ·{' '}
                    {swing?.kind === 'fast' ? t('Экспресс', 'Express') : alternative.title[l]}
                  </span>
                  <b>
                    {swing
                      ? t('Капитал ', 'Worth ') +
                        amount(project(d, i, swing).worth) +
                        t(' · кубок до ', ' · cup up to ') +
                        amount(cupForecast(d, i, swing).next)
                      : tripAmount(d, alternative, i)}
                    {!swing &&
                      (alternative.kind === 'lay' && !alternative.link
                        ? ' · ' + goods[d.product[alternative.path[1]]][l]
                        : alternative.kind === 'travel'
                          ? ' · ' +
                            goods[alternative.tab][l] +
                            (alternateOrder ? t(' → заказ +', ' → order +') + alternateOrder.price : '')
                          : '')}
                  </b>
                </button>
              )}
              {bank && !pending && (
                <button
                  className="nl-bid"
                  aria-pressed={chosen === bank}
                  onClick={() => pick(tab, index, chosen !== bank)}
                >
                  <kbd>B</kbd>{' '}
                  {chosen === bank
                    ? t('Без пары −3 · снять', 'Unmatched −3 · cancel bank')
                    : t('Подключить банк за 3', 'Enable bank backup for 3')}
                </button>
              )}
              {reply && !pending && (
                <span className="nl-bid nl-trade-note">
                  {t('Вариант справа', 'Next choice')} · {base[1].title[l]}
                </span>
              )}
              {!reply && !bank && !pending && d.stage === 4 && c.cash >= 3 && base.some((m) => m.safe) && (
                <span className="nl-bid nl-trade-note">
                  {chosen?.key === -1
                    ? t('Встречный обмен даёт каждому +2', 'Matched swaps pay +2 each')
                    : t('У других игроков нет такого груза', 'No other player holds this cargo')}
                </span>
              )}
              {bid && chosen && !pending && (
                <button
                  className="nl-bid"
                  aria-pressed={!!chosen.premium}
                  onClick={() => pick(tab, index, !chosen.premium)}
                >
                  <kbd>B</kbd>{' '}
                  {chosen.premium
                    ? t('Снять доплату 3', 'Remove 3 bid')
                    : t('Приоритет · +3 к цене', 'Priority · add 3 to price')}
                </button>
              )}
            </div>
          </>
        )}
        {v.end && waiting}
        {(v.end ? undefined : waiting) ??
          (v.end ? (
            <div className="nl-acts">
              {again && (
                <button className="nl-go" onClick={again} data-choice="1">
                  <kbd>1</kbd> {t('Реванш', 'Rematch')}
                </button>
              )}
              {!again && <span>{t('Реванш запускает ведущий', 'The host can start a rematch')}</span>}
              <button onClick={exit} data-choice="2">
                <kbd>2</kbd> {t('Выйти', 'Leave')}
              </button>
            </div>
          ) : finish && start ? (
            <div className="nl-course-actions">
              <button className="nl-go nl-start" onClick={start} data-choice="1">
                <span>{t('Играть 24 ночи', 'Play 24 nights')}</span>
                <kbd>1</kbd>
              </button>
              <button className="nl-to-menu" onClick={action} ref={primary}>
                {t('В меню', 'Menu')} <kbd>Enter ↵</kbd>
              </button>
            </div>
          ) : (
            <button
              className="nl-go"
              ref={primary}
              data-choice="1"
              disabled={pending || (!result && !chosen && !deciding)}
              onClick={action}
            >
              {result
                ? finish
                  ? returning
                    ? t('Вернуться в партию', 'Return to game')
                    : t('Закончить обучение', 'End practice')
                  : post && postIndex
                    ? t('Предложить и дальше', 'Post and continue')
                    : t('Следующая ночь', 'Next night')
                : deciding
                  ? calculate
                    ? t('К сравнению планов', 'Back to plans')
                    : t('Расчёт до выбора', 'Compare before choosing')
                  : !chosen
                    ? t('Выберите раздел', 'Switch tabs')
                    : joinAction(chosen, l, d, i)}{' '}
              <kbd>Enter ↵</kbd>
            </button>
          ))}
        <div className="nl-bottom">
          {early ? (
            <div className="nl-objective">
              <span>{t('Капитал = касса + активы', 'Worth = cash + assets')}</span>
              <b>
                {v.round === 1
                  ? t('★ Премию 8 делят прибывшие', '★ Arrivals split 8')
                  : v.round === 2
                    ? t('Заказ заменит стройку, рейс останется', 'Selling replaces building, keep your trip')
                    : t('I · Цены и кубок сезона', 'I · Prices and season cup')}
              </b>
            </div>
          ) : (
            <>
              {!v.end && gap > 0 && (
                <div className="nl-gap">
                  <span>{t('До лидера по капиталу', 'Worth gap')}</span>
                  <b>{gap}</b>
                </div>
              )}
              {d.concession.owner >= 0 && (
                <div>
                  <span>
                    {t('Лицензия', 'License')} · <CargoIcon kind={d.concession.good} l={l} labelled />{' '}
                    {license}
                  </span>
                  <b>{v.seats[d.concession.owner].name}</b>
                </div>
              )}
              <div className="nl-cup-detail">
                <span>
                  {t('Кубок', 'Cup')} · {cup}
                </span>
                <b>
                  {measure(d, i, d.season)} · {cupProgress(d, i, l)}
                </b>
              </div>
              {!perkDay && (
                <div>
                  <span>
                    {t('Спрос', 'Wanted')} · <Load counts={hot.need} l={l} />
                  </span>
                  <b>+5</b>
                </div>
              )}
              {v.round < v.total && (
                <div>
                  <span>
                    {t('Завтра', 'Next')} · {tomorrow}
                  </span>
                  <b>★ {cities[d.next.city][l]}</b>
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </main>
  )
}
function joinAction(m: Move, l: Lang, d: RailView, i: number) {
  const name = {
    auction: m.key ? ['Поставить', 'Bid'] : ['Пас', 'Pass'],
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
  if (m.kind === 'travel') return name[l] + ' · ' + tripAmount(d, m, i)
  return name[l] + (m.net ? ' · ' + amount(m.net) : '')
}
