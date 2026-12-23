import { it, expect } from 'vitest'
import { Chess } from 'chess.js'
import { fresh, learn, pick, respond, target, type Option } from '../../src/player'
import { type Trap, soundDefence } from '../../src/tactics'
import { line, type Line } from '../../src/engine'
import { forecast } from '../../src/human'
import { grade } from '../../src/review'
import { accuracy, run } from '../../src/journalLogic'
const l = (cp: number, pv: string): Line => ({ cp, pv: pv.split(' '), depth: 11 })
const trap = (level: number): Trap => ({
  level,
  motif: 'fork',
  confidence: 0.5,
  bait: l(-375, 'g2g4 h6e3'),
  defences: [l(15, 'c3d1'), l(-3, 'g1e1')],
})
const pool: Option[] = [
  { line: l(15, 'f8d8') },
  { line: l(1, 'd5d4'), trap: trap(1.7) },
  { line: l(-10, 'g7h6'), trap: trap(3.9) },
]
it('holds search, rating and alternatives fixed, changes the idea only after learning, keeps forced wins', () => {
  let good = fresh(),
    bad = fresh()
  const before = target(1200, bad),
    first = learn(bad, trap(2.5), false, 1200)
  expect(before - target(1200, first)).toBeLessThan(0.13)
  expect(pick(pool, 1200, first, 0.4)).toBe(pick(pool, 1200, bad, 0.4))
  for (let i = 0; i < 12; i++) {
    good = learn(good, trap(2.5), true, 1200)
    bad = learn(bad, trap(2.5), false, 1200)
  }
  expect(pick(pool, 1200, good, 0.4).trap?.level).toBe(3.9)
  expect(pick(pool, 1200, bad, 0.4).trap?.level).toBe(1.7)
  expect(target(1200, good, 'fork')).toBeGreaterThan(target(1200, good, 'line'))
  const win = { line: l(320, 'f8e8') }
  expect(pick([win, ...pool], 750, good, 0.9)).toBe(win)
  expect(pick([{ line: { ...win.line, mate: 3 } }, ...pool], 750, bad, 0.4).line.mate).toBe(3)
})
it('credits alternate and newly verified defences without learning from an unrelated miss', async () => {
  const search = async () => [l(16, 'd5d4')]
  for (const u of ['c3d1', 'g1e1', 'd2e1']) {
    const p = await respond(search, fresh(), trap(3), u, '', 1200)
    expect([p.n, p.win]).toEqual([1, 1])
  }
  expect((await respond(search, fresh(), trap(3), 'g2g4', '', 1200)).skill).toBeLessThan(0)
  expect((await respond(async () => [l(162, 'f8e8')], fresh(), trap(3), 'a2a3', '', 1200)).n).toBe(0)
  expect(soundDefence(trap(3), 'g2g4', -375)).toBe(false)
})
it('learned probabilities are finite and Elo changes their distribution', () => {
  const fen = new Chess().fen(),
    low = forecast(fen, '', 750),
    high = forecast(fen, '', 2200)
  expect(low.reduce((sum, o) => sum + o.p, 0)).toBeCloseTo(1)
  expect(low).toHaveLength(20)
  expect(high.find((o) => o.u === low[0].u)?.p).not.toBeCloseTo(low[0].p, 3)
})
it('keeps negative mates, refuses unverified sacrifices and grades missed chances', () => {
  expect(line('info depth 11 multipv 1 score mate -2 nodes 18715 pv d1h5 g8f6')?.mate).toBe(-2)
  expect(grade(l(329, 'f5e4'), l(160, 'e7d6'))).toBe('Miss')
  expect(grade(l(411, 'f8e8'), l(232, 'c6f3'))).toBe('Mistake')
  expect(grade(l(250, 'c6f3'), l(240, 'c6f3'), undefined, true)).toBe('Brilliant')
  expect(grade(l(250, 'c6f3'), l(240, 'c6f3'))).toBe('Best')
  expect(grade(l(10, 'd2d4'), l(-600, 'a2a3'))).toBe('Blunder')
  expect(accuracy([])).toBe('—')
  expect(run(new Chess().fen(), ['e2e4', 'e7e5', 'h1h8'])).toHaveLength(2)
})
