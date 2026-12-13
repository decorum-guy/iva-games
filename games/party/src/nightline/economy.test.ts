import { it, expect } from 'vitest'
import { practice, guidedMoves, coach } from '../practice'
import { create, choose, view, planBot } from '../engine'
import { type Table, sum } from '../table'
import { cities, edges, orders } from './data'
import { investments, dispatch, market, routes, stage, value, type Rail, type Move } from './rules'
const fresh = (count = 2, seed = 17) =>
  create(
    'nightline',
    Array.from({ length: count }, (_, i) => ({ name: 'P' + i })),
    seed,
    0,
  ) as Table<Rail>
const edge = (a: number, b: number) => edges.findIndex((e) => e.a === a && e.b === b)
const play = (s: Table<Rail>, moves: number[]) => {
  const step = s.step
  moves.forEach((v, i) => {
    if (!choose(s, i, step, v, 1)) throw Error('Rejected ' + [step, i, v])
  })
}
const bid = (p: Move[], key: number) => p.findIndex((m) => m.key === key)
it('lays the contested bridge for the higher sealed bid, refunds the other side, then transfers a real toll', () => {
  const s = fresh(),
    d = s.data
  expect(cities).toHaveLength(19)
  expect(edges).toHaveLength(42)
  d.stations.fill(-1)
  d.stations[0] = 0
  d.stations[1] = 1
  d.priority = 0
  const k = edge(0, 1)
  const plans = s.seats.map((_, i) =>
    investments(s, i).findIndex((m) => m.kind === 'lay' && m.key === k && m.premium === !!i),
  )
  const cost = investments(s, 1)[plans[1]].net
  const snap = view(s, 1)
  expect(choose(s, 0, s.step, plans[0], 0)).toBe(true)
  expect(view(s, 1)).toEqual({ ...snap, locked: [true, false], revision: snap.revision + 1 })
  expect(choose(s, 1, s.step, plans[1], 0)).toBe(true)
  expect(d.owner[k]).toBe(1)
  expect(d.outbid).toEqual([true, false])
  expect(d.companies.map((p) => p.cash)).toEqual([18, 16 + cost])
  expect(dispatch(s, 0)[0]).toMatchObject({ fees: [0, 2], path: [0, 1], net: 4 })
  play(s, [0, 0])
  expect(d.companies.map((p) => p.cash)).toEqual([22, 24 + cost])
  expect(s.scores).toEqual([23, 27 + cost])
  expect(d.traffic?.[k]).toBe(1)
  expect(d.openingCash).toEqual([16, 16])
})
it('avoids costly express tracks, respects range and never grants cargo at the origin', () => {
  const s = fresh(),
    d = s.data
  d.stations.fill(-1)
  d.stations[0] = 0
  d.today.event = 5
  d.owner[edge(0, 1)] = 1
  d.fast[edge(0, 1)] = true
  d.owner[edge(0, 4)] = 0
  d.owner[edge(1, 4)] = 0
  expect(routes(d, 0).get(1)).toMatchObject({ path: [0, 4, 1], cost: 0 })
  d.owner[edge(1, 4)] = -1
  expect(routes(d, 0).get(1)?.cost).toBe(8)
  expect(dispatch(s, 0).some((m) => m.key === 0)).toBe(false)
})
it('pays only the highest sealed bid, then pays the license owner for a rival shipment', () => {
  const s = fresh(),
    d = s.data
  s.round = 3
  d.priority = 1
  d.stations.fill(-1)
  d.stations[0] = 0
  d.stations[2] = 1
  d.owner[edge(0, 1)] = 0
  d.concession.good = d.product[1]
  play(
    s,
    s.seats.map((_, i) => bid(market(s, i), 6)),
  )
  expect(d.concession.owner).toBe(1)
  expect(d.companies.map((p) => p.cash)).toEqual([16, 10])
  play(
    s,
    s.seats.map((_, i) => investments(s, i).findIndex((m) => m.kind === 'bank')),
  )
  play(s, [0, 0])
  expect(d.companies[1].cash).toBe(16)
  expect(d.runs).toEqual([[0, 1], []])
  expect(d.concession).toMatchObject({ price: 6, earned: 2, recent: 0 })
})
it.each([
  [2, 12],
  [3, 20],
  [4, 24],
])('excludes bids that cannot profit with %i companies', (count, cap) => {
  const s = fresh(count)
  s.round = 3
  s.data.companies[0].cash = 30
  expect(market(s, 0).at(-1)?.key).toBe(cap)
  s.data.companies[0].cash = 5
  expect(market(s, 0).map((m) => m.key)).toEqual([0, 3])
})
it('clears reciprocal exchange once in crown order and charges only unmatched clients', () => {
  const s = fresh(3),
    d = s.data
  s.round = 5
  d.priority = 1
  d.companies.forEach((c, j) => (c.stock = j === 2 ? [0, 1, 0] : [1, 0, 0]))
  play(
    s,
    [1, 1, 3].map((k, i) => bid(market(s, i), k)),
  )
  expect(d.companies.map((c) => c.cash)).toEqual([13, 18, 18])
  expect(d.companies.map((c) => c.stock)).toEqual([
    [0, 1, 0],
    [0, 1, 0],
    [1, 0, 0],
  ])
  expect(stage(s)).toBe(0)
})
it('spends each order exactly once and changes the liquidation value', () => {
  const s = fresh(),
    c = s.data.companies[0]
  c.stock = [1, 1, 1]
  const start = value(s.data, 0)
  play(s, [investments(s, 0).findIndex((m) => m.kind === 'order' && m.key === 3), 0])
  expect(c.stock).toEqual([0, 0, 0])
  expect(c.deals).toBe(1)
  expect(s.scores[0] - start).toBe(orders[3].value + 5 - 3)
})
it('benchmarks playable strategies over all seat counts without looking at sealed plans', () => {
  const n = Number(process.env.IVA_RAIL_TRIALS ?? 12)
  const totals = {
    trips: 0,
    tolls: 0,
    fresh: 0,
    cash: 0,
    net: 0,
    orders: 0,
    tracks: 0,
    stations: 0,
    paidBids: 0,
    clashes: 0,
    swaps: 0,
    license: 0,
    express: 0,
    wait: 0,
  }
  const policies = [0, 0, 0],
    cohorts = [0, 0, 0]
  for (let j = 0; j < n; j++) {
    const s = fresh(2 + (j % 3), 768 + 139 * j),
      d = s.data
    while (!s.end) {
      const phase = stage(s)
      const plans = s.seats.map((_, i) => {
        if (s.recap) return 0
        const pick = planBot(s, i, 'hard')
        const m = (phase === 0 ? investments(s, i) : phase === 1 ? dispatch(s, i) : market(s, i))[pick]
        if (m.kind === 'travel') {
          totals.trips++
          totals.tolls += sum(m.fees!)
        }
        if (m.kind === 'wait') totals.wait++
        if (m.premium) totals.paidBids++
        return pick
      })
      play(s, plans)
      if (phase === 0) totals.clashes += d.work.filter((a) => a[1].includes('lost bid')).length
      if (phase === 3) totals.license += Number(d.concession.owner >= 0)
      if (phase === 4) totals.swaps += d.notice.filter((a) => a[1].includes('+2')).length / 2
      if (
        s.step > 80 ||
        s.scores.some((v, i) => v !== value(d, i) || !Number.isFinite(v)) ||
        d.companies.some((c) => c.cash < 0 || c.stock.some((a) => a < 0))
      )
        throw Error('Broken economy')
    }
    expect(s.step).toBe(80)
    totals.tracks += d.owner.filter((k) => k >= 0).length
    totals.stations += d.stations.filter((k) => k >= 0).length
    totals.express += d.fast.filter(Boolean).length
    d.companies.forEach((c, i) => {
      totals.cash += c.cash
      totals.net += s.scores[i]
      totals.orders += c.deals
      totals.fresh += c.visited.length
      cohorts[c.charter]++
      policies[c.charter] += Number(s.end?.winners.includes(i))
    })
  }
  console.log('Railways', n, totals, 'charters', cohorts, policies)
  expect(totals.trips).toBeGreaterThan(totals.wait * 3)
  expect(totals.orders).toBeGreaterThan(n)
}, 120000)

