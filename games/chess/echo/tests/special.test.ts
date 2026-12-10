import { describe, expect, it } from 'vitest'
import {
  acceptDraw,
  activeCaptures,
  apply,
  material,
  offerDraw,
  options,
  resign,
  start,
  tokens,
} from '@chess-2/echo/core'
import type { State } from '@chess-2/echo/core'
import { choose, seeded } from '@chess-2/echo/engine'
import { initialPosition, notation, square } from '@chess-2/echo/position'

function board(pieces: Record<string, number>) {
  const pos = initialPosition()
  pos.board.fill(0)
  pos.castle = 0
  for (const [name, value] of Object.entries(pieces)) pos.board[square(name)] = value
  return pos
}
function act(s: State, uci: string, kind: 'move' | 'echo' = 'move') {
  const action = options(s, kind).find((a) => notation(a) === uci)
  expect(action, 'missing ' + kind + ' ' + uci).toBeDefined()
  return apply(s, action!)
}
describe('restoring the position and the effective game record', () => {
  it('restores castling rights and moves the original rook back', () => {
    const p = board({ e1: 6, h1: 4, b2: 1, e8: -6, a7: -1 })
    p.castle = 1
    let s = act(act(start(p), 'e1g1'), 'a7a6')
    s = act(s, 'h1h2', 'echo')
    expect(s.pos.board[square('e1')]).toBe(6)
    expect(s.pos.board[square('f1')]).toBe(0)
    expect(s.pos.board[square('a7')]).toBe(-1)
    expect(s.pos.castle).toBe(0)
    const b = act(act(start(p), 'e1g1'), 'a7a6')
    const retained = act(b, 'b2b3', 'echo').pos
    expect(retained.board[square('h1')]).toBe(4)
    expect(retained.castle).toBe(1)
  })
  it('can use an en passant right saved before the erased moves', () => {
    const p = board({ e1: 6, e8: -6, e5: 1, d5: -1, a2: 1, h7: -1 })
    p.ep = square('d6')
    const s = act(act(act(start(p), 'a2a3'), 'h7h6'), 'e5d6', 'echo')
    expect(s.pos.board[square('d5')]).toBe(0)
    expect(s.pos.board[square('d6')]).toBe(1)
    expect(activeCaptures(s).white).toEqual([1])
    expect(s.pos.quiet).toBe(0)
  })
  it('permits a different promotion on the same square and restores captured material', () => {
    const p = board({ e1: 6, c8: -6, a7: 1, h7: -1 })
    const s = act(act(start(p), 'a7a8q'), 'c8d7')
    expect(act(s, 'a7a8n', 'echo').pos.board[square('a8')]).toBe(2)
    const q = board({ e1: 6, e8: -6, a1: 4, a6: -2, h7: -1 })
    const original = act(act(start(q), 'a1a6'), 'h7h6')
    expect(activeCaptures(original).white).toEqual([2])
    const returned = act(original, 'a1a2', 'echo')
    expect(activeCaptures(returned).white).toEqual([])
    expect(material(returned.pos)).toBe(material(q))
  })
  it('draws after a third occurrence on the surviving line, and at 100 quiet plies', () => {
    const s = start(initialPosition(), { start: 0, awards: [] })
    let repeated = s
    for (const text of ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8'])
      repeated = act(repeated, text)
    expect(repeated.result?.reason).toBe('repetition')
    const p = board({ e1: 6, e8: -6, b1: 2 })
    p.quiet = 99
    expect(act(start(p), 'b1a3').result?.reason).toBe('quiet')
  })
  it('validates offers, completion and all ten search profiles', () => {
    const initial = start(),
      offered = offerDraw(initial, 'white')
    expect(() => acceptDraw(offered, 'white')).toThrow()
    expect(acceptDraw(offered, 'black').result?.reason).toBe('agreement')
    expect(act(offered, 'e2e4').offer).toBe('white')
    expect(act(act(offered, 'e2e4'), 'e7e5').offer).toBe(null)
    expect(resign(initial, 'black').result?.winner).toBe('white')
    let trap = start()
    for (const uci of 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7'.split(' ')) trap = act(trap, uci)
    for (let i = 1; i <= 10; i++) {
      const choice = choose(trap, i, seeded(71))
      expect(choice?.kind).toBe('echo')
      expect(tokens(apply(trap, choice!), 'black')).toBe(1)
    }
  })
})
