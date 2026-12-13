import { w, join, pick, delta, die, shuffle, best, sum, setGame, type Words, type Table } from '../table'
import { cities, goods, edges, adjacent, trophies, orders, cargo, events, seasons } from './data'
export type Company = {
  cash: number
  range: number
  stock: number[]
  visited: number[]
  deals: number
  last: number
  charter: number
}
export type News = { event: number; city: number; order: number }
export type Rail = {
  companies: Company[]
  owner: number[]
  fast: boolean[]
  stations: number[]
  product: number[]
  concession: { good: number; owner: number; recent?: number; price?: number; earned?: number }
  notice: Words[]
  priority: number
  today: News
  next: News
  work: Words[]
  runs: number[][]
  opening: number[]
  openingCash?: number[]
  // Absent in PR 180 saves. Never reinterpret an in-flight command.
  telegrams?: number[]
  traffic?: number[]
  outbid?: boolean[]
}
export type Move = {
  kind:
    | 'auction'
    | 'exchange'
    | 'lay'
    | 'train'
    | 'station'
    | 'fast'
    | 'order'
    | 'bank'
    | 'travel'
    | 'wait'
    | 'charter'
  tab: number
  title: Words
  detail: Words
  net: number
  path: number[]
  key: number
  premium?: boolean
  safe?: boolean
  fees?: number[]
}
export interface RailView extends Rail {
  choices: Move[]
  stage: number
  season: number
}
type State = Table<Rail>
const charters = [w('Путеец', 'Pioneer'), w('Купец', 'Merchant'), w('Проводник', 'Conductor')]
export const powers = [
  w('Ветки дешевле на 2, за каждую свою в активы +1', 'Save 2 per track, gain 1 per owned track'),
  w('Каждый заказ приносит ещё 2', 'Earn 2 extra on each order'),
  w('За каждый рейс по чужим путям +3', 'Earn 3 extra per trip using rival rails'),
]
const companyName = (s: State, i: number) => s.seats[i].label ?? w(s.seats[i].name)
const team = (s: State, seats: number[]) =>
  join(
    seats.map((i) => companyName(s, i)),
    ', ',
  )
