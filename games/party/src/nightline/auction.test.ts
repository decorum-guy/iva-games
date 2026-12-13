import { it, expect } from 'vitest'
import { create, choose, view } from '../engine'
import type { Table } from '../table'
import { stage, market, investments, dispatch, priority, type Rail } from './rules'
import { advice } from './advice'

function table(n: number) {
  return create(
    'nightline',
    Array.from({ length: n }, (_, k) => ({ name: 'P' + k })),
    7301 + n,
    0,
  ) as Table<Rail>
}
function run(s: Table<Rail>, bids: number[] = []) {
  const at = s.step
  const mode = stage(s)
  const picks = s.seats.map((_, i) => {
    if (mode === 2) return 0
    if (mode === 3 || mode === 4)
      return market(s, i).findIndex((m) => m.key === (mode === 3 ? (bids[i] ?? 0) : -1))
    if (mode === 1) return dispatch(s, i).findIndex((m) => m.kind === 'wait')
    if (s.round === 7) return 0
    return investments(s, i).findIndex((m) => m.kind === 'bank')
  })
  for (const [i, k] of picks.entries())
    if (k < 0 || !choose(s, i, at, k, 0)) throw new Error('Rejected step ' + at)
}
for (const n of [2, 3, 4]) {
  it(
    'rotates first place on tied bids between seasons at a ' +
      n +
      '-seat table while the normal crown keeps moving',
    () => {
      let s = table(n)
      const dayOne = s.data.priority
      const spring = (dayOne + 2) % n
      const winners: number[] = []
      while (!s.end) {
        const nightly = (dayOne + s.round - 1) % n
        expect(s.data.priority).toBe(nightly)
        if (stage(s) !== 3) {
          const exchange = stage(s) === 4 && n > 2
          const firstMarket = (dayOne + 4 + Math.floor(s.round / 6)) % n
          expect(view(s, 0).world.rail!.priority).toBe(exchange ? firstMarket : nightly)
          run(s)
          continue
        }
        const first = (spring + winners.length) % n
        const before = view(s, 1)
        const queue = priority(before.world.rail!)
        expect(queue[0]).toBe(first)
        expect(advice(before, 1, undefined, true, false, false)).toContain(
          queue.map((j) => s.seats[j].name).join(' → '),
        )
        const cash = s.data.companies.map((p) => p.cash)
        const at = s.step
        const move = market(s, 0).findIndex((m) => m.key === 3)
        expect(choose(s, 0, at, move, 0)).toBe(true)
        // Resume with a sealed bid. Neither the order nor a public quote
        // can depend on the first player's private amount.
        s = JSON.parse(JSON.stringify(s))
        expect(view(s, 1).world.rail).toEqual(before.world.rail)
        for (let j = 1; j < n; j++) expect(choose(s, j, at, move, 0)).toBe(true)
        expect(s.data.concession.owner).toBe(first)
        expect(s.data.companies.map((p) => p.cash)).toEqual(cash.map((v, j) => v - Number(j === first) * 3))
        expect(view(s, 0).world.rail!.priority).toBe(nightly)
        const other = (first + 1) % n
        expect(s.data.notice[other][0]).toContain('по очереди')
        expect(s.data.notice[other][1]).toContain('Tied')
        expect(s.data.notice[other][1]).toContain(s.seats[first].name)
        winners.push(first)
      }
      expect(winners).toHaveLength(4)
      expect(new Set(winners).size).toBe(n)
      expect(s.step).toBe(80)
    },
  )
}
it('still gives a larger bid the license and advances after everyone passes', () => {
  const s = table(2)
  while (stage(s) !== 3) run(s)
  const spring = s.data.priority
  run(s, [0, 0])
  expect(s.data.concession.owner).toBe(-1)
  while (stage(s) !== 3) run(s)
  expect(view(s, 0).world.rail!.priority).toBe(1 - spring)
  run(s, spring === 0 ? [6, 3] : [3, 6])
  expect(s.data.concession.owner).toBe(spring)
  expect(s.data.concession.price).toBe(6)
})
it('continues a pre-rotation save using its original nightly priority for every auction', () => {
  const s = table(2)
  delete s.data.auctionFirst
  const old = s.data.priority
  let auctions = 0
  while (!s.end) {
    if (stage(s) === 3) {
      auctions++
      expect(view(s, 0).world.rail!.priority).toBe(old)
      run(s, [3, 3])
      expect(s.data.concession.owner).toBe(old)
    } else run(s)
  }
  expect(s.data.auctionFirst).toBeUndefined()
  expect(auctions).toBe(4)
})

it.each([3, 4])(
  'rotates a contested exchange on %i seats, including empty seasons, without revealing votes',
  (n) => {
    let s = table(n)
    const dayOne = s.data.priority
    const first = (dayOne + 4) % n
    const seen: number[] = []
    while (!s.end) {
      if (stage(s) !== 4) {
        run(s)
        continue
      }
      const index = (first + seen.length) % n
      const queue = priority(s.data, index)
      const nightly = s.data.priority
      const otherQueue = s.data.auctionFirst
      seen.push(index)
      expect(view(s, 0).world.rail!.priority).toBe(index)
      if (s.round === 5) {
        run(s)
      } else {
        const [lead, late, donor] = queue
        const keys = s.seats.map((_, j) => (j === lead || j === late ? 7 : j === donor ? 5 : -1))
        s.data.telegrams = keys.slice()
        for (const c of s.data.companies) c.stock = [0, 1, 3]
        const cash = s.data.companies.map((p) => p.cash)
        const picks = keys.map((key, i) =>
          market(s, i).findIndex((m) => m.key === key && (key < 0 || m.safe)),
        )
        const before = view(s, late)
        expect(advice(before, 1, undefined, true, false, false)).toContain(
          queue.map((j) => s.seats[j].name).join(' → '),
        )
        const at = s.step
        // First on the wire is last among two requests for the same crate.
        expect(choose(s, late, at, picks[late], 0)).toBe(true)
        s = JSON.parse(JSON.stringify(s))
        const publicState = view(s, lead).world.rail!
        const alt = structuredClone(s)
        alt.votes[late] = 0
        expect(view(alt, lead).world.rail).toEqual(publicState)
        expect(choose(s, late, at, picks[late], 0)).toBe(false)
        for (const j of queue) if (j !== late) expect(choose(s, j, at, picks[j], 0)).toBe(true)
        expect(s.data.companies[late].stock).toEqual([0, 1, 3])
        expect(s.data.companies[lead].stock).toEqual([0, 2, 2])
        expect(s.data.companies[donor].stock).toEqual([0, 0, 4])
        expect(s.data.companies.map((c) => c.cash)).toEqual(
          cash.map((v, j) => v + Number(j === lead || j === donor) * 2),
        )
        expect(s.data.notice[late][1]).toContain('earlier pair')
      }
      expect(view(s, 0).world.rail!.priority).toBe(nightly)
      expect(s.data.auctionFirst).toBe(otherQueue)
    }
    expect(new Set(seen).size).toBe(n)
    expect(seen).toHaveLength(4)
  },
)

it('preserves the nightly exchange order in games created before market rotation', () => {
  const s = table(3)
  delete s.data.exchangeFirst
  const positions: number[] = []
  while (!s.end) {
    if (stage(s) === 4) positions.push(view(s, 0).world.rail!.priority)
    run(s)
  }
  expect(positions).toHaveLength(4)
  expect(new Set(positions).size).toBe(1)
  expect(s.data.exchangeFirst).toBeUndefined()
})
