import { it, expect } from 'vitest'
import { create, choose, view, planBot } from '../engine'
import type { Table } from '../table'
import { practice } from '../practice'
import type { Pact } from './rules'

function opening(legacy = false) {
  const s = create(
    'fine-print',
    ['A', 'B', 'C', 'D'].map((name) => ({ name })),
    921,
    1,
  ) as Table<Pact>
  if (legacy) delete s.used
  const d = s.data
  // The opening deal has three disjoint offers. Submit one eligible term and two alternatives.
  const cards = [0, 6, 10]
  for (const i of d.writers) {
    const option = d.offer[i].findIndex((x) => cards.includes(x))
    expect(option).toBeGreaterThanOrEqual(0)
    expect(choose(s, i, s.step, option, 1)).toBe(true)
  }
  expect(s.phase).toBe(1)
  return s
}

it.each([
  { clause: 0, called: true, legacy: false, pay: 2 },
  { clause: 0, called: false, legacy: false, pay: 2 },
  { clause: 6, called: false, legacy: false, pay: 3 },
  { clause: 6, called: true, legacy: false, pay: 0 },
  { clause: 6, called: false, legacy: true, pay: 0 },
  { clause: 0, called: true, legacy: true, pay: 0 },
])(
  'settles client incentive separately from identifying the writer %j',
  ({ clause, called, legacy, pay }) => {
    const s = opening(legacy),
      d = s.data
    const client = d.person,
      signed = d.chosen.indexOf(clause),
      author = d.links[signed]
    expect(view(s, client).options.filter((o) => o.detail?.[0].includes('+2 клиенту'))).toHaveLength(
      legacy ? 0 : 1,
    )
    for (const i of d.writers) {
      const own = d.links.indexOf(i)
      const shortlist = d.chosen.filter((_, k) => k !== own)
      const prediction = shortlist.findIndex((x) => (called && i !== author ? x === clause : x !== clause))
      expect(choose(s, i, s.step, prediction, 1)).toBe(true)
    }
    expect(choose(s, client, s.step, signed, 1)).toBe(true)
    expect(choose(s, client, s.step, d.writers.indexOf(author), 1)).toBe(true)
    expect(s.scores[client]).toBe(3 + pay)
    expect(s.scores[author]).toBe(2)
    if (pay) expect(view(s, client).review?.[0]).toContain(pay === 2 ? 'Льгота +2' : 'Блеф +3')
  },
)

it('only uses public rewards and visible terms when predicting or signing', () => {
  const s = opening(),
    d = s.data
  const writer = d.writers[0]
  for (const i of [writer, d.person]) {
    const other = structuredClone(s)
    other.votes = other.votes.map((v, k) => (k === i ? v : 1))
    if (i === writer) other.data.chosen[d.links.indexOf(i)] = 24
    else other.data.links.reverse()
    expect(view(other, i).options).toEqual(view(s, i).options)
    for (const level of ['normal', 'hard'] as const) {
      for (let seed = 1; seed < 25; seed++)
        expect(planBot({ ...s, seed }, i, level)).toBe(planBot({ ...other, seed }, i, level))
    }
  }
})

it('offers both a sure payment and a bluff in the actual opening lesson', () => {
  const s = practice('fine-print', ['A', 'B', 'C', 'D'])
  const offers = view(s, 0).options.map((o) => o.detail?.[0].includes('+2 клиенту'))
  expect(offers).toContain(true)
  expect(offers).toContain(false)
})
