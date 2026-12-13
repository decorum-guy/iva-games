import { expect, it } from 'vitest'
import { choose, create, planBot, view } from '../engine'
import type { Table } from '../table'
import { market, stage, value, type Rail } from './rules'

const fresh = () => create('nightline', [{ name: 'Ada' }, { name: 'Bo' }], 29, 0) as Table<Rail>
const restore = (s: Table<Rail>): Table<Rail> => JSON.parse(JSON.stringify(s))
const send = (s: Table<Rail>, i: number, n: number) => expect(choose(s, i, s.step, n, 1)).toBe(true)

// A controlled inventory, then a real dispatch and recap. Both companies have
// at least two ways to answer, so a lock alone does not identify their vote.
function fourthNight() {
  const s = fresh()
  s.round = 4
  s.data.companies[0].stock = [1, 0, 1]
  s.data.companies[1].stock = [0, 2, 0]
  for (const i of [0, 1]) {
    const choices = view(s, i).world.rail!.choices
    send(
      s,
      i,
      choices.findIndex((m) => m.kind === 'bank'),
    )
  }
  send(s, 0, 0)
  send(s, 1, 0)
  expect(stage(s)).toBe(2)
  return s
}

function sealed(s: Table<Rail>, n: number) {
  const before = view(s, 1)
  send(s, 0, n)
  const copy = restore(s)
  expect(view(copy, 0).selected).toBe(n)
  expect(view(copy, 1)).toEqual({ ...before, locked: [true, false], revision: before.revision + 1 })
  expect(choose(copy, 0, copy.step, 0, 2)).toBe(false)
  return copy
}

function exchange() {
  const s = fourthNight()
  const offer = view(s, 0).options.findIndex((o) => o.title[1] === 'Tea → Mail')
  const restored = sealed(s, offer)
  const reply = view(restored, 1).options.findIndex((o) => o.title[1] === 'Mail → Tea')
  send(restored, 1, reply)
  expect(restored.round).toBe(5)
  expect(stage(restored)).toBe(4)
  for (const i of [0, 1]) expect(view(restored, i).world.rail?.telegrams).toEqual([1, 3])
  return restored
}

const swap = (s: Table<Rail>, i: number, safe: boolean) =>
  market(s, i).findIndex((m) => m.key === (i ? 3 : 1) && !!m.safe === safe)

it('reveals only the public offers, then seals real trades independently through a reload', () => {
  const s = exchange()
  const snapshot = restore(s)
  const ready = sealed(s, swap(s, 0, true))
  expect(ready.data.companies).toEqual(snapshot.data.companies)
  send(ready, 1, swap(ready, 1, false))
  expect(stage(ready)).toBe(0)
  expect(ready.data.companies.map((c) => c.stock)).toEqual([
    [0, 1, 1],
    [1, 1, 0],
  ])
  expect(ready.scores).toEqual(snapshot.scores.map((n) => n + 2))
  expect(choose(ready, 1, snapshot.step, 0, 2)).toBe(false)
})

it.each([true, false])('allows a public offer to be withdrawn, bank disabled = %s', (safe) => {
  const s = exchange()
  const ready = sealed(s, swap(s, 0, safe))
  send(ready, 1, 0)
  const [a, b] = ready.data.companies
  expect(b).toEqual(s.data.companies[1])
  expect(a.stock).toEqual(safe ? [1, 0, 1] : [0, 1, 1])
  expect(a.cash).toBe(s.data.companies[0].cash - (safe ? 0 : 3))
  expect(ready.scores).toEqual([value(ready.data, 0), value(ready.data, 1)])
})

it('offers a cashless player only a safe swap and never charges a bank fee on a miss', () => {
  const s = exchange()
  s.data.companies[0].cash = 0
  expect(swap(s, 0, false)).toBe(-1)
  send(s, 0, swap(s, 0, true))
  send(s, 1, 0)
  expect(s.data.companies[0]).toMatchObject({ cash: 0, stock: [1, 0, 1] })
})

it('plans bids and swaps without inspecting sealed choices', () => {
  const auction = fresh()
  auction.round = 3
  for (const s of [auction, exchange()]) {
    const expected = planBot(s, 1, 'hard')
    send(s, 0, 1)
    Object.defineProperty(s.votes, '0', {
      get() {
        throw Error('Read another seat’s sealed ballot')
      },
    })
    expect(planBot(s, 1, 'hard')).toBe(expected)
  }
})

it('keeps all 24 forecasts and license lots identical across opposing bot strategies', () => {
  function calendar(bot: 'easy' | 'hard') {
    const s = create('nightline', [{ name: 'Ada' }, { name: 'Bo', bot }], 42, 0) as Table<Rail>
    const days = []
    while (!s.end && s.step <= 80) {
      send(s, 0, 0)
      if (s.recap) days.push([s.data.today, s.data.next, s.data.concession.good])
    }
    expect(days).toHaveLength(24)
    return days
  }
  expect(calendar('easy')).toEqual(calendar('hard'))
})

it('preserves the PR 180 command indices and resolves an already sealed legacy bank trade', () => {
  const s = fourthNight()
  delete s.data.telegrams
  expect(view(s, 0).options).toHaveLength(1)
  expect(choose(s, 0, s.step, 1, 1)).toBe(false)
  send(s, 0, 0)
  send(s, 1, 0)
  expect(market(s, 0).map((m) => m.key)).toEqual([-1, 1, 2, 6, 7])
  const restored = sealed(s, 4) // PR 180 index 4 means steel for mail, with mandatory bank fallback
  send(restored, 1, 0)
  expect(restored.data.companies[0]).toMatchObject({
    stock: [1, 1, 0],
    cash: s.data.companies[0].cash - 3,
  })
  expect(restored.data.telegrams).toBeUndefined()
  const auction = fresh()
  delete auction.data.telegrams
  auction.round = 3
  auction.data.companies[0].cash = 24
  expect(market(auction, 0).map((m) => m.key)).toEqual([0, 3, 6, 9, 12, 16, 20, 24])
})
