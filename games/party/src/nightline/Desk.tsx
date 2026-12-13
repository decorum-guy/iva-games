import { delta, sum, type View } from '../table'
import { cities, goods, orders, events } from './data'
import { balance, planExample, project, unlock } from './projection'
import { starFare } from './outlook'
import { cupSplit, licensee, licenseFee, measure, type Move, type RailView } from './rules'

type Language = 0 | 1
export const amount = (n: number) => delta(n).replace('-', '−')
const plus = (n: number) => (n < 0 ? ' − ' : ' + ') + Math.abs(n)

export function tripAmount(d: RailView, m: Move, i: number, capitalBefore?: number) {
  // Cash is a signed increment. The training comparison switches to an
  // absolute total after dispatch, with one new crate in assets.
  const royalty = licensee(d, m) === i ? licenseFee : 0
  const show = (net: number) =>
    capitalBefore === undefined ? amount(net + royalty) : String(capitalBefore + net + royalty + 1)
  const reward = starFare(d, m)
  if (!reward) return show(m.net)
  return show(reward.low) + (reward.low === reward.high ? '' : '…' + show(reward.high))
}

// On night seven the only investment is a permanent perk. A sale or track
// discount in the raw draw has no effect, but all fare events still apply.
export function nightEvent(round: number, event: number, l: Language) {
  return round === 7 && (event === 1 || event === 6)
    ? l
      ? 'Perk and trip only'
      : 'Только льгота и рейс'
    : events[event][l]
}

export function sale(cash: number, worth: number, l: Language, confirmed = false) {
  return l
    ? (confirmed ? 'Sold · +' : 'Cash +') +
        cash +
        ' − ' +
        (cash - worth) +
        ' in crates = ' +
        amount(worth) +
        ' worth'
    : (confirmed ? 'Заказ сдан · +' : 'В кассу +') +
        cash +
        ' − ' +
        (cash - worth) +
        ' за груз = ' +
        amount(worth) +
        ' к капиталу'
}

export function Arithmetic({ v, l }: { v: View; l: Language }) {
  const d = v.world.rail!,
    i = v.mine,
    c = d.companies[i],
    receipt = d.receipts?.[i]
  const {
      flow,
      totals: { tracks, fleet, crates },
    } = balance(d, i),
    assets = tracks + fleet + crates
  const lines = [
    tracks && (l ? 'Tracks ' : 'Пути ') + tracks,
    fleet && (l ? 'Fleet ' : 'Парк ') + fleet,
    crates && (l ? 'Cargo ' : 'Груз ') + crates,
  ].filter(Boolean)
  const profit = v.scores[i] - d.opening[i]
  return (
    <div className="nl-arithmetic">
      {receipt?.kind === 'order' && <small>{sale(receipt.cash, receipt.worth, l)}</small>}
      {!flow && d.openingCash && (
        <span>
          {l ? 'Cash / assets' : 'Касса / активы'}{' '}
          <b>
            {amount(c.cash - d.openingCash[i])} / {amount(profit - c.cash + d.openingCash[i])}
          </b>
        </span>
      )}
      {flow && (
        <span>
          {l ? 'Cash' : 'Касса'}{' '}
          <b>
            {flow.opening}
            {flow.market ? plus(flow.market) : ''}
            {plus(flow.investment)}
            {plus(flow.arrivals)} = {c.cash}
          </b>
        </span>
      )}
      {lines.length > 0 && (
        <span>
          {l ? 'Assets' : 'Активы'} <b>{lines.join(' · ')}</b>
        </span>
      )}
      <span>
        {l ? 'Worth' : 'Капитал'}{' '}
        <b>
          {c.cash} + {assets} = {v.scores[i]} ({amount(profit)})
        </b>
      </span>
    </div>
  )
}

