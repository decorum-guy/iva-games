import { it, expect } from 'vitest'
import { create, choose, view } from '../engine'
import type { Table } from '../table'
import { edges } from './data'
import { type Rail, dispatch, stage } from './rules'
import { starFare } from './outlook'
import { tripAmount } from './Desk'
import { advice } from './advice'

function table(connected: number) {
  const s = create(
    'nightline',
    ['A', 'B', 'C', 'D'].map((name) => ({ name })),
    2801,
    0,
  ) as Table<Rail>
  const d = s.data
  d.today = { city: 9, event: 7, order: 1 }
  d.stations.fill(-1)
  for (const [j, [home, via]] of [
    [0, 4],
    [2, 5],
    [16, 13],
    [18, 14],
  ].entries()) {
    d.stations[home] = j
    if (j >= connected) continue
    for (const [a, b] of [
      [home, via],
      [via, 9],
    ]) {
      const k = edges.findIndex((t) => t.a === Math.min(a, b) && t.b === Math.max(a, b))
      expect(k).toBeGreaterThan(-1)
      d.owner[k] = j
    }
  }
  for (const j of [0, 1, 2, 3]) {
    const bank = view(s, j).world.rail!.choices.findIndex((m) => m.kind === 'bank')
    expect(choose(s, j, s.step, bank, 1)).toBe(true)
  }
  expect(stage(s)).toBe(1)
  return s
}

function quote(s: Table<Rail>) {
  const d = view(s, 0).world.rail!
  const m = d.choices.find((m) => m.key === 9)!
  expect(m.net).toBe(11)
  return { range: starFare(d, m), text: tripAmount(d, m, 0) }
}

it('adds an uncontested star to the hint total and leaves a contested reward out until reveal', () => {
  const hint = (connected: number, l: 0 | 1) => {
    const v = view(table(connected), 0)
    const m = v.world.rail!.choices.find((m) => m.key === 9)!
    return advice(v, l, m, true, false, false)
  }
  expect(hint(1, 0)).toContain('+8 премия = 19')
  expect(hint(1, 1)).toContain('+8 prize = 19')
  for (const n of [2, 3, 4]) {
    expect(hint(n, 0)).toContain('= 11 · ★ ещё 8 поровну')
    expect(hint(n, 1)).toContain('= 11 · ★ split 8 extra')
  }
})

it.each([
  [1, 8, '+19'],
  [2, 4, '+15…+19'],
  [3, 2, '+13…+19'],
  [4, 2, '+13…+19'],
] as const)(
  'quotes only public reachability when %i companies can collect the prize',
  (connected, share, text) => {
    const s = table(connected)
    const expected = { range: { possible: connected, share, low: 11 + share, high: 19 }, text }
    expect(quote(s)).toEqual(expected)
    const d = view(s, 0).world.rail!
    const other = d.choices.find((m) => m.key !== 9)!
    expect(tripAmount(d, other, 0, 22)).toBe(String(22 + other.net + 1))
    expect(
      tripAmount(
        d,
        d.choices.find((m) => m.key === 9)!,
        0,
        22,
      ),
    ).toBe(connected === 1 ? '42' : 34 + share + '…42')
    expect(starFare(d, other)).toBeUndefined()
    for (let n = 1; n <= connected; n++) {
      const t = structuredClone(s)
      const start = t.data.companies[0].cash
      for (const j of [3, 2, 1, 0]) {
        const target = j < n ? 9 : -1
        const index = dispatch(t, j).findIndex((m) => m.key === target)
        expect(choose(t, j, t.step, index, 2)).toBe(true)
        if (j !== 0) expect(quote(t)).toEqual(expected)
      }
      const gain = t.data.companies[0].cash - start
      expect(gain).toBe(11 + Math.floor(8 / n))
      if (n === 3) {
        const receipt = view(t, 0).review!
        expect(receipt[0].replaceAll('\u00a0', ' ')).toContain('премия +2 (8 на троих)')
        expect(receipt[1]).toContain('prize +2 (8 split 3 ways)')
      }
      if (n === connected) expect(gain).toBe(expected.range.low)
      if (n === 1) expect(gain).toBe(expected.range.high)
    }
  },
)

it.each([0, 1, -1])('quotes the own delivery only while the license belongs to company %i', (owner) => {
  const s = table(2)
  s.data.concession = { good: s.data.product[9], owner, price: 6, earned: 0 }
  const start = s.data.companies[0].cash
  const expected = owner === 0 ? '+17…+21' : '+15…+19'
  expect(quote(s).text).toBe(expected)
  const idle = view(s, 0).world.rail!
  expect(
    tripAmount(
      idle,
      idle.choices.find((m) => m.kind === 'wait')!,
      0,
    ),
  ).toBe('+2')
  for (const j of [1, 2, 3, 0]) {
    const k = dispatch(s, j).findIndex((m) => m.key === (j <= 1 ? 9 : -1))
    expect(choose(s, j, s.step, k, 2)).toBe(true)
    if (j !== 0) expect(quote(s).text).toBe(expected)
  }
  // The second payment on the other arrival was intentionally unquoted.
  expect(s.data.companies[0].cash - start).toBe(15 + (owner === 0 ? 4 : 0))
})
