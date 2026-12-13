import { it, expect } from 'vitest'
import { practice, guidedMoves, coach, railGoal } from '../practice'
import { create, choose, view, planBot } from '../engine'
import type { Table } from '../table'
import { advice } from './advice'
import { edges } from './data'
import { fare, assets, value, dispatch, type Rail, type Move, stage } from './rules'
import {
  balance,
  compareInvestments,
  compareTrips,
  goldRoute,
  planExample,
  project,
  unlock,
} from './projection'

const lesson = () => practice('nightline', ['You', 'Anna', 'Leon', 'Max']) as Table<Rail>
const state = (s: Table<Rail>) => view(s, 0).world.rail!
const options = (s: Table<Rail>) => guidedMoves(state(s), s.round)
function take(s: Table<Rail>, move?: Move) {
  const d = state(s)
  const n = move
    ? d.choices.findIndex((m) => m.kind === move.kind && m.key === move.key && m.premium === move.premium)
    : 0
  expect(n).toBeGreaterThanOrEqual(0)
  expect(choose(s, 0, s.step, n, 1)).toBe(true)
}
it('teaches two viable plans on an ordinary deal without a forced sale or a private payout', () => {
  const s = lesson()
  expect(s).toEqual(create('nightline', s.seats, 3701, 0))
  const [hotel] = options(s)
  expect(hotel.title[1]).toBe('Mist → Hotel')
  expect(project(state(s), 0, hotel)).toMatchObject({ cash: -1, asset: 2, worth: 1, trip: { net: 6 } })
  take(s, hotel)
  take(s, options(s)[0])
  expect(balance(s.data, 0)).toEqual({
    totals: { tracks: 2, crates: 1, fleet: 0 },
    flow: { opening: 16, market: 0, investment: -1, arrivals: 6 },
  })
  expect(s.data.companies[0].cash).toBe(21)
  expect(s.scores[0]).toBe(24)
  take(s)
  take(s, options(s)[0])
  const [cash, pair] = compareTrips(state(s), 0, s.round, options(s))
  expect([cash.net, pair.net]).toEqual([10, 5])
  expect(unlock(state(s), 0, cash.tab, 2)).toBeUndefined()
  expect(unlock(state(s), 0, pair.tab, 2)).toMatchObject({ price: 11, worth: 9 })
  for (const trip of [cash, pair]) {
    const t = structuredClone(s)
    take(t, trip)
    expect(t.scores[0]).toBe(trip === cash ? 33 : 28)
    take(t)
    expect(stage(t)).toBe(3)
    take(t) // pass
    const offered = options(t)
    expect(offered).toEqual(state(t).choices)
    const [liquid, line] = compareInvestments(state(t), 0, offered)
    expect(liquid.kind).toBe(trip === cash ? 'bank' : 'order')
    expect(line.kind).toBe('lay')
    const d = state(t)
    expect(d.notice[0][0]).toMatch(/Пас · Лицензия «Чай» за 9/)
    expect(d.notice[0][1]).toContain('Pass · Tea license for 9')
    const candidate = trip === cash ? line : liquid
    const example = planExample(d, 0, candidate)!
    expect(example.worth).toBe(44)
    expect(example.invested).toBe(trip === cash ? 36 : 37)
    expect(example.fare).toBe(trip === cash ? 7 : 6)
    take(t, candidate)
    expect(t.scores[0]).toBe(example.invested)
    if (trip === pair) {
      expect(t.data.receipts![0]).toMatchObject({ kind: 'order', cash: 11, worth: 9 })
      expect(t.data.companies[0].stock).toEqual([0, 0, 0])
    } else {
      expect(t.data.receipts![0].worth).toBe(3)
      expect(t.data.companies[0].stock).toEqual([0, 0, 2])
    }
    const destination = dispatch(t, 0).find((m) => m.key === example.city)
    expect(destination).toBeDefined()
    take(t, destination)
    expect(t.scores[0]).toBe(example.worth)
    expect(t.scores[0]).toBe(44)
    expect(t.recap).toBeTruthy()
  }
})

