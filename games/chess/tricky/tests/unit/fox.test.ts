import { expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { code } from '../../src/core'
import { observe, predict } from '../../src/habits'
import { decide, fresh, learn, pick, verifyChoice, type Option } from '../../src/player'
import type { Line, Search } from '../../src/engine'
import type { Trap } from '../../src/tactics'

const line = (cp: number, u: string): Line => ({ cp, pv: u.split(' '), depth: 12 })
const trap: Trap = {
  motif: 'fork',
  confidence: 0.55,
  level: 2.7,
  bait: line(-390, 'f7f6 g5e6'),
  defences: [line(8, 'h7h6')],
}
it('uses only legal choices for calibrated response probabilities, including castling and promotion', () => {
  for (const fen of [
    new Chess().fen(),
    'r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1',
    '7k/P7/8/8/8/8/8/7K w - - 0 1',
  ]) {
    for (const elo of [400, 750, 1499, 1500, 2200, 2400]) {
      const rows = predict(fen, '', elo)
      expect(rows.reduce((s, x) => s + x.p, 0)).toBeCloseTo(1)
      expect(rows.map((r) => r.u).sort()).toEqual(new Chess(fen).moves({ verbose: true }).map(code).sort())
    }
  }
})
it('learns contrasting preferences on ordinary turns and preserves the old motif history', () => {
  const b = new Chess()
  b.move('e4')
  b.move('d5')
  const fen = b.fen()
  const memories = ['e4d5', 'b1c3'].map((u) => {
    const p = learn(fresh(), trap, true, 1200)
    for (let j = 0; j < 20; j++) p.style = observe(p.style, fen, 'd7d5', u, 1200)
    const updated = learn(p, trap, false, 1200)
    expect(updated.style?.seen).toBe(20)
    expect(updated.n).toBe(2)
    expect(updated.style?.bias.every((v) => Number.isFinite(v) && Math.abs(v) <= 1.25)).toBe(true)
    return updated.style
  })
  const probs = memories.map((s) => predict(fen, 'd7d5', 1200, s).find((o) => o.u === 'e4d5')!.p)
  expect(probs[0]).toBeGreaterThan(probs[1] + 0.3)
  const forced = '7k/6R1/8/8/8/8/8/K7 b - - 0 1'
  expect(observe(memories[0], forced, '', 'h8g7', 1200)).toBe(memories[0])
  expect(observe(memories[0], fen, '', 'e1g1', 1200)).toBe(memories[0])
})
it('uses personal probabilities at equal rating, score, trap level and skill', () => {
  const pool: Option[] = [0, 1].map((i) => ({
    line: line(30, i ? 'd2d4' : 'e2e4'),
    trap,
    replies: [0, 1].map((j) => ({
      u: j ? 'f7f6' : 'h7h6',
      safe: !j,
      bite: !!j,
      traits: [+(i === j)],
      mass: 0.5,
    })),
  }))
  const choose = (w: number) => pick(pool, 1200, { ...fresh(), style: { seen: 25, bias: [w] } }, 0.45)
  expect(choose(1)).toBe(pool[1])
  expect(choose(-1)).toBe(pool[0])
})
it('rechecks preparations, abandons them on a deviation and never overrides a mate', () => {
  const a: Option = { line: line(40, 'c1g5'), trap }
  const b: Option = { line: line(28, 'f3g5'), trap }
  const plan = { reply: 'e7e6', move: 'f3g5' }
  const choose = (reply: string) => decide([a, b], 1200, fresh(), 0.4, reply, undefined, plan)
  expect(choose('e7e6')).toBe(b)
  expect(choose('g7g6')).toBe(a)
  const mate = { line: { ...line(19998, 'g6g7'), mate: 2 } }
  expect(decide([mate, b], 1200, fresh(), 0.4, 'e7e6', undefined, plan)).toBe(mate)
  expect(decide([a, { line: b.line }], 1200, fresh(), 0.4, 'e7e6', undefined, plan)).toBe(a)
})
it('gives the single-line search a veto even when a lure seems likely to work', async () => {
  const a = { line: line(30, 'c1g5') },
    b = { line: line(23, 'f3g5'), trap }
  const verify = (cp: number) => {
    const probe: Search = async (_, nodes, width, only) => {
      expect(nodes).toBeGreaterThan(65000)
      if (only) {
        expect(only).toEqual(['f3g5'])
        return [line(cp, 'f3g5')]
      }
      return [a.line]
    }
    return verifyChoice(probe, '', [a, b], b, 1200)
  }
  expect(await verify(-150)).toEqual(a)
  expect(await verify(22)).toEqual(b)
  expect(await verifyChoice(async () => [{ ...a.line, mate: 3 }], '', [a, b], b, 1200)).toHaveProperty(
    'line.mate',
    3,
  )
})
