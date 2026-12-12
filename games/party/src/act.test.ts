import { it, expect } from 'vitest'
import { create, choose, view, planBot, rules } from './engine'
import { bet, draft } from './act'
import { ids, series } from './meta'
import { practice, practiceRounds, coach } from './practice'
import { type Table } from './table'
const short = ids.filter((id) => id !== 'nightline')
const seats = ['You', 'B', 'C', 'D'].map((name) => ({ name }))
const submit = (s: Table, picks: number[]) => {
  const step = s.step
  s.votes.forEach((v, i) => {
    if (v === -1 && !choose(s, i, step, picks[i], 1)) throw Error('Rejected ' + [s.id, i, step])
  })
}
it.each(ids)('%s · practice uses actual moves and deterministically replays a different choice', (id) => {
  const s = practice(
      id,
      seats.map((x) => x.name),
    ),
    original = structuredClone(s)
  let undid = false
  for (let k = 0; k < 16; k++) {
    const mine = view(s, 0)
    expect(mine.waiting).toBe(false)
    expect(coach(s).every(Boolean)).toBe(true)
    if (s.round === practiceRounds && s.recap) break
    if (mine.options.length > 1 && !undid) {
      const other = structuredClone(s)
      expect(choose(other, 0, s.step, 1, 1)).toBe(true)
      undid = true
    }
    expect(choose(s, 0, s.step, 0, 1)).toBe(true)
  }
  expect(s.round).toBe(practiceRounds)
  expect(s.recap).toBeDefined()
  expect(undid).toBe(true)
  expect(
    practice(
      id,
      seats.map((x) => x.name),
    ),
  ).toEqual(original)
  if (id !== 'nightline') expect(s.traits).toHaveLength(4)
})
it.each(short)('%s · first edition remains playable, no new votes in progress', (id) => {
  const s = create(id, seats, 33, 1)
  delete s.used
  while (!s.end) {
    const all = s.votes.map((_, i) => view(s, i))
    expect(all.some((v) => !!v.special || !!v.draft || !!v.trait)).toBe(false)
    const i = s.votes.indexOf(-1)
    expect(choose(s, i, s.step, all[i].options.length, 1)).toBe(false)
    submit(
      s,
      seats.map(() => 0),
    )
  }
  expect(s.traits).toBeUndefined()
})
it.each(short)('%s · single-use play is sealed, survives JSON and cannot be reused', (id) => {
  let s = create(id, seats, 2, 1),
    spent = -1
  while (!s.end) {
    const moves = s.votes.map((v, i) => (v === -1 && view(s, i).special ? view(s, i).options.length : 0))
    const actor = moves.findIndex((n) => n > 0)
    if (actor >= 0 && spent < 0) {
      spent = actor
      const spectator = (actor + 1) % s.seats.length,
        before = view(s, spectator),
        step = s.step
      expect(choose(s, actor, s.step, moves[actor], 1)).toBe(true)
      s = JSON.parse(JSON.stringify(s))
      if (step === s.step) {
        expect(view(s, actor).active).toBe(true)
        expect(view(s, spectator)).toEqual({
          ...before,
          revision: s.revision,
          locked: view(s, spectator).locked,
        })
        submit(s, moves)
      }
    } else submit(s, moves)
    if (spent >= 0 && s.used?.[spent]) {
      expect(view(s, spent).special).toBeUndefined()
      expect(view(s, spent).history.some((x) => 'feedback' in x)).toBe(false)
    }
  }
  expect(spent).toBeGreaterThanOrEqual(0)
  expect(s.used?.[spent]).toBe(1)
})
it('compares both career paths and sealed abilities with ordinary opponents', () => {
  const count = Number(process.env.IVA_ACT_TRIALS ?? 20)
  for (const id of short) {
    const wins = [0, 0],
      total = [0, 0],
      uses = [0, 0]
    for (let k = 0; k < count; k++)
      for (const path of [0, 1]) {
        const { min, max } = series[id],
          n = min + (k % (max - min + 1))
        const s = create(
          id,
          Array.from({ length: n }, (_, i) => ({ name: 'P' + i })),
          161 + k * 29,
          1,
        )
        while (!s.end) {
          const options = s.votes.map((v, i) =>
            v !== -1 ? 0 : s.recap ? (i === 0 && draft(s) ? path : bet(s)) : planBot(s, i, 'normal'),
          )
          submit(s, options)
          if (!s.scores.every(Number.isFinite) || s.step > 50) throw Error('Broken table')
        }
        wins[path] += Number(s.end.winners.includes(0))
        uses[path] += Number(!!s.used?.[0])
        total[path] += s.scores[0]
      }
    console.log(id, { count, wins, total, uses })
    expect(rules[id].special).toBeDefined()
    if (id !== 'on-air') expect(uses.every((n) => n > 0)).toBe(true)
  }
}, 60000)