it('offers a reachable practice goal after every opening and explains both outcomes', () => {
  const finals = new Map<string, number[]>()
  const examples = new Map<number, Table<Rail>>()
  function visit(s: Table<Rail>, path: number[]) {
    if (s.recap && s.round === 3) {
      const key = path.join('/')
      if (!finals.has(key)) finals.set(key, [])
      finals.get(key)!.push(s.scores[0])
      examples.set(s.scores[0], s)
      return
    }
    const moves = s.recap ? [undefined] : options(s)
    for (const [i, m] of moves.entries()) {
      const next = structuredClone(s)
      take(next, m)
      visit(next, s.round < 3 ? [...path, i] : path)
    }
  }
  const sample = lesson()
  visit(sample, [])
  expect(finals.size).toBe(6)
  for (const scores of finals.values()) {
    expect(Math.max(...scores)).toBeGreaterThanOrEqual(railGoal)
    expect(Math.min(...scores)).toBeLessThan(railGoal)
  }
  expect(coach(sample)[0]).toContain(String(railGoal))
  expect(coach(examples.get(railGoal)!)[0]).toContain('Цель достигнута')
  expect(coach(examples.get(railGoal - 1)!)[1]).toContain('Short by 1.')
})

it('finds the reachable gold approach across investment tabs and cycles all three lines without bidding', () => {
  const s = create(
    'nightline',
    ['You', 'Max', 'Ava', 'Leo'].map((name, i) => (i ? { name, bot: 'normal' as const } : { name })),
    3811,
    0,
  ) as Table<Rail>
  const track = (key: number) =>
    state(s).choices.find((m) => m.kind === 'lay' && m.path[1] === key && !m.premium)!
  for (const stop of [15, 10]) {
    take(s, track(stop))
    take(
      s,
      state(s).choices.find((m) => m.kind === 'travel' && m.key === stop),
    )
    take(s)
  }
  take(
    s,
    state(s).choices.find((m) => m.kind === 'auction' && m.key === 6),
  )
  const d = state(s),
    moves = d.choices
  expect(d.today.city).toBe(14)
  const approaches = moves.filter((m) => m.kind === 'lay' && !m.premium && m.path[1] === 14)
  expect(approaches.map((m) => m.path[0])).toEqual([10, 15, 18])
  expect(project(d, 0, approaches[0]).trip).toBeUndefined()
  const first = goldRoute(
    d,
    0,
    moves,
    moves.find((m) => m.tab === 3),
  )!
  expect(first).toBe(approaches[1])
  const second = goldRoute(d, 0, moves, first)!
  expect(second).toBe(approaches[2])
  expect(goldRoute(d, 0, moves, second)).toBe(approaches[0])
  expect(goldRoute(d, 0, moves, approaches[0])).toBe(first)
  expect(
    goldRoute(
      d,
      0,
      moves.filter((m) => m.kind === 'station'),
    ),
  ).toBeUndefined()
  for (const m of [first, second]) {
    expect(project(d, 0, m).trip?.key).toBe(d.today.city)
    const copy = structuredClone(s)
    take(copy, m)
    const travel = state(copy)
    expect(goldRoute(travel, 0, travel.choices)).toMatchObject({ kind: 'travel', key: 14 })
  }
})

// A real keyboard playthrough reached Fort by closing the small triangle
// behind it. The new rail is traversed from its second end on the train's trip.