const unit = w('монет', 'coins')
const pair = (a: number, b: number) => join([cities[a], cities[b]], ' → ')
const own = (owners: number[], i: number) => owners.flatMap((v, k) => (v === i ? [k] : []))
const fastCount = (d: Rail, i: number) => own(d.owner, i).filter((k) => d.fast[k]).length
export const seasonOf = (round: number) => Math.floor((round - 1) / 6)
export const measure = (d: Rail, i: number, season: number) => {
  const c = d.companies[i]
  return [c.visited.length, own(d.owner, i).length, c.deals, own(d.stations, i).length + fastCount(d, i)][
    season
  ]
}
export const value = (d: Rail, i: number) => {
  const c = d.companies[i],
    n = own(d.owner, i).length
  return (
    c.cash +
    (c.charter === 0 ? 3 : 2) * n +
    4 * Math.floor(n / 3) +
    4 * fastCount(d, i) +
    5 * (own(d.stations, i).length - 1) +
    3 * (c.range - 2) +
    sum(c.stock)
  )
}
export const range = (d: Rail, i: number) => d.companies[i].range + Number(d.today.event === 0)
export function reach(d: Rail, i: number) {
  const found = new Set(own(d.stations, i))
  for (const k of own(d.owner, i)) {
    found.add(edges[k].a)
    found.add(edges[k].b)
  }
  return found
}
// Prefer the cheapest itinerary within range. Search by hop count, keep the best fare per stop.
export function routes(d: Rail, i: number) {
  const toll = (k: number) => (d.owner[k] === i ? 0 : (d.fast[k] ? 4 : 2) * (d.today.event === 5 ? 2 : 1))
  type Stop = { path: number[]; cost: number; fees: number[] }
  const out = new Map<number, Stop>()
  for (const start of own(d.stations, i))
    out.set(start, { path: [start], cost: 0, fees: d.companies.map(() => 0) })
  let layer = [...out.values()]
  for (let n = 0; n < range(d, i); n++) {
    const next = new Set<number>()
    for (const { path, cost, fees } of layer) {
      for (const { k, city } of adjacent[path.at(-1)!]) {
        const price = cost + toll(k),
          owner = d.owner[k]
        if (owner < 0 || price >= (out.get(city)?.cost ?? Infinity)) continue
        const share = fees.slice()
        share[owner] += toll(k)
        out.set(city, { path: [...path, city], cost: price, fees: share })
        next.add(city)
      }
    }
    layer = [...next].map((k) => out.get(k)!)
  }
  return out
}
export function investments(s: State, i: number) {
  const d = s.data,
    c = d.companies[i],
    group = reach(d, i),
    moves: Move[] = []
  if (s.round === 7 && c.charter < 0)
    return charters.map((title, key): Move => ({
      kind: 'charter',
      tab: 0,
      title,
      detail: powers[key],
      net: 0,
      path: [],
      key,
    }))
  const rivals = d.companies.flatMap((_, j) => (i === j ? [] : [reach(d, j)]))
  for (const [key, { a, b, cost }] of edges.entries()) {
    if (d.owner[key] !== -1 || (!group.has(a) && !group.has(b))) continue
    const [u, v] = group.has(a) ? [a, b] : [b, a]
    const price = Math.max(1, cost - (d.today.event === 1 ? 2 : 0) - (c.charter === 0 ? 2 : 0))
    const disputed = rivals.some((area) => area.has(u) || area.has(v))
    for (const premium of disputed ? [false, true] : [false]) {
      const net = -price - (premium ? 3 : 0)
      if (c.cash + net < 0) continue
      const asset = (own(d.owner, i).length % 3 === 2 ? 6 : 2) + Number(c.charter === 0)
      moves.push({
        kind: 'lay',
        tab: 0,
        key,
        title: pair(u, v),
        path: [u, v],
        premium,
        net,
        detail: join([
          goods[d.product[v]],
          asset >= 6
            ? w('тройка · актив +' + asset, 'triple · assets +' + asset)
            : w('актив +' + asset, 'assets +' + asset),
          ...(disputed ? [premium ? w('ставка +3', 'bid +3') : w('возможен спор', 'contested')] : []),
        ]),
      })
    }
  }
  const offer = (
    kind: Move['kind'],
    key: number,
    title: Words,
    detail: Words,
    cost: number,
    path: number[] = [],
  ) => {
    if (cost <= c.cash) moves.push({ kind, key, title, detail, tab: 1, path, net: -cost })
  }
  if (c.range < 5)
    offer(
      'train',
      -1,
      w('Локомотив', 'Locomotive'),
      w(
        'Дальность ' + c.range + ' → ' + (c.range + 1) + ' · актив +3',
        'Range ' + c.range + ' → ' + (c.range + 1) + ' · assets +3',
      ),
      c.range + 4,
    )
  for (const k of own(d.owner, i)) {
    if (d.fast[k]) continue
    const { a, b } = edges[k]
    offer(
      'fast',
      k,
      pair(a, b),
      join([
        w('Экспресс · сбор 2 → 4 · актив +4', 'Express · toll 2 → 4 · assets +4'),
        ...(d.traffic ? [w('чужих рейсов ' + d.traffic[k], 'rival trips ' + d.traffic[k])] : []),
      ]),
      5,
      [a, b],
    )
  }
  for (const [k, v] of d.stations.entries()) {
    if (v !== -1) continue
    const remote = !group.has(k)
    if (remote && own(d.stations, i).length > 2) continue
    offer(
      'station',
      k,
      join([w('Вокзал', 'Station'), cities[k]], ' '),
      w('Новый старт · +1 за ночь и актив +5', 'New start · +1 per night and assets +5'),
      remote ? 14 : 10,
      [k],
    )
  }
  for (const [key, { need, name: title }] of orders.entries()) {
    if (need.some((n, k) => c.stock[k] < n)) continue
    const net = orderPrice(d.today, c.charter, key)
    moves.push({ kind: 'order', title, net, key, tab: 2, path: [], detail: cargo(need) })
  }
  moves.push({
    kind: 'bank',
    tab: 3,
    title: w('Взять субсидию', 'Take subsidy'),
    detail: w('Пропустите стройку. Рейс остаётся.', 'Skip building. Keep your trip.'),
    key: -1,
    net: 2,
    path: [],
  })
  return moves
}
export function dispatch(s: State, i: number) {
  const d = s.data,
    c = d.companies[i],
    moves: Move[] = []
  for (const [key, { path, cost, fees }] of routes(d, i)) {
    if (path.length < 2) continue
    const product = d.product[key],
      news = d.today
    const extra =
      (!c.visited.includes(key) ? (news.event === 7 ? 7 : 3) : c.last === key ? -3 : 0) +
      (news.event === product + 2 ? 4 : 0) +
      (cost && c.charter === 2 ? 3 : 0)
    const gross = 3 + Math.min(3, path.length - 2) + extra,
      net = gross - cost
    if (net + c.cash < 0) continue
    moves.push({
      kind: 'travel',
      tab: product,
      key,
      net,
      fees,
      path,
      title: pair(path[0], key),
      detail: join([
        goods[product],
        w('рейс ' + gross + ' − сбор ' + cost, 'fare ' + gross + ' − toll ' + cost),
        ...(!c.visited.includes(key)
          ? [w('новый город', 'first visit')]
          : c.last === key
            ? [w('повтор', 'repeat')]
            : []),
        ...(key === news.city ? [w('премия до +8', 'up to +8')] : []),
      ]),
    })
  }
  moves.push({
    kind: 'wait',
    tab: 3,
    key: -1,
    title: w('Почтовый вагон', 'Mail shuttle'),
    detail: w('Дежурный рейс без товара', 'Local service without goods'),
    net: 2,
    path: [],
  })
  return moves
}
// The third night of each season auctions freight rights. On the fifth, meet at the exchange.
export const stage = (s: State) =>
  s.recap
    ? 2
    : s.round % 6 === 3 || s.round % 6 === 5
      ? s.phase === 0
        ? s.round % 6 === 3
          ? 3
          : 4
        : s.phase - 1
      : s.phase
