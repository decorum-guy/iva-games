import { it, expect } from 'vitest'
import { choose, create, planBot, view } from '../engine'
import type { Table } from '../table'
import { contenders, cupForecast, seasonAlternative } from './outlook'
import { cupSplit, measure, market, priority, settle, stage, type Rail } from './rules'
import { project } from './projection'
import { cupRace } from './Desk'

it('quotes a split cup separately from worth and shows a winning alternative on the same last-night deal', () => {
  const s = create(
    'nightline',
    [
      { name: 'Ada' },
      { name: 'Bo', bot: 'normal' },
      { name: 'Cam', bot: 'normal' },
      { name: 'Dax', bot: 'normal' },
    ],
    1670912355,
    0,
  ) as Table<Rail>
  // Recreate the saved four-way tie under its original auction order.
  delete s.data.auctionFirst
  delete s.data.exchangeFirst
  while (s.round < 24) expect(choose(s, 0, s.step, s.recap ? 0 : planBot(s, 0, 'normal'), 1)).toBe(true)
  expect(s.scores).toEqual([395, 397, 400, 407])
  const d = view(s, 0).world.rail!
  expect(cupRace(d, 0, 0)).toBe('Вы 5 · ничья')
  expect(cupRace(d, 3, 1)).toBe('You 4 · best 5')
  const sale = d.choices.find((m) => m.kind === 'order')!
  const options = d.choices.slice().sort((a, b) => (d.traffic?.[b.key] ?? 0) - (d.traffic?.[a.key] ?? 0))
  const line = seasonAlternative(d, 0, options, sale)!
  expect(line).toMatchObject({ kind: 'fast', key: 0 })
  expect(seasonAlternative(d, 0, options, line)).toBe(sale)
  expect(cupForecast(d, 0, sale)).toMatchObject({ mine: 5, projected: 5, share: 5, next: 5, leaders: 3 })
  expect(cupForecast(d, 0, line)).toMatchObject({ mine: 5, projected: 6, share: 5, next: 16, leaders: 1 })
  expect(project(d, 0, sale).worth).toBe(11)
  expect(project(d, 0, line).worth).toBe(-1)
  for (const choice of [sale, line]) {
    const t = structuredClone(s)
    expect(choose(t, 0, t.step, d.choices.indexOf(choice), 1)).toBe(true)
    const r = view(t, 0).world.rail!
    // A rival grew after the simultaneous reveal. A conditional share is not a guarantee.
    const share = cupSplit(r.companies.map((_, j) => measure(r, j, 3)))
    expect(share.prize).toBe(choice === sale ? 4 : 16)
    expect(cupRace(r, 0, 1)).toBe(choice === sale ? 'You 5 · tied' : 'You 6 · lead 1')
    const canGo = contenders(r)
    expect(canGo).toContain(0)
    expect(canGo.length).toBeGreaterThanOrEqual(3)
    expect(
      choose(
        t,
        0,
        t.step,
        r.choices.findIndex((m) => m.key === r.today.city),
        2,
      ),
    ).toBe(true)
    expect(t.scores).toEqual(choice === sale ? [424, 422, 427, 426] : [424, 418, 423, 422])
    expect(view(t, 0).review![0].replaceAll('\u00a0', ' ')).toContain(
      choice === sale ? 'кубок +4 (16 на четверых)' : 'кубок +16',
    )
  }
  expect(view(s, 0).world.rail).toEqual(d)
})

it('matches in crown order and tells a player why a reciprocal offer went elsewhere', () => {
  const s = create('nightline', [{ name: 'A' }, { name: 'B' }, { name: 'C' }], 19336954, 0) as Table<Rail>
  s.round = 5
  s.phase = 0
  s.data.priority = 1
  s.data.telegrams = [2, 6, 2]
  s.data.companies.forEach((c, j) => (c.stock = j === 1 ? [0, 0, 1] : [1, 0, 0]))
  expect(stage(s)).toBe(4)
  expect(priority(s.data)).toEqual([1, 2, 0])
  s.votes = [2, 6, 2].map((k, i) => market(s, i).findIndex((m) => m.key === k && m.safe))
  expect(s.votes.every((n) => n >= 0)).toBe(true)
  settle(s)
  expect(s.data.notice[0]![0]).toContain('по очереди')
  expect(s.data.notice[0]![1]).toContain('earlier pair')
  expect(s.data.companies.map((c) => c.cash)).toEqual([16, 18, 18])
  expect(s.data.companies[0].stock).toEqual([1, 0, 0])
})