function archLinks() {
  const s = create('nightline', [{ name: 'You' }, { name: 'Max' }], 7110, 0) as Table<Rail>
  s.round = 11
  s.step = 35
  s.phase = 1
  const d = s.data
  d.stations.fill(-1)
  d.stations[5] = 0
  d.stations[8] = 1
  d.owner.fill(-1)
  for (const [a, b] of [
    [5, 9],
    [9, 10],
    [5, 6],
    [9, 14],
    [4, 5],
    [1, 5],
  ])
    d.owner[edges.findIndex((e) => e.a === a && e.b === b)] = 0
  d.today = { city: 1, order: 1, event: 1 }
  d.next = { city: 11, order: 3, event: 7 }
  d.concession = { owner: 1, good: 2, earned: 4, price: 3, recent: 1 }
  d.product[10] = 0
  Object.assign(d.companies[0], {
    cash: 143,
    stock: [1, 0, 2],
    charter: 0,
    last: 0,
    visited: [9, 10, 4, 6, 14, 3, 1, 0],
    deals: 3,
  })
  s.scores = d.companies.map((_, i) => value(d, i))
  return s
}
it('tells the player that the Ebb to Arch link is optional for the same fare', () => {
  const s = archLinks(),
    v = view(s, 0)
  const m = state(s).choices.find(
    (a) => a.kind === 'lay' && a.path[0] === 6 && a.path[1] === 10 && !a.premium,
  )!
  expect(dispatch(s, 0).find((a) => a.key === 10)).toMatchObject({ path: [5, 9, 10], net: 4 })
  expect(project(state(s), 0, m)).toMatchObject({
    cash: -1,
    asset: 3,
    trip: { key: 10, net: 4, path: [5, 6, 10] },
  })
  expect(advice(v, 0, m, false, false, false)).toBe('Арка · +4 и без стройки')
  expect(advice(v, 1, m, false, false, false)).toContain('Arch · +4 even without building')
  expect(advice(v, 0, m, true, false, false)).toContain('Соседи заплатят сбор')
  const cape = state(s).choices.find((a) => a.kind === 'station' && a.key === 11)!
  expect(advice(v, 0, cape, false, false, false)).toContain('★ завтра')
  expect(advice(v, 1, cape, false, false, false)).toContain('★ tomorrow')
})
it('compares the old and new net fare, including the same license on both trips and changing tolls', () => {
  const s = archLinks()
  s.data.concession = { good: 0, owner: 0 }
  for (const owner of [0, 1]) {
    const edge = edges.findIndex((e) => e.a === 9 && e.b === 10)
    s.data.owner[edge] = owner
    const v = view(s, 0)
    const m = state(s).choices.find(
      (a) => a.kind === 'lay' && a.path[0] === 5 && a.path[1] === 10 && !a.premium,
    )!
    const fare = owner ? '+4 → +5' : '+6 → +5'
    expect(advice(v, 0, m, false, false, !!owner)).toContain(fare)
    expect(advice(v, 1, m, false, false, !!owner)).toContain(fare)
    if (!owner) expect(advice(v, 1, m, true, false, false)).toContain('Arch ' + fare)
    const copy = structuredClone(s)
    take(copy, m)
    const bank = view(copy, 1).world.rail!.choices.findIndex((t) => t.kind === 'bank')
    expect(choose(copy, 1, copy.step, bank, 1)).toBe(true)
    expect(dispatch(copy, 0).find((t) => t.key === 10)).toMatchObject({ net: 3, path: [5, 10] })
  }
})