// The optional telegram rides on the previous recap. No actual trade vote is
// sent until everyone has seen the public requests, including on reconnect.
function telegrams(d: Rail, i: number) {
  const keys = [-1]
  d.companies[i].stock.forEach((n, give) => {
    if (!n) return
    for (let take = 0; take < goods.length; take++) {
      if (give !== take && d.companies.some((p, j) => i !== j && p.stock[take])) keys.push(give * 3 + take)
    }
  })
  return keys
}
export const reverseTrade = (key: number) => (key % 3) * 3 + Math.floor(key / 3)
export const tradeName = (key: number) => join([goods[Math.floor(key / 3)], goods[key % 3]], ' → ')
export const orderPrice = (day: News, charter: number, key: number) =>
  orders[key].value + (key === day.order ? 5 : 0) + (charter === 1 ? 2 : 0) + (day.event === 6 ? 4 : 0)

export function exchangeChoices(d: RailView, i: number) {
  const reply = (m: Move) => m.key >= 0 && d.telegrams?.some((k, j) => j !== i && k === reverseTrade(m.key))
  const ownOffer = (m: Move) => m.key >= 0 && d.telegrams?.[i] === m.key
  return d.choices
    .filter((m) => m.safe || !d.choices.some((x) => x.safe && x.key === m.key))
    .sort((a, b) => Number(ownOffer(b)) - Number(ownOffer(a)) || Number(!!reply(b)) - Number(!!reply(a)))
}

