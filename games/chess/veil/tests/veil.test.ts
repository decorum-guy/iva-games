import { describe, expect, it } from 'vitest'
import { Bishop, King, Knight, Pawn, Rook, square } from '@chess-2/engine-sdk/geometry'
import type { Position } from '@chess-2/engine-sdk/geometry'
import { actions, apply, areas, create, moves, revision, valid, view } from '../src/core/veil'
import { choose } from '../src/core/engine'

function make(pieces: Record<string, number>, extra: Partial<Position> = {}) {
  const board = Array<number>(64).fill(0)
  for (const [at, piece] of Object.entries(pieces)) board[square(at)] = piece
  return create({ board, turn: 'white', ep: -1, castle: 0, quiet: 0, ...extra }, false)
}
const scan = (state: ReturnType<typeof create>, center: string) => apply(state, { kind: 'scout', center: square(center) })
const move = (state: ReturnType<typeof create>, a: string, b: string) =>
  apply(state, { kind: 'move', move: { from: square(a), to: square(b) } })

describe('Veil · v1.1 rules book', () => {
  it('scouts one 3×3 sector before moving, with no observable change for the opponent', () => {
    const start = make({ a1: King, e2: Pawn, h8: -King, e4: -Knight })
    const before = view(start, 'black')
    expect(view(start, 'white').charges).toBe(2)
    expect(areas[square('a1')]).toHaveLength(4)
    expect(view(start, 'white').board[square('e4')]).toBeNull()
    const seen = scan(start, 'e4')
    const mine = view(seen, 'white')
    expect(mine.board[square('e4')]).toBe(-Knight)
    expect(mine.charges).toBe(1)
    expect(mine.turn).toBe('white')
    expect(moves(mine)).toContainEqual({ from: square('e2'), to: square('e3') })
    expect(moves(mine)).not.toContainEqual({ from: square('e2'), to: square('e4') })
    expect(view(seen, 'black')).toEqual(before)
    expect(revision(seen, 'black', 2)).toBe(revision(start, 'black', 1))
    expect(valid(JSON.parse(JSON.stringify(seen)))).toBe(true)
    expect(() => scan(seen, 'a1')).toThrow('illegal scout')
    const wait = move(seen, 'e2', 'e3')
    expect(view(wait, 'white').scout).toBe(square('e4'))
    const response = move(wait, 'h8', 'g8')
    expect(view(response, 'white').board[square('e4')]).toBeNull()
    expect(view(response, 'white').scout).toBeNull()
    expect(view(response, 'white').memory[square('e4')]).toEqual({ piece: -Knight, ply: 2 })
    expect(view(response, 'white').log.at(-1)).toEqual({ ply: 2, side: 'black' })
  })

  it('spends a hidden pawn attempt, preserving the double step only if it never leaves home', () => {
    const stop = move(make({ a1: King, e2: Pawn, e3: -Knight, h8: -King }), 'e2', 'e4')
    expect(stop.position.board[square('e2')]).toBe(Pawn)
    expect(view(stop, 'white').board[square('e3')]).toBeNull()
    expect(view(stop, 'white').log.at(-1)).toEqual({ ply: 1, side: 'white', from: square('e2'), to: square('e2'), attempted: square('e4') })
    const clear = move(stop, 'e3', 'f5')
    expect(moves(view(clear, 'white'))).toContainEqual({ from: square('e2'), to: square('e4') })
    const partial = move(make({ a1: King, e2: Pawn, h8: -King, e4: -Knight }), 'e2', 'e4')
    expect(partial.position.board[square('e3')]).toBe(Pawn)
    expect(partial.position.ep).toBe(-1)
    expect(view(partial, 'white').board[square('e4')]).toBeNull()
  })

  it('recharges after four actual moves, preserving progress across a scout', () => {
    let state = move(scan(make({ a1: King, h8: -King }), 'd4'), 'a1', 'a2')
    state = move(state, 'h8', 'h7')
    expect(view(state, 'white').progress).toBe(0)
    state = move(state, 'a2', 'a1')
    state = move(state, 'h7', 'h8')
    expect(view(state, 'white').progress).toBe(1)
    state = move(scan(state, 'd4'), 'a1', 'a2')
    state = move(state, 'h8', 'h7')
    expect(view(state, 'white').progress).toBe(1)
    for (let i = 0; i < 3; i++) {
      const row = i % 2 === 0
      state = move(state, row ? 'a2' : 'a1', row ? 'a1' : 'a2')
      state = move(state, row ? 'h7' : 'h8', row ? 'h8' : 'h7')
    }
    expect(view(state, 'white')).toMatchObject({ charges: 1, progress: 0 })
  })

  it('only offers en passant when source and destination were both observed', () => {
    const start = make({ a1: King, e5: Pawn, d7: -Pawn, h8: -King })
    const quiet = move(move(start, 'a1', 'a2'), 'd7', 'd5')
    expect(view(quiet, 'white').ep).toBe(-1)
    expect(actions(view(quiet, 'white'))).not.toContainEqual({ kind: 'move', move: { from: square('e5'), to: square('d6') } })
    const observed = move(move(scan(start, 'd6'), 'a1', 'a2'), 'd7', 'd5')
    expect(view(observed, 'white').scout).toBeNull()
    expect(view(observed, 'white').board[square('d5')]).toBeNull()
    expect(view(observed, 'white').ep).toBe(square('d6'))
    const captured = move(observed, 'e5', 'd6')
    expect(captured.position.board[square('d5')]).toBe(0)
    expect(view(captured, 'white').log.at(-1)?.loss?.at).toBe(square('d5'))
  })

  it('allows castling through attack, and capturing a king also wins on the last move', () => {
    const start = make({ e1: King, h1: Rook, a8: -King, b5: -Bishop }, { castle: 1 })
    const castle = move(start, 'e1', 'g1')
    expect(castle.position.board[square('g1')]).toBe(King)
    expect(castle.position.board[square('f1')]).toBe(Rook)
    const capture = make({ a1: King, g1: Rook, g7: -King, a7: -Rook })
    capture.ply = 239
    const end = move(capture, 'g1', 'g7')
    expect(end.ply).toBe(240)
    expect(end.end).toEqual({ winner: 'white', reason: 'king' })
  })

  it('keeps projected decisions stable for positions with the same observations', () => {
    const first = make({ a1: King, e2: Pawn, h8: -King, e3: -Bishop })
    const second = make({ a1: King, e2: Pawn, h8: -King, e3: -Knight, c7: -Pawn })
    expect(view(first, 'white')).toEqual(view(second, 'white'))
    for (const level of [1, 4, 10]) {
      expect(choose(view(first, 'white'), level, 1742)).toEqual(choose(view(second, 'white'), level, 1742))
    }
  })
})