type PlanProps = {
  v: View
  l: Language
  plans: Move[]
  choose: (m: Move) => void
  selected?: Move
  arithmetic: boolean
  disabled: boolean
}
export function Plans({ v, l, plans, choose, selected, arithmetic, disabled }: PlanProps) {
  const d = v.world.rail!,
    i = v.mine,
    c = d.companies[i]
  return (
    <div className="nl-plans" aria-live="polite">
      {plans.map((m, j) => {
        const trip = m.kind === 'travel'
        const set = trip ? unlock(d, i, m.tab, v.round) : undefined
        const quote = trip ? undefined : project(d, i, m)
        const example = arithmetic && !trip ? planExample(d, i, m) : undefined
        const worth = quote?.worth ?? m.net + 1
        const toll = sum(m.fees ?? [])
        const same = trip ? c.stock[m.tab] + 1 : 0
        const triple = same === 2 ? orders.find((o) => o.need[m.tab] === 3) : undefined
        const label = trip
          ? cities[m.key][l] + ' · ' + goods[m.tab][l]
          : m.kind === 'order'
            ? l
              ? 'Sell the pair'
              : 'Сдать пару'
            : m.title[l]
        let detail: string
        if (arithmetic) {
          if (trip) {
            detail =
              (l ? 'Fare ' : 'Рейс ') +
              (m.net + toll) +
              (toll ? (l ? ' − toll ' : ' − сбор ') + toll : '') +
              (l ? ' · crate +1' : ' · ящик +1') +
              (licensee(d, m) === i ? (l ? ' · license +' : ' · лицензия +') + licenseFee : '')
          } else if (example) {
            detail =
              example.invested +
              ' → ' +
              cities[example.city][l] +
              ' ' +
              amount(example.fare) +
              (l ? ' · crate +1' : ' · ящик +1') +
              (example.license ? (l ? ' · license +' : ' · лицензия +') + example.license : '') +
              (example.rent ? (l ? ' · stations +' : ' · вокзалы +') + example.rent : '')
          } else if (m.kind === 'order') detail = sale(m.net, worth, l)
          else
            detail =
              (l ? 'Cash ' : 'Касса ') +
              amount(m.net) +
              (quote?.asset ? (l ? ' · assets ' : ' · активы ') + amount(quote.asset) : '')
        } else if (trip) {
          detail = set
            ? (l ? 'Order tomorrow +' : 'Завтра заказ +') +
              set.price +
              (l ? ' · worth ' : ' · капитал ') +
              amount(set.worth)
            : goods[m.tab][l] +
              ' ×' +
              same +
              (triple ? (l ? ' · three pay from +' : ' · за три от +') + triple.value : '')
        } else if (m.kind === 'order')
          detail =
            (l ? 'Crates −' : 'Груз −') +
            sum(orders[m.key].need) +
            (l ? ' · worth ' : ' · капитал ') +
            amount(worth)
        else if (quote?.trip)
          detail =
            (l ? 'Assets +' : 'Активы +') +
            quote.asset +
            (l ? ' · opens trip ' : ' · откроет рейс ') +
            amount(quote.payout)
        else detail = m.detail[l]
        return (
          <button
            key={m.kind + '-' + m.key}
            type="button"
            onClick={() => choose(m)}
            disabled={disabled}
            aria-pressed={selected === m}
          >
            <i aria-hidden>{j === 0 ? '←' : '→'}</i>
            <span>
              <b>{label}</b>
              <small>{detail}</small>
            </span>
            <strong>
              {example
                ? l
                  ? 'With trip'
                  : 'С рейсом'
                : arithmetic
                  ? l
                    ? 'Worth'
                    : 'Капитал'
                  : l
                    ? 'Cash'
                    : 'Касса'}
              <b>
                {example
                  ? '≈' + example.worth
                  : trip
                    ? tripAmount(d, m, i, arithmetic ? v.scores[i] : undefined)
                    : arithmetic
                      ? v.scores[i] + worth
                      : amount(m.net)}
              </b>
            </strong>
          </button>
        )
      })}
    </div>
  )
}

export function LicenseResult({ v, l }: { v: View; l: Language }) {
  const d = v.world.rail!,
    { owner, price, earned, good } = d.concession
  if (v.round % 6 !== 0 || !d.receipts || owner !== v.mine || price === undefined || earned === undefined)
    return null
  return (
    <div className="nl-license-result">
      <span>
        {goods[good][l]} · {l ? 'license included' : 'лицензия учтена'}
      </span>
      <b>
        {earned} − {price} = {amount(earned - price)}
      </b>
    </div>
  )
}

export function NightChange({ v, l }: { v: View; l: Language }) {
  const d = v.world.rail!,
    i = v.mine
  const profit = v.scores[i] - d.opening[i]
  const cash = d.openingCash ? d.companies[i].cash - d.openingCash[i] : undefined
  return (
    <p className="nl-change">
      <b>
        {l ? 'Tonight ' : 'За ночь '}
        {amount(profit)}
      </b>
      {cash !== undefined && (
        <span>
          {l ? 'cash ' : 'касса '}
          {amount(cash)} · {l ? 'assets ' : 'активы '}
          {amount(profit - cash)}
        </span>
      )}
    </p>
  )
}

export function closing(v: View, l: Language) {
  const d = v.world.rail!,
    i = v.mine
  const peer = v.scores
    .map((n, j) => ({ n, j }))
    .filter((a) => a.j !== i)
    .sort((a, b) => b.n - a.n)[0]
  const gap = v.scores[i] - peer.n,
    cash = d.companies[i].cash - d.companies[peer.j].cash
  const winner = v.end!.winners.includes(i)
  const result =
    gap === 0
      ? l
        ? 'Tied'
        : 'Поровну'
      : winner
        ? (l ? 'Ahead by ' : 'Отрыв ') + gap
        : (l ? 'Behind by ' : 'Отставание ') + -gap
  const name = Array.from(v.seats[peer.j].name)
  const rival = name.length > 14 ? name.slice(0, 13).join('') + '…' : name.join('')
  return (
    result +
    ' (' +
    rival +
    ')' +
    ' · ' +
    (l ? 'cash ' : 'касса ') +
    amount(cash) +
    (l ? ' · assets ' : ' · активы ') +
    amount(gap - cash)
  )
}

// Current progress on the public board. Sealed actions do not move the counter.
export function cupRace(d: RailView, i: number, l: Language) {
  const mine = measure(d, i, d.season)
  const other = Math.max(0, ...d.companies.map((_, j) => (j === i ? 0 : measure(d, j, d.season))))
  const lead = mine - other
  if (!mine && !other) return l ? 'No points yet' : 'Пока по 0'
  return (
    (l ? 'You ' : 'Вы ') +
    mine +
    ' · ' +
    (lead > 0
      ? (l ? 'lead ' : 'отрыв ') + lead
      : lead < 0
        ? (l ? 'best ' : 'лидер ') + other
        : l
          ? 'tied'
          : 'ничья')
  )
}
export function cupProgress(d: RailView, i: number, l: Language) {
  const scores = d.companies.map((_, j) => measure(d, j, d.season))
  const { top, medals, prize } = cupSplit(scores)
  if (!top) return l ? 'No leader yet' : 'Пока без лидера'
  if (scores[i] < top) return (l ? 'To tie ' : 'До лидера ') + (top - scores[i])
  return (medals.length === 1 ? (l ? 'In front · +' : 'Впереди · +') : l ? 'Tie · +' : 'Делите · +') + prize
}