function swapGain(d: Rail, i: number, key: number) {
  const { stock, charter } = d.companies[i]
  const give = Math.floor(key / 3),
    take = key % 3
  const bestOrder = (counts: number[]) =>
    Math.max(
      0,
      ...orders.map(({ need }, k) =>
        need.every((n, j) => counts[j] >= n) ? orderPrice(d.today, charter, k) - sum(need) : 0,
      ),
    )
  const next = stock.slice()
  next[give]--
  next[take]++
  return bestOrder(next) - bestOrder(stock) + Math.sign(stock[give] - stock[take] - 1)
}
// Find deals that neither side regrets. A company can still reject the offer,
// change partners or pay the bank for a better order.
function broker(d: Rail) {
  const matches: { i: number; j: number; key: number; gain: number }[] = []
  const queue = priority(d)
  for (const [pos, i] of queue.entries()) {
    for (const key of telegrams(d, i).slice(1)) {
      const gain = swapGain(d, i, key)
      if (gain < -1) continue
      for (const j of queue.slice(pos + 1)) {
        if (!d.companies[j].stock[key % 3]) continue
        const other = swapGain(d, j, reverseTrade(key))
        if (other >= -1 && gain + other > 0) matches.push({ i, j, key, gain: gain + other })
      }
    }
  }
  const plan = d.companies.map(() => -1)
  for (const { i, j, key } of matches.sort((a, b) => b.gain - a.gain)) {
    if (plan[i] >= 0 || plan[j] >= 0) continue
    plan[i] = key
    plan[j] = reverseTrade(key)
  }
  return plan
}
export function market(s: State, i: number): Move[] {
  const d = s.data,
    c = d.companies[i],
    lot = d.concession.good
  if (stage(s) === 3)
    return [0, 3, 6, 9, 12, 16, 20, 24]
      .filter((key) => key <= c.cash && (!d.telegrams || key < 8 * d.companies.length))
      .map((key) => ({
        kind: 'auction',
        key,
        net: -key,
        path: [],
        tab: 0,
        title: key ? join([w('Ставка', 'Bid'), w('' + key)], ' ') : w('Не участвовать', 'Pass'),
        detail: key
          ? w(
              'До окупаемости · ' + Math.ceil(key / 2) + ' ящ. · платит победитель',
              'Break even at ' + Math.ceil(key / 2) + ' loads · winner pays',
            )
          : join([goods[lot], w('4 ночи', '4 nights')]),
      }))
  const out: Move[] = [
    {
      kind: 'exchange',
      key: -1,
      net: 0,
      path: [],
      tab: 0,
      title: w('Оставить груз', 'Keep crates'),
      detail: w('Или договоритесь о встречном обмене', 'Or agree on a swap'),
    },
  ]
  c.stock.forEach((count, give) => {
    if (!count) return
    for (let take = 0; take < goods.length; take++) {
      if (give === take) continue
      const key = give * 3 + take
      const partner = d.companies.flatMap((p, j) =>
        j !== i && p.stock[take] && (d.telegrams || p.cash >= 3) ? [s.seats[j].name] : [],
      )
      const quoted = d.telegrams?.flatMap((offer, j) =>
        i !== j && offer === reverseTrade(key) ? [s.seats[j].name] : [],
      )
      const detail = quoted?.length
        ? join([w('Встречная ·', 'Offer from'), w(quoted.join(', '))], ' ')
        : partner.length
          ? join([w('Владельцы ·', 'Held by'), w(partner.join(', '))], ' ')
          : w('Только у банка · −3', 'Bank only · −3')
      const move: Move = { kind: 'exchange', key, net: 0, path: [], tab: 0, title: tradeName(key), detail }
      if (c.cash >= 3) out.push(move)
      if (d.telegrams && partner.length) out.push({ ...move, safe: true })
    }
  })
  return out
}
export function settle(s: State) {
  const d = s.data,
    ballots = d.companies.map((_, i) => market(s, i)[s.votes[i]]),
    plans = ballots.map((m) => m.key),
    queue = priority(d)
  if (stage(s) === 3) {
    const top = Math.max(...plans),
      j = top ? queue.find((k) => plans[k] === top)! : -1
    d.concession.owner = j
    if (j >= 0 && d.telegrams) {
      d.concession.price = top
      d.concession.earned = 0
    }
    if (j >= 0) d.companies[j].cash -= top
    const award =
      j < 0
        ? w('Торги не состоялись', 'No bids')
        : join([goods[d.concession.good], join([companyName(s, j), w('−' + top)], ' ')])
    d.notice = plans.map((n) => join([w('Ставка ' + n, 'Bid ' + n), award]))
  } else {
    const paired = new Set<number>()
    d.notice = d.companies.map(() => w('Без обмена', 'Kept cargo'))
    for (const i of queue) {
      const key = plans[i]
      if (paired.has(i) || key < 0) continue
      const give = Math.floor(key / 3),
        take = key % 3
      const j = queue.find((k) => !paired.has(k) && plans[k] === take * 3 + give)
      const transfer = (who: number, a: number, b: number, partner?: number) => {
        paired.add(who)
        const c = d.companies[who]
        c.stock[a]--
        c.stock[b]++
        c.cash += partner === undefined ? -3 : 2
        d.notice[who] = join([
          join([goods[a], goods[b]], ' → '),
          partner === undefined ? w('банк −3', 'bank −3') : join([companyName(s, partner), w('+2')], ' '),
        ])
      }
      if (j === undefined && ballots[i].safe) {
        d.notice[i] = w('Без пары · груз остался у вас', 'No match · cargo kept')
        continue
      }
      transfer(i, give, take, j)
      if (j !== undefined) transfer(j, take, give, i)
    }
  }
  s.scores = d.companies.map((_, j) => value(d, j))
}
const moves = (s: State, i: number) =>
  stage(s) > 2 ? market(s, i) : stage(s) === 1 ? dispatch(s, i) : investments(s, i)