function sailLink() {
  const s = create('nightline', [{ name: 'You' }, { name: 'Max' }], 100, 0) as Table<Rail>
  s.round = 11
  s.phase = 1
  s.step = 35
  const d = s.data
  d.today = { event: 4, city: 7, order: 1 }
  d.stations.fill(-1)
  d.stations[4] = 0
  d.stations[5] = 1
  d.product[7] = 2
  d.product[3] = 1
  for (const [a, b] of [
    [0, 4],
    [0, 3],
    [3, 7],
  ]) {
    d.owner[edges.findIndex((e) => e.a === a && e.b === b)] = 0
  }
  Object.assign(d.companies[0], { cash: 198, charter: 0, visited: [7, 3], last: 3 })
  s.scores = d.companies.map((_, i) => value(d, i))
  return s
}
it('finds a two-leg star trip via a link back to the departure station without revealing or changing a bid', () => {
  const s = sailLink()
  const d = state(s)
  const link = d.choices.find((m) => m.kind === 'lay' && m.path[0] === 3 && m.path[1] === 4 && !m.premium)!
  expect(dispatch(s, 0).some((m) => m.key === 7)).toBe(false)
  expect(goldRoute(d, 0, d.choices)).toBe(link)
  expect(d.choices[planBot(s, 0, 'hard')]).toBe(link)
  expect(link.title[1]).toBe('Sail ↔ Brink')
  expect(project(d, 0, link)).toMatchObject({
    cash: -1,
    trip: { key: 7, net: 8, path: [4, 3, 7] },
    reverse: true,
  })
  expect(advice(view(s, 0), 0, link, false, false, false)).toContain('Форт')
  expect(advice(view(s, 0), 1, link, false, false, false)).toContain('Fort')
  const before = view(s, 1).world.rail!
  const keep = before.choices.findIndex((m) => m.kind === 'bank')
  expect(choose(s, 1, s.step, keep, 1)).toBe(true)
  const newer = state(s)
  expect(goldRoute(newer, 0, newer.choices)).toEqual(link)
  take(s, link)
  const dispatchView = state(s)
  const trip = goldRoute(dispatchView, 0, dispatchView.choices)!
  expect(trip.path).toEqual([4, 3, 7])
  const old = s.data.companies[0].cash
  const wait = view(s, 1).world.rail!.choices.findIndex((m) => m.kind === 'wait')
  expect(choose(s, 1, s.step, wait, 1)).toBe(true)
  take(s, trip)
  expect(s.data.companies[0].cash - old).toBe(16)
})
it('includes a guaranteed license in a build quote and never treats an owned station as a prize destination', () => {
  const s = sailLink(),
    d = s.data
  d.concession = { good: 2, owner: 0 }
  const a = state(s)
  const m = goldRoute(a, 0, a.choices)!
  expect(project(a, 0, m)).toMatchObject({ royalty: 2, payout: 10 })
  d.concession.owner = 1
  expect(project(state(s), 0, m)).toMatchObject({ royalty: 0, payout: 8 })
  d.today.city = 4
  const b = state(s)
  expect(goldRoute(b, 0, b.choices)).toBeUndefined()
  expect(project(b, 0, m).trip?.key).toBe(3)
})

it('preserves both freight options after every first route, then opens the full normal game, including bidding', () => {
  let leaves = 0
  const walk = (s: Table<Rail>) => {
    const d = state(s)
    expect(coach(s).every(Boolean)).toBe(true)
    if (s.round === 3 && d.stage === 2) {
      leaves++
      expect(d.receipts![0].balance + balance(d, 0).flow!.arrivals).toBe(d.companies[0].cash)
      return
    }
    const moves = guidedMoves(d, s.round)
    if (s.round === 2 && d.stage === 1) expect(compareTrips(d, 0, s.round, moves)).toHaveLength(2)
    if (s.round === 3) expect(moves).toEqual(d.choices)
    const paths = s.recap ? [undefined] : s.round === 3 && d.stage === 1 ? moves.slice(0, 1) : moves
    expect(paths.length).toBeGreaterThan(0)
    for (const m of paths) {
      const t = structuredClone(s)
      take(t, m)
      if (d.stage === 0 && m && !t.data.outbid?.[0]) {
        const q = project(d, 0, m)
        expect(t.scores[0] - s.scores[0]).toBe(q.worth)
        expect(t.data.companies[0].cash - d.companies[0].cash).toBe(q.cash)
      }
      walk(t)
    }
  }
  walk(lesson())
  expect(leaves).toBeGreaterThan(100)
})

