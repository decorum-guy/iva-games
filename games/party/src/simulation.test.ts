import { draft } from './act'
import { it, expect } from 'vitest'
import { ids, series } from './meta'
import { rules, create, view, choose } from './engine'
import { die, earnings, w } from './table'
import { clear } from './carry-on/rules'
import { strength } from './hungry-house/rules'
import { split, type Quay } from './first-line/rules'
it('reveals only the visitors actually served, and only after all routes are locked', () => {
  const s = create(
    'first-line',
    ['A', 'B', 'C', 'D'].map((name) => ({ name })),
    73,
    1,
  )
  const data = s.data as Quay
  for (const phase of [0, 1]) {
    for (let i = 0; i < 4; i++) {
      expect(view(s, i).world.served).toBeUndefined()
      // Three groups compete for the last café. Its own group goes elsewhere.
      const way = phase ? data.ways[i].indexOf(3) : 1
      expect(choose(s, i, s.step, Math.max(way, 0), 2)).toBe(true)
    }
  }
  const { served, cast, routes } = view(s, 0).world
  expect(served).toEqual(data.served)
  expect(served!.reduce((n, x) => n + x, 0)).toBeLessThan(cast!.reduce((n, x) => n + Number(x), 0))
  for (let i = 0; i < 4; i++) {
    const count = served!.reduce((n, x, j) => n + (routes![j] === i ? x : 0), 0)
    expect(count).toBe(data.incoming[i])
    expect(view(s, i).world.served).toEqual(served)
  }
})
it('shows whole-price units in both languages', () => {
  const amounts = [1, 3, 6, 11, 14, 21, 32, 115]
  const coins = w('монет', 'coins')
  expect(amounts.map((n) => earnings(n, coins)[0])).toEqual([
    '1 монета',
    '3 монеты',
    '6 монет',
    '11 монет',
    '14 монет',
    '21 монета',
    '32 монеты',
    '115 монет',
  ])
  expect(earnings(1, coins)[1]).toBe('1 coin')
  expect(earnings(22, w('душ', 'souls'))).toEqual(['22 души', '22 souls'])
})
it('reconstructs the wagers and scoring in the lessons', () => {
  expect(clear([3, 1, 2, 1], 7)).toEqual([3, 1, 2, 1])
  expect(clear([3, 1, 2, 2], 7)).toEqual([0, 1, 2, 2])
  expect(clear([3, 1, 2, 3], 7)).toEqual([0, 1, 2, 0])
  expect(clear([3, 3, 2, 2, 2, 1], 5)).toEqual([0, 0, 0, 0, 0, 1])
  expect(strength(['wolf', 'wolf', 'alpha'], ['owl'])).toBe(10)
  expect(strength(['alpha'], ['owl'])).toBe(2)
  expect(split([0, 6, 6], 7, 1)).toEqual([0, 4, 3])
  expect(split([0, 6, 6], 7, 2)).toEqual([0, 3, 4])
})
it.each(['normal', 'hard'] as const)(
  'carry-on · %s pilots take different risks without reading sealed loads',
  (level) => {
    const flights = rules['carry-on']
    const matches = Number(process.env.IVA_PARTY_MANIFESTS ?? 160)
    let ejections = 0,
      total = 0,
      allLost = 0,
      lostOpeners = 0
    for (let k = 1; k <= matches; k++) {
      const n = 3 + (k % 4)
      const s = create(
        'carry-on',
        Array.from({ length: n }, (_, i) => ({ name: 'P' + i, bot: i ? level : undefined })),
        k * 277 + 2,
        100,
      )
      while (!s.end) {
        if (s.step > 24) throw Error('Flight stalled')
        if (s.phase && !s.recap && k <= 3) {
          const concealed = { ...s, votes: s.votes.map(() => -1) }
          expect(flights.bot({ ...s }, 0, level)).toBe(flights.bot(concealed, 0, level))
        }
        const move = s.recap ? 0 : flights.bot(s, 0, level)
        if (!choose(s, 0, s.step, move, 200)) throw Error('Unplayable load')
        if (!s.recap) continue
        const losses = (s.data as { loss: number[] }).loss
        total++
        if (losses.some(Boolean)) ejections++
        if (losses.every(Boolean)) {
          allLost++
          if (s.round === 1) lostOpeners++
        }
      }
    }
    console.log(level, { matches, total, ejections, allLost, lostOpeners })
    expect(total).toBe(8 * matches)
    expect(ejections / total).toBeGreaterThan(0.18)
    expect(allLost / total).toBeLessThan(0.3)
    expect(lostOpeners / matches).toBeLessThan(0.42)
  },
  30000,
)
it.each(ids)(
  '%s · sealed choices, progression and replay over small and full tables',
  (id) => {
    const g = rules[id],
      { min, max } = series[id]
    const rounds = Number(process.env.IVA_PARTY_TRIALS ?? 20)
    const outcomes: number[] = []
    for (let policy = 0; policy < 5; policy++) {
      let result = 0
      for (let k = 0; k < rounds; k++) {
        const n = k % 2 ? min : max
        const s = create(
          id,
          Array.from({ length: n }, (_, i) => ({
            name: 'P' + i,
            bot: i === 0 || k % 8 === 0 ? undefined : ('normal' as const),
          })),
          k * 277 + 2,
          100,
        )
        let steps = 0
        while (!s.end) {
          if (++steps > (id === 'nightline' ? 80 : 50)) throw Error('Stalled ' + id)
          const step = s.step
          const actions = s.votes.flatMap((v, i) => {
            if (v !== -1) return []
            const panel = s.recap ? null : g.options(s, i)
            const length = panel?.options.length ?? g.recapOptions?.(s, i)?.length ?? draft(s)?.length ?? 1
            if (length < 1 || length > (id === 'nightline' ? 160 : 3)) throw Error('Bad options')
            if (k < 4 && policy === 0) {
              const f = view(s, i)
              expect(f).not.toHaveProperty('data')
              expect(f.selected).toBe(-1)
              expect(f.options).toHaveLength(length)
            }
            const move = !panel
              ? (policy + k + i) % length
              : i !== 0 || policy === 4
                ? g.bot(s, i, 'hard')
                : policy === 3
                  ? die(s, length)
                  : policy % length
            return [{ i, move }]
          })
          for (const { i, move } of actions) {
            if (!choose(s, i, step, move, 200)) throw Error('Rejected ' + [id, k, n, i, step, move])
            if (choose(s, i, step, move, 201)) throw Error('Replayed')
          }
          if (s.step === step) throw Error('No eligible players')
          if (s.scores.some((v) => !Number.isFinite(v))) throw Error('Invalid points')
        }
        if (!s.history.length || s.history.length > s.total) throw Error('Missing history')
        result += Number(s.end.winners.includes(0))
      }
      outcomes.push(result)
    }
    console.log(id, rounds, 'seat 0 wins (first, second, third modulo count, random, hard)', outcomes)
  },
  120000,
)
