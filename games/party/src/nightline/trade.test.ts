import { it, expect } from 'vitest'
import { view, create, choose, planBot } from '../engine'
import type { Table } from '../table'
import {
  exchangeChoices,
  competingOffer,
  replyValue,
  offerKeys,
  tradeEstimate,
  stage,
  investments,
  market,
  orderPrice,
  type Rail,
} from './rules'
import { orders } from './data'
import { advice } from './advice'
import { project } from './projection'

function fourthNight(n: number, seed: number, round: number) {
  const s = create(
    'nightline',
    ['You', 'Max', 'Ava', 'Leo']
      .slice(0, n)
      .map((name, i) => (i ? { name, bot: 'normal' as const } : { name })),
    seed,
    0,
  ) as Table<Rail>
  while (!s.recap || s.round !== round) {
    if (s.end || !choose(s, 0, s.step, s.recap ? 0 : planBot(s, 0, 'normal'), 1))
      throw Error('Missing scenario')
  }
  return s
}

it('warns only about earlier advertised requests for an insufficient public supply', () => {
  const s = create(
    'nightline',
    ['You', 'Max', 'Ava', 'Leo'].map((name) => ({ name })),
    921944,
    0,
  ) as Table<Rail>
  s.round = 11
  s.data.priority = 0
  s.data.exchangeFirst = 2
  s.data.telegrams = [-1, 5, 7, -1]
  const d = view(s, 0).world.rail!
  expect(competingOffer(d, 0, 7)).toEqual({ from: 1, rival: 2 })
  expect(competingOffer(d, 2, 7)).toBeUndefined()
  expect(competingOffer(d, 0, -1)).toBeUndefined()
  // A sealed withdrawal cannot change the public comparison.
  expect(choose(s, 2, s.step, 0, 0)).toBe(true)
  expect(competingOffer(view(s, 0).world.rail!, 0, 7)).toEqual({ from: 1, rival: 2 })
  s.data.telegrams[3] = 5
  expect(competingOffer(view(s, 0).world.rail!, 0, 7)).toBeUndefined()
  s.data.telegrams = [-1, -1, 7, -1]
  expect(competingOffer(view(s, 0).world.rail!, 0, 7)).toBeUndefined()
  s.data.exchangeFirst = 0
  s.data.telegrams = [7, 5, 7, -1]
  expect(competingOffer(view(s, 0).world.rail!, 0, 7)).toBeUndefined()
})

it('keeps an unsolicited reply that breaks the triple one step away from confirmation', () => {
  const s = create('nightline', [{ name: 'Ada' }, { name: 'Bo' }], 33, 0) as Table<Rail>
  s.round = 23
  s.data.today = { event: 2, order: 4, city: 2 }
  s.data.companies[0].stock = [1, 1, 1]
  s.data.companies[1].stock = [1, 0, 0]
  s.data.telegrams = [-1, 2]
  const v = view(s, 0)
  const d = v.world.rail!
  const prior = structuredClone(d)
  const [keep, reply] = exchangeChoices(d, 0)
  expect(keep.key).toBe(-1)
  expect(reply.key).toBe(6)
  expect(replyValue(d, 0, reply)).toEqual({ partner: 1, before: 16, after: 9, paired: 11 })
  expect(advice(v, 0, keep, false, false, false)).toContain('+16 · при обмене +11')
  expect(advice(v, 1, keep, false, false, false)).toContain('+16 · with swap +11')
  expect(d).toEqual(prior)
  expect(d.choices.indexOf(reply)).toBeGreaterThan(0)
  // A public proposal deliberately sent last night still gets first place.
  d.telegrams = [6, 2]
  expect(exchangeChoices(d, 0)[0]).toBe(reply)
  // Automatic matching retains priority if answering improves the order.
  d.telegrams = [-1, 2]
  d.companies[0].stock = [0, 0, 2]
  expect(exchangeChoices(d, 0)[0]).toBe(reply)
})

it('separates the swap reward from the lack of an order with one crate', () => {
  const s = fourthNight(2, 2801, 4)
  const v = view(s, 0)
  expect(s.data.companies[0].stock).toEqual([0, 0, 1])
  expect(v.options.length).toBeGreaterThan(1)
  expect(advice(v, 0, undefined, false, false, false, 1)).toBe('Пока нет заказа · паре по +2')
  expect(advice(v, 1, undefined, false, false, false, 1)).toBe('No order ready yet · match +2 each')
})

it.each([
  [2, 38027, 22, 11, 0, 16],
  [3, 38005, 4, 14, 14, 16],
  [4, 38001, 10, 9, 0, 14],
])(
  'prices a proposed exchange against actual next-night orders at a %i-company table',
  (n, seed, round, before, first, best) => {
    const s = fourthNight(n, seed, round)
    const v = view(s, 0)
    const d = v.world.rail!
    const keys = offerKeys(d, 0)
    const next = keys.indexOf(2)
    expect(next).toBe(2)
    expect(v.options[next].title[1]).toBe('Tea → Steel')
    const old = structuredClone(d)
    if (!first) {
      expect(advice(v, 0, undefined, false, false, false, 1)).toContain('станет недоступен')
      expect(advice(v, 1, undefined, false, false, false, 1)).toContain('no longer ready')
    }
    expect(tradeEstimate(d, 0, keys[1], d.next)).toEqual({ before, after: first })
    expect(tradeEstimate(d, 0, keys[next], d.next)).toEqual({ before, after: best })
    expect(advice(v, 0, undefined, false, false, false, next)).toContain('+' + before + ' → +' + best)
    expect(advice(v, 1, undefined, false, false, false, next)).toContain('+' + before + ' → +' + best)
    expect(d).toEqual(old)
    expect(choose(s, 0, s.step, next, 1)).toBe(true)
    expect(stage(s)).toBe(4)
    const marketView = view(s, 0)
    const choice = market(s, 0).findIndex((m) => m.key === 2 && m.safe)
    expect(choice).toBeGreaterThan(0)
    const proposal = marketView.world.rail!.choices[choice]
    expect(advice(marketView, 0, proposal, false, false, false)).toContain('+' + before + ' → +' + best)
    expect(choose(s, 0, s.step, choice, 1)).toBe(true)
    expect(s.scores[0] - v.scores[0]).toBe(2)
    const sale = investments(s, 0)
      .filter((m) => m.kind === 'order')
      .sort((a, b) => project(s.data, 0, b).worth - project(s.data, 0, a).worth)[0]
    expect(sale.net).toBe(orderPrice(s.data.today, s.data.companies[0].charter, sale.key))
    const assets = orders[sale.key].need.reduce((a, b) => a + b, 0)
    expect(sale.net - assets).toBe(best)
    expect(
      choose(
        s,
        0,
        s.step,
        investments(s, 0).findIndex((m) => m.kind === 'order' && m.key === sale.key),
        1,
      ),
    ).toBe(true)
    expect(s.scores[0] - v.scores[0]).toBe(best + 2)
  },
)