it('every guided route reaches a real auction, fills an order and completes the third night', () => {
  const opening = practice('nightline', ['You', 'Anna', 'Leon', 'Max']) as Table<Rail>
  const pairs = new Set<number>()
  let routes = 0
  function walk(s: Table<Rail>) {
    const d = view(s, 0).world.rail!
    expect(coach(s).every(Boolean)).toBe(true)
    if (s.round === 3 && d.stage === 2) {
      expect(d.companies[0].deals).toBe(1)
      routes++
      return
    }
    const offered = guidedMoves(d, s.round)
    const choices = d.stage === 2 ? [0] : offered.map((m) => d.choices.indexOf(m))
    if (!choices.length)
      throw Error(
        JSON.stringify({ step: s.step, work: d.work[0], stock: d.companies[0].stock, runs: d.runs[0] }),
      )
    if (s.round === 3 && d.stage === 0) {
      expect(offered).toHaveLength(1)
      expect(offered[0].kind).toBe('order')
      pairs.add(offered[0].key)
    }
    // The last fare can't affect completion of the sale.
    for (const n of s.round === 3 && d.stage === 1 ? choices.slice(0, 1) : choices) {
      const next = structuredClone(s)
      expect(choose(next, 0, s.step, n, 1)).toBe(true)
      if (s.round === 3 && d.stage === 0) {
        expect(next.data.companies[0].stock).toEqual([0, 0, 0])
        expect(next.scores[0] - s.scores[0]).toBe(d.choices[n].net - 2)
      }
      walk(next)
    }
  }
  walk(opening)
  expect(routes).toBeGreaterThan(7)
  expect(pairs.size).toBeGreaterThan(1)
})