it('shows the same toll in the optional explanation and in the posted fare in both languages', () => {
  const s = lesson()
  take(s, options(s)[0])
  take(s, options(s)[0])
  take(s)
  take(s, options(s)[0])
  const pair = compareTrips(state(s), 0, 2, options(s))[1]
  expect(pair.net).toBe(5)
  const steel = compareTrips(state(s), 0, 2, options(s))[0]
  expect(steel.detail[0]).toContain('с учётом +4')
  expect(steel.detail[1]).toContain('includes +4')
  const vi = view(s, 0)
  expect(advice(vi, 0, pair, false, false, false)).toMatch(/Рейс 7 − сбор 2 \(.+\) = 5 · завтра заказ \+11/)
  expect(advice(vi, 1, pair, false, false, false)).toMatch(/Fare 7 − toll 2 \(.+\) = 5 · order tomorrow \+11/)
  expect(advice(vi, 0, pair, true, false, false)).toContain('−2 сбор = 5')
  expect(advice(vi, 1, pair, true, false, false)).toContain('−2 toll = 5')
})

it('accounts for exactly one visit bonus, rush, repeat and express toll in a train fare', () => {
  const s = lesson(),
    d = s.data
  const key = 7,
    path = [5, 6, key]
  const c = d.companies[0]
  c.charter = 2
  d.today.event = 7
  expect(fare(d, 0, path, 4)).toMatchObject({ base: 3, distance: 1, visit: 7, perk: 3, toll: 4, net: 10 })
  c.visited.push(key)
  c.last = key
  d.today.event = d.product[key] + 2
  expect(fare(d, 0, path, 4)).toMatchObject({ visit: -3, rush: 4, perk: 3, toll: 4, net: 4 })
  c.last = -1
  expect(fare(d, 0, path, 0)).toMatchObject({ visit: 0, rush: 4, perk: 0, toll: 0, net: 8 })
})

it('names the Conductor payment exactly once on a tolled trip and keeps it separate from the license', () => {
  const s = lesson(),
    d = s.data,
    c = d.companies[0]
  s.round = 21
  s.phase = 2
  d.stations.fill(-1)
  d.stations[5] = 0
  d.owner.fill(-1)
  d.owner[edges.findIndex((e) => e.a === 5 && e.b === 6)] = 0
  const approach = edges.findIndex((e) => e.a === 6 && e.b === 11)
  d.owner[approach] = 3
  c.range = 3
  c.charter = 2
  c.cash = 326
  c.visited = [5]
  d.today = { event: 7, city: 6, order: 1 }
  d.product[11] = 2
  d.concession = { good: 2, owner: 0, price: 9, earned: 0 }
  const quote = (lang: 0 | 1) => {
    const v = view(s, 0)
    const m = v.world.rail!.choices.find((m) => m.kind === 'travel' && m.key === 11)!
    return advice(v, lang, m, true, false, false)
  }
  expect(quote(0)).toContain('+7 впервые +3 Проводник −2 сбор +2 лицензия = 14')
  expect(quote(1)).toContain('+7 new +3 Conductor −2 toll +2 license = 14')
  d.owner[approach] = 0
  expect(quote(0)).not.toContain('Проводник')
  expect(quote(1)).toContain('+2 license = 13')
  d.owner[approach] = 3
  c.charter = 1
  expect(quote(0)).not.toContain('Проводник')
  expect(quote(1)).toContain('−2 toll +2 license = 11')
})

it('explains the selected recipe in both languages, including one crate of every kind', () => {
  const s = lesson()
  s.data.companies[0].stock = [3, 3, 3]
  s.round = 13
  const v = view(s, 0)
  const order = v.world.rail!.choices.filter((m) => m.kind === 'order')
  expect(order).toHaveLength(7)
  for (const m of order) {
    const ru = advice(v, 0, m, true, false, false)
    const en = advice(v, 1, m, true, false, false)
    const diff = project(state(s), 0, m).worth
    expect(ru).toContain('+' + diff + ' к капиталу')
    expect(en).toContain('+' + diff + ' worth')
    if (m.key === 3) {
      expect(ru).toContain('Все три вида')
      expect(en).toContain('All three kinds')
    }
  }
})

