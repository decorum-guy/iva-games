import { describe, expect, it } from 'vitest'
import { Bishop, King, Knight, Pawn, Rook, Queen, square } from '@chess-2/engine-sdk/geometry'
import type { Position } from '@chess-2/engine-sdk/geometry'
import { apply, create, orders, resolve, revision, valid, view } from '../src/core/synchro'
import type { Order } from '../src/core/synchro'
import { choose } from '../src/core/engine'

function make(pieces: Record<string, number>, extra: Partial<Position> = {}) {
  const board = Array<number>(64).fill(0)
  for (const [at, piece] of Object.entries(pieces)) board[square(at)] = piece
  return create({ board, turn: 'white', castle: 0, ep: -1, quiet: 0, ...extra })
}
const order = (from: string, to: string, mode: Order['mode'] = 'move'): Order => ({
  kind: 'order', mode, move: { from: square(from), to: square(to) },
})

describe('Synchro · round resolution', () => {
  it('sets off the ambush, then keeps the king alive when the heavier rook must stop at tick four', () => {
    const start = make({ a1: King, b3: Pawn, h8: -King, a8: -Rook })
    const privateMap = view(start, 'black'), black = order('a8', 'a1')
    const waiting = apply(start, order('b3', 'a4', 'ambush'), 'white')
    expect(view(waiting, 'black')).toEqual(privateMap)
    expect(revision(waiting, 'black', 2)).toBe(1)
    expect(choose(view(waiting, 'black'), 8, 77)).toEqual(choose(privateMap, 8, 77))
    expect(valid(JSON.parse(JSON.stringify(waiting)))).toBe(true)
    expect(() => apply(waiting, order('a1', 'a2'), 'white')).toThrow('invalid order')
    const done = apply(waiting, black, 'black'), log = done.history[0]
    expect(log.ticks).toHaveLength(4)
    expect(log.ticks[0].board[square('a4')]).toBe(Pawn)
    expect(log.ticks[0].board[square('a7')]).toBe(-Rook)
    expect(log.ticks[3].clashes).toEqual([{ at: square('a4'), pieces: [Pawn, -Rook], winner: 'black' }])
    expect(log.ticks[3].remaining.black).toEqual([])
    expect(done.position.board[square('a1')]).toBe(King)
    expect(done.position.board[square('a4')]).toBe(-Rook)
    expect(done.end).toBeNull()
    const dodge = apply(waiting, order('a8', 'b8'), 'black')
    expect(dodge.position.board[square('b3')]).toBe(Pawn)
  })

  it('removes two equal contenders and handles opposite directions over one edge', () => {
    const start = make({ a1: King, c4: Bishop, h8: -King, f6: -Knight })
    const tied = apply(apply(start, order('c4', 'd5'), 'white'), order('f6', 'd5'), 'black')
    expect(tied.position.board[square('d5')]).toBe(0)
    expect(tied.end?.reason).toBe('bare')
    const swapped = make({ h1: King, a5: Rook, a6: -King })
    const ahead = apply(apply(swapped, order('a6', 'a5'), 'black'), order('a5', 'a6'), 'white')
    expect(ahead.position.board[square('a6')]).toBe(Rook)
    expect(ahead.end).toEqual({ winner: 'white', reason: 'king' })
  })

  it('resolves both kings even when the first falls six ticks before the second', () => {
    const start = make({ a1: King, h7: Rook, a8: -Rook, h8: -King })
    const white = order('h7', 'h8'), black = order('a8', 'a1')
    const a = apply(apply(start, white, 'white'), black, 'black')
    const b = apply(apply(start, black, 'black'), white, 'white')
    expect(a.position).toEqual(b.position)
    expect(a.history).toEqual(b.history)
    expect(a.history[0].ticks[0].board).not.toContain(-King)
    expect(a.history[0].ticks[0].board).toContain(King)
    expect(a.history[0].ticks).toHaveLength(7)
    expect(a.end).toEqual({ winner: null, reason: 'both-kings' })
  })

  it('captures a stationary heavy piece normally and lets a target vacate', () => {
    const start = make({ a1: King, b3: Pawn, a4: -Queen, h8: -King })
    const captured = resolve(start.position, { white: order('b3', 'a4'), black: order('h8', 'g8') }, 1)
    expect(captured.next.board[square('a4')]).toBe(Pawn)
    const escaped = resolve(start.position, { white: order('b3', 'a4'), black: order('a4', 'b5') }, 1)
    expect(escaped.next.board[square('a4')]).toBe(Pawn)
    expect(escaped.next.board[square('b5')]).toBe(-Queen)
    expect(escaped.round.ticks[0].captures).toEqual([])
  })

  it('jumps both castle pieces on the first tick but rejects a threatened path', () => {
    const start = make({ e1: King, h1: Rook, h8: -King, a8: -Rook }, { castle: 1 })
    const castle = order('e1', 'g1')
    expect(orders(start.position, 'white')).toContainEqual(castle)
    const moved = resolve(start.position, { white: castle, black: order('a8', 'a4') }, 1)
    expect(moved.round.ticks[0].board[square('g1')]).toBe(King)
    expect(moved.round.ticks[0].board[square('f1')]).toBe(Rook)
    expect(moved.next.castle).toBe(0)
    const attacked = make({ e1: King, h1: Rook, h8: -King, f8: -Rook }, { castle: 1 })
    expect(orders(attacked.position, 'white')).not.toContainEqual(castle)
  })

  it('lets a side without a legal order wait automatically', () => {
    const start = make({ a8: King, a7: Pawn, b7: Pawn, b8: Pawn, c8: Pawn, h1: -King })
    expect(view(start, 'white').canOrder).toBe(false)
    const next = apply(start, order('h1', 'h2'), 'black')
    expect(next.round).toBe(1)
    expect(next.history[0].orders.white).toBeNull()
  })
})
