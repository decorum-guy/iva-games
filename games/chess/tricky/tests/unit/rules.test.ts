import { expect, it } from 'vitest'
import {
  apply,
  create,
  exportGame,
  importGame,
  claim,
  opposite,
  valid,
  actions,
  accepts,
  claimOptions,
} from '../../src/core'
function round(line: string, s = create()) {
  for (const uci of line.split(' ')) s = apply(s, { kind: 'move', uci })
  return s
}
it('has 20 initial moves and rejects invalid commands and stale seats', () => {
  const s = create()
  expect(actions(s)).toHaveLength(20)
  for (const c of [
    { kind: 'move', uci: 'a2a3q' },
    { kind: 'move', uci: 'a2a5' },
    { kind: 'move', uci: 'e2e4', elo: 1400 },
    { kind: 'claim', uci: '' },
    { kind: 'accept-draw' },
  ])
    expect(accepts(s, c, 'white')).toBe(false)
  expect(accepts(s, actions(s)[0], 'black')).toBe(false)
  expect(valid(s)).toBe(true)
})
it('agrees a draw, or declines by moving', () => {
  const s = apply(create(), { kind: 'offer-draw' })
  expect(apply(s, { kind: 'accept-draw' }, 'black').end?.reason).toBe('agreed')
  expect(round('e2e4 e7e5', s).offer).toBe(null)
  expect(apply(s, { kind: 'resign' }, opposite(s.position.turn)).end?.winner).toBe('white')
})
it('round trips a completed scored PGN and forbids unfinished analysis', () => {
  const s = round('f2f3 e7e5 g2g4 d8h4')
  expect(s.end).toEqual({ winner: 'black', reason: 'mate' })
  expect(importGame(exportGame(s))).toEqual(s)
  expect(() => importGame('1. e4 e5 *')).toThrow()
  expect(() => exportGame(create())).toThrow()
})
it('covers castling, ep and underpromotion', () => {
  expect(round('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 e1g1').position.fen).toContain('RNBQ1RK1')
  expect(round('e2e4 a7a5 e4e5 d7d5 e5d6').position.fen).toContain('3P4')
  const s = create('1k6/6P1/8/8/8/8/8/K7 w - - 0 1')
  expect(round('g7g8n', s).end?.reason).toBe('material')
  expect(() => round('g7g8', s)).toThrow()
})
it('claims at three, automatically draws at five and distinguishes fifty from 75', () => {
  const cycle = 'g1f3 g8f6 f3g1 f6g8',
    almost = round(cycle + ' g1f3 g8f6 f3g1')
  expect(claimOptions(almost).map((x) => x.san)).toContain('Ng8')
  expect(apply(almost, { kind: 'claim', uci: 'f6g8' }).end?.reason).toBe('three')
  const s = round(cycle + ' ' + cycle)
  expect(claim(s)?.reason).toBe('three')
  expect(round(cycle + ' ' + cycle, s).end?.reason).toBe('five')
  const b = create('1k6/8/8/8/8/8/R7/K7 w - - 99 50')
  expect(claim(b, 'a2a3')?.reason).toBe('fifty')
  expect(round('a2a3', create(b.start.replace('99', '149'))).end?.reason).toBe('seventy')
  expect(create('k7/2Q5/2K5/8/8/8/8/8 b - - 0 1').end?.reason).toBe('stalemate')
})