it('shows a lower fare before buying a station that will shorten the automatic route', () => {
  const s = create('nightline', [{ name: 'Ada' }, { name: 'Bo' }], 33, 0) as Table<Rail>
  s.round = 8
  const d = s.data
  d.stations.fill(-1)
  d.stations[0] = 0
  d.stations[18] = 1
  Object.assign(d.companies[0], { cash: 30, range: 3, visited: [4, 9, 14] })
  for (const [a, b] of [
    [0, 4],
    [4, 9],
    [9, 14],
  ]) {
    d.owner[edges.findIndex((e) => e.a === a && e.b === b)] = 0
  }
  const v = view(s, 0)
  const rail = v.world.rail!
  const m = rail.choices.find((t) => t.kind === 'station' && t.key === 9)!
  expect(dispatch(s, 0).find((t) => t.key === 14)).toMatchObject({ path: [0, 4, 9, 14], net: 5 })
  const snapshot = structuredClone(s)
  expect(advice(v, 0, m, false, false, false)).toContain('Мираж +5 → +3')
  expect(advice(v, 1, m, true, false, false)).toContain('Mirage +5 → +3')
  expect(advice(v, 0, m, true, false, false)).toContain('+17')
  expect(s).toEqual(snapshot)
  take(s, m)
  const bank = view(s, 1).world.rail!.choices.findIndex((t) => t.kind === 'bank')
  expect(choose(s, 1, s.step, bank, 1)).toBe(true)
  expect(dispatch(s, 0).find((t) => t.key === 14)).toMatchObject({ path: [9, 14], net: 3 })
  expect(dispatch(s, 0).some((t) => t.key === 9)).toBe(false)
})

it('uses dispatchable stops for engine and station advice and explains an uncontested priority payment', () => {
  const s = lesson()
  const snapshot = structuredClone(s)
  const v = view(s, 0)
  const d = v.world.rail!
  for (const k of ['train', 'station']) {
    const m = d.choices.find((m) => m.kind === k)!
    expect(advice(v, 0, m, true, false, false)).toContain('Доступно городов 0 → 0')
    expect(advice(v, 1, m, true, false, false)).toContain('Reachable stops 0 → 0')
  }
  expect(s).toEqual(snapshot)
  const r = create('nightline', [{ name: 'Ada' }, { name: 'Bo' }], 33, 0) as Table<Rail>
  const a = view(r, 0)
  const bid = a.world.rail!.choices.find((m) => m.premium)!
  expect(bid).toBeDefined()
  const original = r.data.companies[0].cash
  expect(advice(a, 0, bid, false, false, true)).toContain('даже без спора')
  expect(advice(a, 1, bid, true, false, true)).toContain('even if uncontested')
  take(r, bid)
  const bank = view(r, 1).world.rail!.choices.findIndex((m) => m.kind === 'bank')
  expect(choose(r, 1, r.step, bank, 1)).toBe(true)
  expect(r.data.owner[bid.key]).toBe(0)
  expect(r.data.companies[0].cash).toBe(original + bid.net)
})

it('settles every ledger from actual transactions, including market, rent, fees, license and cups', () => {
  for (const seed of [1, 13, 215, 1831]) {
    const s = create('nightline', lesson().seats, seed, 0) as Table<Rail>
    while (!s.end) {
      expect(choose(s, 0, s.step, s.recap ? 0 : planBot(s, 0, 'hard'), 1)).toBe(true)
      if (!s.recap) continue
      const { data: d } = s
      d.companies.forEach((c, i) => {
        const { flow } = balance(d, i)
        expect(flow!.opening + flow!.market + flow!.investment + flow!.arrivals).toBe(c.cash)
        const a = assets(d, i)
        expect(c.cash + a.tracks + a.fleet + a.crates).toBe(value(d, i))
        expect(value(d, i)).toBe(s.scores[i])
      })
      const old = structuredClone(d)
      delete old.receipts
      delete old.openingCash
      expect(balance(old, 0).flow).toBeUndefined()
      expect(balance(old, 0).totals).toEqual(assets(d, 0))
    }
  }
})
