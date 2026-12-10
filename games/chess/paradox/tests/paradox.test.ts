import { describe, expect, it } from 'vitest'
import { King, Knight, Pawn, Queen, Rook, Bishop, square as q } from '@chess-2/engine-sdk/geometry'
import type { Side } from '@chess-2/engine-sdk/geometry'
import { apply, create, inCheck, key, orders, outcomes, replay, valid } from '../src/core/paradox'
import type { Order, Pair } from '../src/core/paradox'
function setup(pieces: Record<string, number>, pairs: string[][] = [], turn: Side = 'white', castle = 0) {
  const board = Array<number>(64).fill(0)
  for (const [at, p] of Object.entries(pieces)) board[q(at)] = p
  return create(
    { board, turn, ep: -1, quiet: 0, castle },
    pairs.map(([a, b]): Pair => [q(a), q(b)]),
  )
}
const move = (a: string, b: string): Order => ({ kind: 'move', from: q(a), to: q(b) })
const split = (a: string, b: string, c: string): Order => ({
  kind: 'split',
  from: q(a),
  to: q(b),
  twin: q(c),
})
const never = (): boolean => {
  throw Error('unexpected coin')
}
describe('Paradox v1', () => {
  it('splits the opening knight into two independent board blockers and consumes no coin', () => {
    const s = setup({ a1: King, e4: Knight, h8: -King, b7: -Queen, h7: -Rook, g7: -Pawn })
    const after = apply(s, split('e4', 'd6', 'f6'), never)
    expect(after.pairs).toEqual([[q('d6'), q('f6')]])
    expect(after.position.board[q('e4')]).toBe(0)
    expect(inCheck(after, 'black')).toBe(false)
    expect(valid(after)).toBe(true)
  })
  it('resolves both pairs in attacker-first order with weights one half, one quarter and one quarter', () => {
    const s = setup({ a1: King, h8: -King, c3: Knight, f3: Knight, d5: -Rook, g5: -Rook }, [
      ['c3', 'f3'],
      ['d5', 'g5'],
    ])
    const action = move('c3', 'd5'),
      branches = outcomes(s, action)
    expect(branches.map((b) => b.entry.coins.map((c) => c.role))).toEqual([
      ['attacker', 'defender'],
      ['attacker', 'defender'],
      ['attacker'],
    ])
    expect(branches.map((b) => b.entry.captured)).toEqual([-Rook, 0, 0])
    expect(branches.map((b) => b.pairs.length)).toEqual([0, 0, 1])
    expect(branches[2].position.board[q('f3')]).toBe(Knight)
    let n = 0
    const actual = apply(s, action, () => n++ === 0)
    const restored = replay(actual.history, 1, s)
    expect(restored.position).toEqual(actual.position)
    expect(restored.pairs).toEqual(actual.pairs)
    expect(n).toBe(2)
  })
  it('rejects a surviving remote rook checking the king and a disappearing knight shield', () => {
    const a = setup({ e1: King, a8: -King, e2: -Rook, h2: -Rook }, [['e2', 'h2']])
    const b = setup({ e1: King, g3: Bishop, a8: -King, e8: -Rook, e4: -Knight, d6: -Knight }, [['e4', 'd6']])
    expect(inCheck(a)).toBe(false)
    expect(orders(a)).not.toContainEqual(move('e1', 'e2'))
    expect(orders(b)).not.toContainEqual(move('g3', 'd6'))
    expect(() => apply(a, move('e1', 'e2'), never)).toThrow('illegalAction')
  })
  it('distinguishes a split pawn from an ordinary double push and resolves promotion before moving', () => {
    const a = apply(create(), split('e2', 'e3', 'e4'), never)
    expect(a.position.ep).toBe(-1)
    expect(apply(create(), move('e2', 'e4'), never).position.ep).toBe(q('e3'))
    const s = setup({ h1: King, h8: -King, b7: Pawn, e6: Pawn }, [['b7', 'e6']])
    const order: Order = {
      ...(move('b7', 'b8') as { kind: 'move'; from: number; to: number }),
      promotion: Queen,
    }
    expect(apply(s, order, () => true).position.board[q('b8')]).toBe(Queen)
    const miss = apply(s, order, () => false)
    expect(miss.position.board[q('e6')]).toBe(Pawn)
    expect(miss.position.quiet).toBe(0)
    expect(orders(s)).not.toContainEqual(split('b7', 'b8', 'e8'))
  })
  it('castles through a half attack, loses rook rights on splitting and caps pairs at two', () => {
    const s = setup({ e1: King, h1: Rook, a8: -King, e3: -Knight, c2: -Knight }, [['e3', 'c2']], 'white', 1)
    expect(orders(s)).toContainEqual(move('e1', 'g1'))
    expect(apply(s, split('h1', 'f1', 'g1'), never).position.castle).toBe(0)
    const cap = setup({ a1: King, h8: -King, b1: Knight, c3: Knight, c1: Bishop, d2: Bishop, h1: Rook }, [
      ['b1', 'c3'],
      ['c1', 'd2'],
    ])
    expect(orders(cap).some((o) => o.kind === 'split')).toBe(false)
    expect(key(cap)).toBe(
      key({
        ...cap,
        pairs: [
          [q('d2'), q('c1')],
          [q('c3'), q('b1')],
        ],
      }),
    )
  })
  it('checks mate before the quiet rule and can play a normal short mate from the initial position', () => {
    let s = create()
    for (const action of [move('f2', 'f3'), move('e7', 'e5'), move('g2', 'g4'), move('d8', 'h4')])
      s = apply(s, action, never)
    expect(s.end).toEqual({ winner: 'black', reason: 'mate' })
  })
})