function news(s: State, last?: News): News {
  const next = (n: number, except: number | undefined) => {
    const a = die(s, except === undefined ? n : n - 1)
    return except !== undefined && a >= except ? a + 1 : a
  }
  return {
    event: next(events.length, last?.event),
    city: next(cities.length, last?.city),
    order: next(orders.length, last?.order),
  }
}
function priority(d: Rail) {
  return d.companies.map((_, j) => (j + d.priority) % d.companies.length)
}
function build(s: State) {
  const d = s.data,
    plans = d.companies.map((_, i) => investments(s, i)[s.votes[i]])
  d.work = d.companies.map(() => w(''))
  if (d.telegrams) d.outbid = plans.map(() => false)
  // Freeze all quotations before applying any order. Cash is debited only to the winner.
  const order = priority(d).sort((a, b) => Number(!!plans[b].premium) - Number(!!plans[a].premium))
  for (const i of order) {
    const c = d.companies[i],
      { kind, key, title, net, premium } = plans[i]
    if ((kind === 'lay' && d.owner[key] !== -1) || (kind === 'station' && d.stations[key] !== -1)) {
      d.work[i] = join([title, w('перехватили · возврат и +2', 'lost bid · refund and +2')])
      if (d.outbid) d.outbid[i] = true
      c.cash += 2
      continue
    }
    c.cash += net
    if (kind === 'lay') d.owner[key] = i
    if (kind === 'station') d.stations[key] = i
    if (kind === 'train') c.range++
    if (kind === 'fast') d.fast[key] = true
    if (kind === 'charter') c.charter = key
    if (kind === 'order') {
      c.deals++
      c.stock = c.stock.map((n, j) => n - orders[key].need[j])
    }
    d.work[i] = join([
      title,
      ...(premium ? [w('ставка', 'bid')] : kind === 'fast' ? [w('экспресс', 'express')] : []),
      ...(kind === 'charter'
        ? key === 0
          ? [w('активы +' + own(d.owner, i).length, 'assets +' + own(d.owner, i).length)]
          : [powers[key]]
        : [w(delta(net))]),
    ])
  }
  s.scores = d.companies.map((_, j) => value(d, j))
}
function run(s: State) {
  const d = s.data,
    plans = d.companies.map((_, i) => dispatch(s, i)[s.votes[i]]),
    season = seasonOf(s.round),
    closing = s.round % 6 === 0
  d.runs = plans.map((p) => p.path)
  const traffic = d.traffic
  if (traffic)
    d.runs.forEach((path, i) => {
      for (let n = 1; n < path.length; n++) {
        const k = adjacent[path[n - 1]].find(({ city }) => city === path[n])!.k
        if (d.owner[k] !== i) traffic[k]++
      }
    })
  const duties = d.companies.map((_, j) => sum(plans.map((p) => p.fees?.[j] ?? 0)))
  const licensed = plans.filter(({ key }) => key >= 0 && d.product[key] === d.concession.good).length
  if (d.concession.recent !== undefined && s.round % 6 > 0 && s.round % 6 < 3) d.concession.recent += licensed
  if (d.concession.earned !== undefined) d.concession.earned += licensed * 2
  const payouts = plans.map(({ key, net }, i) => {
    const c = d.companies[i],
      arrivals = key === d.today.city ? plans.filter((x) => x.key === key).length : 0,
      award = arrivals ? Math.floor(8 / arrivals) : 0
    if (key >= 0) {
      c.stock[d.product[key]]++
      if (!c.visited.includes(key)) c.visited.push(key)
    }
    c.last = key
    const rent = own(d.stations, i).length - 1
    const license = d.concession.owner === i ? licensed * 2 : 0
    c.cash += net + award + duties[i] + rent + license
    return join([
      key < 0 ? w('Дежурный рейс', 'Shuttle') : join([cities[key], goods[d.product[key]]]),
      w(delta(net)),
      ...(award
        ? [w('премия +' + award, 'prize +' + award), ...(arrivals > 1 ? [w('8 ÷ ' + arrivals)] : [])]
        : []),
      ...(duties[i] ? [w('сборы +' + duties[i], 'tolls +' + duties[i])] : []),
      ...(license ? [w('лицензия +' + license, 'license +' + license)] : []),
      ...(closing &&
      d.concession.owner === i &&
      d.concession.earned !== undefined &&
      d.concession.price !== undefined
        ? [
            w(
              'итог лицензии ' + delta(d.concession.earned - d.concession.price),
              'license net ' + delta(d.concession.earned - d.concession.price),
            ),
          ]
        : []),
      ...(rent ? [w('вокзалы +' + rent, 'stations +' + rent)] : []),
    ])
  })
  const record = d.companies.map((_, i) => measure(d, i, season)),
    top = Math.max(...record)
  const medals = closing && top ? own(record, top) : [],
    prize = medals.length ? Math.floor(16 / medals.length) : 0
  for (const i of medals) d.companies[i].cash += prize
  s.scores = d.companies.map((_, j) => value(d, j))
  const feedback = payouts.map((p, i) =>
    join([
      p,
      ...(medals.includes(i)
        ? [w('кубок +' + prize, 'cup +' + prize), ...(medals.length > 1 ? [w('16 ÷ ' + medals.length)] : [])]
        : []),
    ]),
  )
  const high = Math.max(...s.scores)
  const leaders = own(s.scores, high)
  const names = team(s, leaders)
  return {
    positive: true,
    headline: closing
      ? join([seasons[season], w('Итоги', 'Results')])
      : w('Поезда прибыли', 'Trains have arrived'),
    help: medals.length
      ? join([trophies[season], join([team(s, medals), w('+' + prize)], ' ')])
      : join([
          leaders.length > 1 ? w('Делят первое место', 'Tied for first') : w('Лидер', 'Leading'),
          names,
          w(String(high)),
        ]),
    labels: s.scores.map((n, j) => w(delta(n - d.opening[j]))),
    feedback,
    notes: feedback.map((p, j) =>
      join([
        companyName(s, j),
        ...(d.notice[j] ? [d.notice[j]] : []),
        d.work[j],
        p,
        ...(d.openingCash
          ? [
              join([
                w(
                  'касса ' + delta(d.companies[j].cash - d.openingCash[j]),
                  'cash ' + delta(d.companies[j].cash - d.openingCash[j]),
                ),
                w(
                  'активы ' + delta(s.scores[j] - d.opening[j] - d.companies[j].cash + d.openingCash[j]),
                  'assets ' + delta(s.scores[j] - d.opening[j] - d.companies[j].cash + d.openingCash[j]),
                ),
              ]),
            ]
          : []),
        w('Капитал ' + s.scores[j], 'Worth ' + s.scores[j]),
      ]),
    ),
  }
}
export default setGame<Rail>({
  tagline: w('Всё идёт по расписанию. Даже конец света.', 'Even the end of the world runs on time.'),
  goal: w('Максимальный капитал за 24 ночи', 'Highest net worth in 24 nights'),
  action: w('Следующая ночь', 'Next night'),
  unit,
  guide: [
    w(
      'За 24 ночи наберите больше всех капитала. Он равен кассе плюс активы. Пути стоят по 2, тройка путей ещё 4, ящик 1, улучшение поезда 3, экспресс 4, новый вокзал 5.',
      'Maximise net worth in 24 nights. Cash plus 2 per track, 4 per triple of tracks, 1 per crate, 3 per engine level, 4 per express and 5 per added station.',
    ),
    w(
      'Ночью выберите стройку, затем рейс. 1–4 меняют раздел, стрелки перебирают варианты, Enter подтверждает. Можно коснуться города и подтвердить кнопкой.',
      'Build, then dispatch. Use 1–4 for tabs, arrows for options and Enter to confirm. Or tap a city and confirm.',
    ),
    w(
      'Растите от своих путей и вокзалов. За каждый новый вокзал +1 в ночь. При споре за ветку ставка +3 обгонит обычную. При равенстве первой строит компания с короной, далее по кругу. Проигравшим возвращаются деньги и ещё 2.',
      'Grow from your tracks and stations. New stations pay 1 per night. A +3 bid beats a normal bid for a track. The crown leads clockwise on ties. A lost bid returns your money plus 2.',
    ),
    w(
      'Из любого своего вокзала по любым путям в город без вашего вокзала. Маршрут выбирается по наименьшему сбору в пределах дальности. Соседу по 2 за участок или 4 за экспресс.',
      'From any home station to a city without your station. Take the lowest toll within range. Pay rivals 2 per track or 4 per express.',
    ),
    w(
      'Рейс приносит 3 и ещё по 1 за второй, третий и четвёртый участки. Новый город +3, дважды подряд в один город −3. Золотой город делит 8 между прибывшими с округлением вниз. Указанная сумма уже учитывает тарифы, кроме премии.',
      'Fare 3 plus 1 each for segments 2–4. First visit +3, repeat on consecutive nights −3. The gold city splits 8 among arrivals, rounded down. Fares show everything except the prize.',
    ),
    w(
      'Город выдаёт ящик. Вместо стройки сдайте набор в «Заказах». Там семь постоянных рецептов. Спрос меняется каждую ночь. С седьмой ночи выберите одну льготу до конца партии.',
      'Each destination gives a crate. Instead of building, turn in one of seven sets under Orders. Demand changes nightly. Pick a permanent perk on night 7.',
    ),
    w(
      'В третью ночь сезона торгуемся за лицензию. Максимальная ставка побеждает, при равенстве действует корона. До конца сезона владелец получает от банка 2 монеты за каждую доставку этого товара любой компанией.',
      'Bid for a license on the third night of each season. Highest bid wins, crown breaks ties. The bank pays its owner 2 per delivery of that product by any company until season end.',
    ),
    w(
      'В итогах четвёртой ночи предложите груз всем. На пятую подтвердите выбор тайно. За встречные заявки оба получают по 2, пары формируются от короны. Без пары ящик останется у вас. Клавиша B подключает банк за 3. В старых партиях и при обмене только с банком спишут 3 автоматически, если нет пары.',
      'Post a public offer after night four. Confirm privately on night five. Matching starts at the crown and pays 2 to each partner. Without a match keep your crate, or press B for bank cover at 3. In older saves and bank-only trades an unmatched swap always costs 3.',
    ),
    w(
      'Раз в шесть ночей лидеры сезона делят 16 монет. Считаются все достижения с начала игры. Нулевой результат награды не даёт.',
      'Every six nights the season leaders split 16 coins. Progress counts from the start. Zero earns no prize.',
    ),
  ],
  setup(s) {
    const bases = s.seats.length === 2 ? [4, 5] : s.seats.length === 3 ? [0, 11, 16] : [0, 18, 2, 16]
    const start = shuffle(s, bases),
      companies = s.seats.map(() => ({
        cash: 16,
        stock: [0, 0, 0],
        visited: [],
        deals: 0,
        last: -1,
        range: 2,
        charter: -1,
      }))
    const stations = cities.map((_, j) => start.indexOf(j))
    const offset = die(s, 3),
      permutation = shuffle(s, [0, 1, 2])
    const product = cities.map(
      (_, j) => permutation[([0, 1, 2, 2, 0, 1, 0, 1, 2, 0, 2, 1, 0, 1, 0, 2, 2, 0, 1][j] + offset) % 3],
    )
    const today = { city: 9, event: 1, order: 3 }
    return {
      companies,
      product,
      stations,
      owner: edges.map(() => -1),
      fast: edges.map(() => false),
      priority: die(s, s.seats.length),
      today,
      next: news(s, today),
      notice: [],
      concession: { good: die(s, 3), owner: -1, recent: 0 },
      work: [],
      opening: [],
      telegrams: [],
      traffic: edges.map(() => 0),
      runs: [],
    }
  },
  recapOptions(s, i) {
    if (!s.data.telegrams || s.round % 6 !== 4) return
    return telegrams(s.data, i).map((key) =>
      pick(key < 0 ? w('Без предложения', 'No offer') : tradeName(key)),
    )
  },
  deal(s) {
    const d = s.data
    if (s.round > 1) {
      d.priority = (d.priority + 1) % s.seats.length
      d.today = d.next
      d.next = news(s, d.today)
    }
    if (d.telegrams) {
      d.telegrams = []
      if (s.round % 6 === 5) {
        const suggested = broker(d)
        d.telegrams = s.seats.map(({ bot }, i) => (bot ? suggested[i] : (telegrams(d, i)[s.votes[i]] ?? -1)))
      }
    }
    d.notice = []
    delete d.outbid
    if (s.round > 1 && s.round % 6 === 1)
      d.concession = {
        good: (d.concession.good + 1 + die(s, 2)) % 3,
        owner: -1,
        ...(d.telegrams ? { recent: 0 } : {}),
      }
    d.runs = []
    d.work = []
    s.scores = d.companies.map((_, i) => value(d, i))
    d.opening = s.scores.slice()
    d.openingCash = d.companies.map((p) => p.cash)
  },
  options(s, i) {
    const work = !stage(s)
    return {
      label: seasons[seasonOf(s.round)],
      headline:
        stage(s) === 3
          ? w('Аукцион', 'Auction')
          : stage(s) === 4
            ? w('Обмен', 'Exchange')
            : work
              ? w('Инвестиции', 'Investments')
              : w('Рейс', 'Dispatch'),
      help: events[s.data.today.event],
      options: moves(s, i).map((a) => pick(a.title, join([a.detail, w(delta(a.net))]))),
    }
  },
  bot(s, i, l) {
    const d = s.data,
      c = d.companies[i],
      all = moves(s, i)
    // Thinking time and the number of legal moves must not change tomorrow's weather.
    const dice = d.telegrams
      ? { ...s, seed: s.seed ^ Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(s.step, 0x85ebca6b) }
      : s
    if (l === 'easy') return die(dice, all.length)
    const suggested = d.telegrams && stage(s) === 4 ? broker(d)[i] : -1
    const season = seasonOf(s.round),
      remain = s.total - s.round
    const expert = l === 'hard' && !!d.telegrams
    const rivals = s.seats.length - 1
    const gap =
      expert && season !== 2
        ? Math.max(...d.companies.map((_, j) => (j === i ? -1 : measure(d, j, season)))) -
          measure(d, i, season)
        : 0
    // A single extra point can win a full cup or break a tie on the closing night.
    const swing = expert && season !== 2 && gap >= 0 && gap <= 1 && s.round % 6 === 0
    const available = expert && stage(s) === 0 ? routes(d, i) : undefined
    // A remote branch can still earn tolls as a link between two other networks.
    const networks =
      expert && rivals > 1 && available
        ? d.companies.map((_, j) => (j === i ? new Set<number>() : reach(d, j)))
        : []
    const checkLot = rivals > 1 && d.telegrams && stage(s) === 3
    const goodsInReach =
      checkLot && dispatch(s, i).some((m) => m.key >= 0 && d.product[m.key] === d.concession.good)
    const discount = checkLot ? (goodsInReach ? 1 : 3) : 0
    const utility = all.map((m) => {
      const { kind, key, net } = m
      const noise = die(dice, 100) / (l === 'hard' ? 60 : 19)
      if (kind === 'auction') {
        const target = Math.max(0, s.seats.length * 2 + die(dice, 6) - 2 - discount)
        return noise - Math.abs(target - key)
      }
      if (kind === 'exchange') {
        if (d.telegrams) {
          if (key === -1) return 0
          const offer = d.telegrams.some((k, j) => j !== i && k === reverseTrade(key))
          const likely = key === suggested || offer
          if (m.safe && !likely) return -1
          return swapGain(d, i, key) + (m.safe ? 2 : -3.5) + noise * 0.3
        }
        if (key === -1) return 2.5
        const a = Math.floor(key / 3),
          b = key % 3
        return (
          c.stock[a] -
          2 * c.stock[b] +
          Number(d.companies.some((p, j) => i !== j && p.stock[b] > p.stock[a])) * 1.1 +
          noise * 0.38
        )
      }
      if (kind === 'travel') {
        const product = d.product[key],
          fresh = !c.visited.includes(key)
        const readsMarket = l === 'hard' && d.telegrams && remain > 0 && s.round !== 6
        const ready =
          readsMarket &&
          orders[d.next.order].need.every((n, j) => (j === product ? c.stock[j] + 1 === n : c.stock[j] >= n))
        const feeToLeader = Math.max(0, ...m.fees!.map((n, j) => (s.scores[j] >= s.scores[i] ? n : 0)))
        return (
          net +
          (d.concession.owner === i && d.concession.good === product ? 2 : 0) +
          1 +
          Number(fresh && season === 0) * (swing ? 11 : 2) +
          (key === d.today.city ? 6 : 0) +
          (ready ? 3.8 : 0) -
          (expert ? Math.max(feeToLeader * 0.4, sum(m.fees!) / rivals) : 0) +
          (c.stock[product] === 0 && (remain || !d.telegrams) ? 2.3 : 0) +
          noise
        )
      }
      if (kind === 'charter') {
        const rivals = reach(d, i)
        const shared = d.owner.filter(
          (j, k) => j !== i && j !== -1 && (rivals.has(edges[k].a) || rivals.has(edges[k].b)),
        ).length
        return (
          noise +
          ((key === 0 && measure(d, i, 1) < 4) || (key === 1 && c.deals >= 2) || (key === 2 && shared >= 2)
            ? 0.18
            : 0)
        )
      }
      if (kind === 'lay') {
        const dest = m.path[1],
          outside = !reach(d, i).has(dest)
        const needed = c.stock[d.product[dest]] === 0
        const contested = m.premium
        const departure = available?.get(m.path[0])
        const near = departure && departure.path.length <= range(d, i)
        const connection = available && near && outside && !available.has(dest)
        const junction = networks.some((area) => area.has(dest) || area.has(m.path[0]))
        const usable = !expert || connection || junction
        const contest = season === 1 && swing && d.priority !== i
        const growth = outside && remain > 1 && usable ? (needed ? 4 : 2) : 0
        return (
          net +
          (contested && season === 1 ? (contest ? 3.5 : 3) : 0) +
          2 +
          (measure(d, i, 1) % 3 === 2 ? 4 : 0) +
          growth +
          Number(junction && outside) * 0.55 +
          Number(c.charter === 0 && expert) +
          (season === 1 ? (swing ? 12 : 4) : 0) +
          (s.round <= 2 ? 12 : 0) +
          (dest === 9 ? 1.5 : 0) +
          (connection && !c.visited.includes(dest) && season === 0 ? 1.4 : 0) +
          (dest === d.today.city && connection
            ? 7
            : usable && (dest === d.next.city || dest === d.today.city)
              ? 4
              : 0) +
          noise
        )
      }
      if (kind === 'order')
        return (
          net -
          sum(orders[key].need) +
          (season === 2 ? 4 : 0) -
          (key !== 3 && d.today.order !== key && Math.max(...c.stock) < 3 && remain > 2 ? 8 : 0) +
          noise
        )
      if (kind === 'train') {
        const upgrade = c.range < 3 && s.round > 3 && remain > 8
        if (!available || !upgrade) return (upgrade ? 5 : 0) + noise
        const companies = d.companies.slice()
        companies[i] = { ...c, range: c.range + 1 }
        const extra = routes({ ...d, companies }, i)
        return (
          2 +
          Math.min(5, extra.size - available.size) +
          (extra.has(d.today.city) && !available.has(d.today.city) ? 6 : 0) +
          noise
        )
      }
      if (kind === 'station')
        return (
          net +
          5 +
          remain * 0.41 +
          (season === 3 ? 4 : 0) +
          (remain > 15 && own(d.stations, i).length === 1 && s.round > 3 ? 4 : 0) +
          noise
        )
      if (kind === 'fast')
        return (
          (season === 3 ? (swing ? 12 : 4) : 0) +
          noise +
          (l === 'hard' && d.traffic ? Math.min(1.7, d.traffic[key] * 0.61) : 0)
        )
      return net + noise
    })
    return best(utility)
  },
  resolve(s) {
    if (stage(s) > 2) {
      settle(s)
      return
    }
    if (!stage(s)) {
      build(s)
      return
    }
    return run(s)
  },
  end(s) {
    if (s.round < s.total) return
    const top = Math.max(...s.scores),
      winners = own(s.scores, top)
    return {
      winners,
      headline: w(
        (winners.length > 1 ? 'Ничья · ' : 'Победа · ') + team(s, winners)[0],
        (winners.length > 1 ? 'Draw · ' : 'Winner · ') + team(s, winners)[1],
      ),
      help: w('Капитал ' + top, 'Worth ' + top),
    }
  },
  world(s, i) {
    return {
      rail: {
        ...s.data,
        choices: s.recap ? [] : moves(s, i),
        season: seasonOf(s.round),
        stage: stage(s),
      },
    }
  },
})
