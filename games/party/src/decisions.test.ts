import { exchangeChoices } from './nightline/rules'
import { expect, it } from 'vitest'
import { create, choose, planBot, rules } from './engine'
import type { Table } from './table'

// Model repeated confirmation in Board.tsx. Dispatch favours net fare, building
// offers the highest paying complete order first. Other tabs keep original order.
function confirm(s: Table) {
  if (s.id !== 'nightline') return 0
  const d = rules.nightline.world(s, 0).rail!
  const { choices, stage } = d
  if (stage === 4) return choices.indexOf(exchangeChoices(d, 0)[0])
  const base = choices.filter((m) => !m.premium)
  const offers = stage === 1 ? base : stage === 0 ? base.filter((m) => m.kind === 'order') : []
  const initial = offers.sort((a, b) => b.net - a.net)[0] ?? base[0]
  return choices.indexOf(initial)
}

it.each(['nightline', 'fine-print'] as const)(
  '%s · compare first choice, random play and planning at a normal table',
  (id) => {
    const n = Number(process.env.IVA_DECISION_TRIALS ?? 4)
    const seats = Array.from({ length: 4 }, (_, i) => ({
      name: 'P' + i,
      bot: i ? ('normal' as const) : undefined,
    }))
    const scores = []
    for (const policy of ['default', 'random', 'active']) {
      let wins = 0,
        net = 0
      for (let j = 0; j < n; j++) {
        const s = create(id, seats, 5552 + 8407 * j, 0)
        let random = 73327 + j
        while (!s.end) {
          let action = 0
          if (!s.recap) {
            if (policy === 'active') action = planBot({ ...s, votes: s.votes.map(() => -1) }, 0, 'hard')
            else if (policy === 'default') action = confirm(s)
            else {
              random = (random * 16807) % 2147483647
              action = random % rules[id].options(s, 0).options.length
            }
          }
          if (!choose(s, 0, s.step, action, 1) || s.step > 80)
            throw Error('Stalled ' + [id, j, policy, s.step])
        }
        wins += Number(s.end.winners.includes(0))
        net += s.scores[0]
      }
      scores.push(net)
      console.log(id, policy, n, 'wins including ties', wins, 'average score', net / n)
    }
    expect(scores.every(Number.isFinite)).toBe(true)
    if (n >= 200) expect(scores[2]).toBeGreaterThan(Math.max(scores[0], scores[1]))
  },
  180000,
)

// Product audit, 13 Dec 2026. Compare the information on the two buttons
// without consulting the cards, other hands, votes or the built-in bots.
it('hungry-house · compare visible margins with blind choices at all four seats', () => {
  const count = Number(process.env.IVA_HOUSE_TRIALS ?? 8)
  const seats = Array.from({ length: 4 }, (_, i) => ({ name: 'P' + i }))
  expect(count).toBeGreaterThan(0)
  for (const policy of ['random', 'margin']) {
    let wins = 0
    for (let j = 0; j < count; j++) {
      const s = create('hungry-house', seats, 5552 + 8407 * j, 0)
      let random = 73327 + j
      while (!s.end) {
        const step = s.step
        const actions = seats.map((_, i) => {
          if (s.recap) return 0
          if (policy === 'random') {
            random = (random * 16807) % 2147483647
            return random % 2
          }
          const margins = rules['hungry-house'].options(s, i).options.map((o) => {
            const pair = o.detail?.[0].match(/(\d+)∶(\d+)/)
            if (!pair) throw Error('Review the audit policy against the updated preview')
            return Number(pair[1]) - Number(pair[2])
          })
          return Number(margins[1] > margins[0])
        })
        for (const [i, move] of actions.entries()) {
          if (step > 20 || !choose(s, i, step, move, 1)) throw Error('House stalled')
        }
      }
      if (s.end.winners.length !== 0 && s.end.winners.length !== seats.length)
        throw Error('A cooperative game should resolve for the whole table')
      wins += Number(s.end.winners.includes(0))
    }
    console.log('hungry-house · all seats', policy, count, 'games', wins, 'wins')
  }
}, 60000)
