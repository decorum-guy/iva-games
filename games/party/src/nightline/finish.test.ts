import { it, expect } from 'vitest'
import { create, choose, planBot } from '../engine'
import type { Table } from '../table'
import { edges } from './data'
import { dispatch, investments, market, measure, stage, type Rail } from './rules'

function play(s: Table<Rail>, recorded?: number[]) {
  const step = s.step
  const moves = recorded ?? s.seats.map((_, j) => (s.recap ? 0 : planBot(s, j, 'hard')))
  for (const [j, k] of moves.entries()) if (!choose(s, j, step, k, 0)) throw Error('Rejected step ' + step)
}
// The first 23 nights of the original duel on 1d515adc, one row per night.
// Each pair is the two players' command indices. Exclude recap acknowledgments.
// Improvements to early bids and routes must leave this endgame reproducible.
const duel38298 = [
  [5, 6, 0, 0],
  [6, 5, 2, 0],
  [3, 2, 0, 7, 0, 2],
  [45, 44, 3, 0],
  [0, 0, 26, 31, 1, 2],
  [0, 0, 0, 0],
  [1, 0, 3, 4],
  [1, 44, 4, 1],
  [2, 2, 46, 11, 2, 6],
  [12, 45, 1, 7],
  [5, 0, 49, 11, 3, 7],
  [15, 11, 5, 3],
  [50, 54, 3, 4],
  [0, 22, 1, 10],
  [2, 2, 24, 19, 7, 10],
  [46, 19, 6, 10],
  [0, 0, 8, 57, 10, 11],
  [45, 54, 2, 12],
  [21, 33, 9, 6],
  [26, 27, 4, 7],
  [1, 0, 46, 57, 13, 12],
  [25, 4, 11, 11],
  [0, 0, 40, 53, 4, 12],
]
function winter(n: number, seed: number, recording?: number[][]) {
  const s = create(
    'nightline',
    Array.from({ length: n }, (_, i) => ({ name: 'P' + i })),
    seed,
    0,
  ) as Table<Rail>
  // These two endgames were recorded with the original nightly auction order.
  delete s.data.auctionFirst
  delete s.data.exchangeFirst
  const tape = recording?.flat()
  let at = 0
  while (s.round < 24) {
    if (!tape || s.recap) play(s)
    else {
      const pair = tape.slice(at, at + 2)
      if (pair.length !== 2) throw Error('Incomplete winter replay')
      play(s, pair)
      at += 2
    }
  }
  if (tape) expect(at).toBe(tape.length)
  expect(stage(s)).toBe(0)
  return s
}

it('does not buy an unused express for a winter cup already secured', () => {
  const s = winter(2, 38298, duel38298)
  expect(s.scores).toEqual([383, 401])
  expect(s.seats.map((_, j) => measure(s.data, j, 3))).toEqual([5, 3])
  const m = investments(s, 0)[planBot(s, 0, 'hard')]
  expect(m.kind).toBe('bank')
  // Freeze the opponent's original express to compare the same decision.
  const control = structuredClone(s)
  const rival = investments(control, 1).findIndex((m) => m.kind === 'fast' && m.key === 13)
  const step = control.step
  expect(choose(control, 0, step, planBot(control, 0, 'hard'), 0)).toBe(true)
  expect(choose(control, 1, step, rival, 0)).toBe(true)
  play(control)
  expect(control.scores).toEqual([411, 410])
  play(s)
  play(s)
  expect(s.scores).toEqual([411, 413])
})

it('takes the better final tea delivery when both cities have the same toll and licensing effects', () => {
  const s = winter(3, 21757)
  play(s)
  const trips = dispatch(s, 1)
  const m = trips[planBot(s, 1, 'hard')]
  expect(m).toMatchObject({ key: 9, net: 8 })
  expect(trips.find((x) => x.key === 4)).toMatchObject({ tab: m.tab, fees: m.fees, net: 7 })
  play(s)
  expect(s.scores[1]).toBe(412)
})

function crossroads() {
  const s = create('nightline', [{ name: 'You' }, { name: 'Max' }], 100, 0) as Table<Rail>
  const d = s.data
  d.stations.fill(-1)
  d.stations[0] = 0
  d.stations[2] = 1
  d.owner.fill(-1)
  for (const [a, b] of [
    [0, 1],
    [0, 3],
  ])
    d.owner[edges.findIndex((e) => e.a === a && e.b === b)] = 0
  d.today = { event: 4, city: 1, order: 1 }
  d.next = { event: 0, city: 3, order: 1 }
  d.product[1] = 0
  d.product[3] = 2
  d.companies[0].visited = [1]
  d.companies[0].last = -1
  d.concession = { good: 1, owner: -1 }
  return s
}
it('values the whole eight-point change in a duel and still avoids a repeated stop', () => {
  const s = crossroads()
  s.round = 24
  s.phase = 1
  s.step = 79
  const destination = () => dispatch(s, 0)[planBot(s, 0, 'hard')].key
  expect(dispatch(s, 0).map((m) => [m.key, m.net])).toEqual([
    [1, 3],
    [3, 10],
    [-1, 2],
  ])
  expect(destination()).toBe(1)
  s.data.companies[0].last = 1
  expect(destination()).toBe(3)
})
it('limits hard duel bids using reachable goods and ignores the sealed rival bid', () => {
  const s = crossroads()
  s.round = 3
  s.phase = 0
  s.step = 7
  s.seed = 2
  const bid = () => market(s, 0)[planBot(s, 0, 'hard')].key
  expect(bid()).toBe(3)
  s.data.concession.good = 2
  expect(bid()).toBe(6)
  for (const price of [0, 9]) {
    const t = structuredClone(s)
    const k = market(t, 1).findIndex((m) => m.key === price)
    expect(choose(t, 1, t.step, k, 1)).toBe(true)
    expect(market(t, 0)[planBot(t, 0, 'hard')].key).toBe(6)
    expect(t.seed).toBe(2)
  }
  expect(s.seed).toBe(2)
})
