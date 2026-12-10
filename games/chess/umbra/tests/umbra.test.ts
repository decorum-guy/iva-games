import { describe, expect, it } from 'vitest'
import { King, Queen, Rook, Knight, Bishop, Pawn, square as q } from '@chess-2/engine-sdk/geometry'
import type { Side } from '@chess-2/engine-sdk/geometry'
import { apply, create, ending, inCheck, key, orders, slot, valid } from '../src/core/umbra'
import type { Layer, Order } from '../src/core/umbra'
function setup(
  top: Record<string, number>,
  under: Record<string, number> = {},
  turn: Side = 'white',
  anchors: number[] = [],
  castle = 0,
) {
  const field = (pieces: Record<string, number>) => {
    const b = Array<number>(64).fill(0)
    for (const [at, n] of Object.entries(pieces)) b[q(at)] = n
    return b
  }
  return create({ board: field(top), turn, castle, ep: -1, quiet: 0 }, field(under), anchors)
}
const move = (l: Layer, a: string, b: string, promotion?: number): Order => ({
  kind: 'move',
  layer: l,
  from: q(a),
  to: q(b),
  ...(promotion ? { promotion } : {}),
})
const shift = (l: Layer, a: string): Order => ({ kind: 'shift', layer: l, from: q(a) })
describe('Umbra v1', () => {
  it('starts on Waking and changes exactly one piece, locking only its return', () => {
    let s = create()
    expect(orders(s)).toHaveLength(36)
    s = apply(s, shift(0, 'e2'))
    expect(s.shadow[q('e2')]).toBe(Pawn)
    expect(s.position.quiet).toBe(1)
    s = apply(s, shift(0, 'a7'))
    expect(orders(s)).not.toContainEqual(shift(1, 'e2'))
    expect(orders(s)).toContainEqual(move(1, 'e2', 'e4'))
    s = apply(s, move(1, 'e2', 'e4'))
    expect(s.anchors).toEqual([slot(1, q('a7'))])
    expect(s.position.ep).toBe(q('e3'))
    expect(s.epLayer).toBe(1)
    expect(valid(s)).toBe(true)
  })
  it('seals a rook exit from above and keeps both pieces and sideways movement', () => {
    let s = setup({ h1: King, a1: Rook, h8: -King }, { a4: -Rook })
    s = apply(s, move(0, 'a1', 'a4'))
    expect(s.history[0].sealed).toBe(true)
    expect(orders(s)).not.toContainEqual(shift(1, 'a4'))
    s = apply(s, move(1, 'a4', 'b4'))
    expect(s.position.board[q('a4')]).toBe(Rook)
    expect(s.shadow[q('b4')]).toBe(-Rook)
  })
  it('only one anchor changes h8 from a unique escape into mate', () => {
    const pieces = { f6: King, g7: Queen, h8: -King },
      s = setup(pieces, {}, 'black'),
      anchored = setup(pieces, {}, 'black', [q('h8')])
    expect(inCheck(s)).toBe(true)
    expect(orders(s)).toEqual([shift(0, 'h8')])
    expect(apply(s, shift(0, 'h8')).end).toBe(null)
    expect(anchored.end).toEqual({ winner: 'white', reason: 'mate' })
    expect(key(s)).not.toBe(key(anchored))
  })
  it('checks both layers after a transition, including another piece shielding or uncovering the king', () => {
    const exposed = setup({ e1: King, e3: Bishop, e8: -Rook, a8: -King })
    expect(orders(exposed)).not.toContainEqual(shift(0, 'e3'))
    const rescue = setup({ e1: King, e8: -Rook, a8: -King }, { e3: Bishop })
    expect(orders(rescue)).toContainEqual(shift(1, 'e3'))
    const stacked = setup({ a1: King, c4: Rook }, { a1: -King })
    expect(valid(stacked)).toBe(true)
    expect(inCheck(stacked)).toBe(false)
    expect(orders(stacked)).not.toContainEqual(shift(0, 'a1'))
  })
  it('retains the right layer for en passant and promotion; a shift spends EP', () => {
    let s = setup({ h1: King, h8: -King, d4: -Pawn }, { d4: -Pawn, e2: Pawn }, 'white', [slot(1, q('e2'))])
    s = apply(s, move(1, 'e2', 'e4'))
    expect(orders(s)).toContainEqual(move(1, 'd4', 'e3'))
    expect(orders(s)).not.toContainEqual(move(0, 'd4', 'e3'))
    const captured = apply(s, move(1, 'd4', 'e3'))
    expect(captured.shadow[q('e4')]).toBe(0)
    expect(captured.history.at(-1)?.captured).toBe(Pawn)
    expect(apply(s, shift(0, 'h8')).position.ep).toBe(-1)
    const advanced = apply(
      setup({ a1: King, h8: -King }, { b7: Pawn }, 'white', [slot(1, q('b7'))]),
      move(1, 'b7', 'b8', Knight),
    )
    expect(advanced.shadow[q('b8')]).toBe(Knight)
    expect(advanced.anchors).toEqual([])
  })
  it('castles over a shadow blocker and consumes original rights on crossing either royal piece', () => {
    const s = setup({ e1: King, h1: Rook, a8: -King }, { f1: -Knight }, 'white', [], 1)
    expect(orders(s)).toContainEqual(move(0, 'e1', 'g1'))
    expect(apply(s, shift(0, 'h1')).position.castle).toBe(0)
    expect(apply(s, shift(0, 'e1')).position.castle).toBe(0)
    expect(apply(s, move(0, 'e1', 'g1')).position.board[q('f1')]).toBe(Rook)
  })
  it('recognises draws from the complete layered position, after mate or stalemate', () => {
    const s = setup({ a1: King, h8: -King, d5: Rook })
    expect(ending(s, 3)?.reason).toBe('repeat')
    expect(ending({ ...s, position: { ...s.position, quiet: 100 } }, 1)?.reason).toBe('quiet')
    const bare = setup({ a1: King }, { h8: -King })
    expect(bare.end?.reason).toBe('kings')
  })
})
