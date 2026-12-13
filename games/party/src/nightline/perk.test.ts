import { expect, it } from 'vitest'
import { create, view, choose, planBot } from '../engine'
import type { Table } from '../table'
import { nightEvent, amount } from './Desk'
import { advice } from './advice'
import { events } from './data'
import { dispatch, tradeEstimate, value, type Rail } from './rules'

it('forecasts the perk night without advertising a discount or sale players cannot use', () => {
  for (const l of [0, 1] as const) {
    for (const [event, title] of events.entries()) {
      expect(nightEvent(6, event, l)).toBe(title[l])
      expect(nightEvent(8, event, l)).toBe(title[l])
      if (event === 1 || event === 6)
        expect(nightEvent(7, event, l)).toBe(l ? 'Perk and trip only' : 'Только льгота и рейс')
      else expect(nightEvent(7, event, l)).toBe(title[l])
    }
  }
})

it.each([5704, 5705, 5726])('checks the three estimates against a live perk reveal, seed %i', (seed) => {
  const s = create(
    'nightline',
    [
      { name: 'Ada' },
      { name: 'Bo', bot: 'hard' },
      { name: 'Cam', bot: 'hard' },
      { name: 'Dax', bot: 'hard' },
    ],
    seed,
    0,
  ) as Table<Rail>
  while (s.round < 7) expect(choose(s, 0, s.step, s.recap ? 0 : planBot(s, 0, 'hard'), 1)).toBe(true)
  const v = view(s, 0)
  const snapshot = structuredClone(s)
  const d = v.world.rail!
  expect(d.choices.length).toBe(3)
  for (const [j, m] of d.choices.entries()) {
    expect(m.kind).toBe('charter')
    const t = structuredClone(s)
    expect(choose(t, 0, t.step, j, 1)).toBe(true)
    for (const l of [0, 1] as const) {
      const label = advice(v, l, m, true, false, false)
      if (!m.key) expect(label).toContain(amount(value(t.data, 0) - value(s.data, 0)))
      if (m.key === 1) expect(label).toContain(amount(tradeEstimate(t.data, 0, -1, t.data.next).before))
      if (m.key === 2) {
        const [paid] = dispatch(t, 0)
          .filter((x) => x.fees?.some(Boolean))
          .sort((a, b) => b.net - a.net)
        expect(label).toContain(paid.title[l])
        expect(label).toContain(amount(paid.net))
      }
    }
  }
  expect(s).toEqual(snapshot)
})
