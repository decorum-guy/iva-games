import { expect, it } from 'vitest'
import { create, view, choose, planBot } from '../engine'
import type { Table } from '../table'
import { investments, type Rail } from './rules'
import { rates } from './rates'

it.each([0, 1, 2])('matches tonight and tomorrow against all real order actions with perk %i', (perk) => {
  const s = create(
    'nightline',
    [{ name: 'Ada' }, { name: 'Bo', bot: 'hard' }, { name: 'Cam', bot: 'hard' }],
    3701,
    0,
  ) as Table<Rail>
  const checks: number[] = []
  let last: (number | undefined)[] | undefined
  let fair = false
  while (!s.end) {
    const v = view(s, 0),
      d = v.world.rail!
    let choice = s.recap ? 0 : planBot(s, 0, 'hard')
    if (d.stage === 0) {
      const snapshot = structuredClone(s)
      const quotes = rates(d, 0, v.round, v.total, perk)
      expect(s).toEqual(snapshot)
      checks.push(v.round)
      if (last) expect(quotes.map((o) => o.tonight)).toEqual(last)
      last = quotes.map((o) => o.next)
      if (v.round === 24) expect(last.every((x) => x === undefined)).toBe(true)
      if (v.round === 7) {
        expect(quotes.every((o) => o.tonight === undefined)).toBe(true)
        choice = d.choices.findIndex((m) => m.kind === 'charter' && m.key === perk)
        expect(choice).toBeGreaterThanOrEqual(0)
      } else {
        const sellable = investments(s, 0).filter((m) => m.kind === 'order')
        expect(quotes.flatMap((o, key) => (o.ready ? [key] : []))).toEqual(sellable.map((m) => m.key))
        const full = structuredClone(s)
        full.data.companies[0].stock = [3, 3, 3]
        expect(
          investments(full, 0)
            .filter((m) => m.kind === 'order')
            .map((m) => m.net),
        ).toEqual(quotes.map((o) => o.tonight))
        if (d.today.event === 6) fair = true
      }
    }
    expect(choose(s, 0, s.step, choice, 1)).toBe(true)
  }
  expect(checks).toEqual(Array.from({ length: 24 }, (_, j) => j + 1))
  expect(fair).toBe(true)
})
