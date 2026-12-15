import { describe, expect, it } from 'vitest'
import { Bishop, Knight, Pawn, Rook, Queen, square } from '@chess-2/engine-sdk/geometry'
import type { Move } from '@chess-2/engine-sdk/geometry'
import {
  Envoy, accepts, apply, completedRefillRounds, create, gateControlled, gates, moves, positionFrom, positionKey, valid,
} from '../src/core/rules'
import type { State } from '../src/core/rules'
import { choose } from '../src/core/engine'
import { exercises, lessonState } from '../src/ui/lesson'

function walk(from: string, to: string, promotion?: number): Move {
  return { from: square(from), to: square(to), ...(promotion === undefined ? {} : { promotion }) }
}
const play = (state: State, from: string, to: string, promotion?: number) =>
  apply(state, { kind: 'move', move: walk(from, to, promotion) }, state.position.turn)
const pieceAt = (state: State, at: string) => state.position.board[square(at)]

describe('Diplomat', () => {
  it('starts on a normal board with two envoys, no queens and both exit pairs', () => {
    const state = create()
    expect(state.position.board.filter(p => p > 0)).toHaveLength(15)
    expect(state.position.board.filter(p => p < 0)).toHaveLength(15)
    expect(pieceAt(state, 'd1')).toBe(0)
    expect(pieceAt(state, 'd8')).toBe(0)
    expect(pieceAt(state, 'e1')).toBe(Envoy)
    expect(pieceAt(state, 'e8')).toBe(-Envoy)
    expect(gates.white).toEqual(['b8', 'g8'].map(square))
    expect(gates.black).toEqual(['b1', 'g1'].map(square))
    expect(state.passes).toEqual({ white: 1, black: 1 })
    expect(valid(JSON.parse(JSON.stringify(state)))).toBe(true)
  })

  it('allows adjacency and entry under attack, with both envoys immune and blocking lines', () => {
    const state = create(positionFrom({ c5: Envoy, d6: -Envoy, a5: Rook, e6: -Rook }))
    expect(moves(state)).toContainEqual(walk('c5', 'c6'))
    expect(moves(state)).not.toContainEqual(walk('c5', 'd6'))
    expect(moves(state)).not.toContainEqual(walk('a5', 'd5'))
    expect(gateControlled(state.position, square('d6'), 'black')).toBe(true)
    expect(gateControlled(state.position, square('c6'), 'black')).toBe(false)
    expect(gateControlled(create(positionFrom({ c5: Envoy, d6: -Envoy })).position, square('c5'), 'black')).toBe(false)
    const underAttack = create(positionFrom({ d4: Envoy, h8: -Envoy, a5: -Rook, a4: Rook }))
    expect(moves(underAttack)).toContainEqual(walk('d4', 'd5'))
    expect(moves(underAttack)).not.toContainEqual(walk('a4', 'e4'))
    const cannotTake = create(positionFrom({ e1: Envoy, e7: -Envoy, a7: Rook, d6: Pawn, h1: Rook }))
    expect(moves(cannotTake)).not.toContainEqual(walk('a7', 'e7'))
    expect(moves(cannotTake)).not.toContainEqual(walk('d6', 'e7'))
    expect(moves(cannotTake)).not.toContainEqual(walk('e1', 'g1'))
  })

  it('jumps only over one enemy ordinary piece and leaves it and the rook in place', () => {
    const state = create(positionFrom({
      c4: Envoy, c5: -Envoy, d4: -Bishop, b4: Knight, d5: -Pawn, h4: Rook,
    }))
    expect(moves(state)).toContainEqual(walk('c4', 'e4'))
    for (const to of ['a4', 'c6', 'c2', 'e6', 'd4']) expect(moves(state)).not.toContainEqual(walk('c4', to))
    const jumped = play(state, 'c4', 'e4')
    expect(pieceAt(jumped, 'e4')).toBe(Envoy)
    expect(pieceAt(jumped, 'd4')).toBe(-Bishop)
    expect(pieceAt(jumped, 'h4')).toBe(Rook)
    expect(jumped.position.quiet).toBe(1)
    expect(jumped.history[0]).toMatchObject({ pass: true, captured: 0 })
    expect(jumped.passes).toEqual({ white: 0, black: 1 })
    expect(play(state, 'c4', 'c6')).toBe(state)
    expect(apply(jumped, { kind: 'move', move: walk('c4', 'e4') }, 'white')).toBe(jumped)
    expect(moves(create(state.position, { passes: { white: 0, black: 1 } }))).not.toContainEqual(walk('c4', 'e4'))
    expect(moves(create(positionFrom({ c4: Envoy, b8: -Envoy, d4: -Rook, e4: Pawn })))).not.toContainEqual(walk('c4', 'e4'))
  })

  it('refills both supplies after Black completes a tenth pair, including a pass on that turn', () => {
    const position = positionFrom({ e4: -Envoy, b3: Envoy, e3: Pawn, h7: -Pawn }, 'black')
    const ninthPair = create(position, { ply: 19, passes: { white: 0, black: 1 } })
    expect(completedRefillRounds(ninthPair.ply)).toBe(9)
    const jumped = play(ninthPair, 'e4', 'e2')
    expect(jumped.ply).toBe(20)
    expect(jumped.passes).toEqual({ white: 1, black: 1 })
    expect(jumped.history[0]).toMatchObject({ pass: true, refill: true })
    expect(completedRefillRounds(jumped.ply)).toBe(0)
    expect(valid(jumped)).toBe(true)
    const noPass = create(position, { ply: 19, passes: { white: 1, black: 0 } })
    expect(play(noPass, 'e4', 'e2')).toBe(noPass)
    const onTurnTen = create(positionFrom({ b3: Envoy, e4: -Envoy }), { ply: 18 })
    const afterWhite = play(onTurnTen, 'b3', 'b4')
    expect(afterWhite.passes).toEqual({ white: 1, black: 1 })
    expect(play(afterWhite, 'e4', 'e5').passes).toEqual({ white: 2, black: 2 })
    expect(play(create(position, { ply: 39, passes: { white: 2, black: 2 } }), 'e4', 'd4').passes)
      .toEqual({ white: 3, black: 3 })
  })

  it('waits for the reply, stops a contested exit and wins when the attack is lifted', () => {
    const state = exercises[0].start()
    const arrived = play(state, 'g6', 'g8')
    expect(arrived.end).toBeNull()
    expect(gateControlled(arrived.position, square('g8'), 'black')).toBe(false)
    const covered = play(arrived, 'h6', 'h8')
    expect(covered.end).toBeNull()
    expect(gateControlled(covered.position, square('g8'), 'black')).toBe(true)
    const safeReply = play(arrived, 'e8', 'e7')
    expect(safeReply.end).toEqual({ winner: 'white', reason: 'gate' })
    expect(moves(safeReply)).toEqual([])
    const disputed = create(positionFrom({ f6: Envoy, b1: -Envoy, a1: Rook }))
    expect(disputed.end).toBeNull()
    expect(play(disputed, 'a1', 'a2').end).toEqual({ winner: 'black', reason: 'gate' })
    expect(play(disputed, 'a1', 'a2').position.turn).toBe('black')
  })

  it('uses pawn and knight attacks, and prioritizes a safe exit over the quiet draw', () => {
    const position = positionFrom({ e5: Envoy, e3: -Envoy, g2: Pawn, a7: -Pawn, d2: -Knight })
    expect(gateControlled(position, square('b6'), 'black')).toBe(true)
    expect(gateControlled(position, square('a6'), 'black')).toBe(false)
    expect(gateControlled(position, square('f3'), 'white')).toBe(true)
    expect(gateControlled(position, square('b1'), 'black')).toBe(true)
    const lastQuiet = create({ ...positionFrom({ g8: Envoy, h6: -Envoy }, 'black'), quiet: 99 })
    expect(play(lastQuiet, 'h6', 'h5').end).toEqual({ winner: 'white', reason: 'gate' })
  })

  it('uses normal pawn capture, en passant and exactly three promotions', () => {
    let state = create(positionFrom({ a1: Envoy, h8: -Envoy, e5: Pawn, d7: -Pawn, f7: Pawn }, 'black'))
    state = play(state, 'd7', 'd5')
    expect(moves(state)).toContainEqual(walk('e5', 'd6'))
    const enPassant = play(state, 'e5', 'd6')
    expect(pieceAt(enPassant, 'd5')).toBe(0)
    expect(pieceAt(enPassant, 'd6')).toBe(Pawn)
    expect(enPassant.history.at(-1)?.captured).toBe(-Pawn)
    expect(enPassant.position.quiet).toBe(0)
    expect(play(state, 'f7', 'f8', Queen)).toBe(state)
    expect(moves(state).filter(move => move.from === square('f7'))).toEqual(
      [Rook, Bishop, Knight].map(kind => walk('f7', 'f8', kind)),
    )
    expect(pieceAt(play(state, 'f7', 'f8', Knight), 'f8')).toBe(Knight)
  })

  it('counts completed quiet turns while supplies accumulate and two envoys can still play', () => {
    const position = positionFrom({ e1: Envoy, e8: -Envoy })
    let state = create(position)
    expect(state.end).toBeNull()
    for (let cycle = 0; cycle < 25; cycle++) {
      state = play(play(play(play(state, 'e1', 'e2'), 'e8', 'e7'), 'e2', 'e1'), 'e7', 'e8')
      expect(valid(state)).toBe(true)
    }
    expect(state.ply).toBe(100)
    expect(state.passes).toEqual({ white: 6, black: 6 })
    expect(state.end).toEqual({ winner: null, reason: 'quiet' })
  })

  it('separates repetition by supply, phase and actual en passant rights', () => {
    const start = create(positionFrom({ e1: Envoy, e8: -Envoy }))
    const similar = play(play(play(play(start, 'e1', 'e2'), 'e8', 'e7'), 'e2', 'e1'), 'e7', 'e8')
    expect(positionKey(start)).not.toBe(positionKey(similar))
    expect(positionKey({ ...start, passes: { white: 0, black: 1 } })).not.toBe(positionKey(start))
    const ep = play(create(positionFrom({ a1: Envoy, h8: -Envoy, e5: Pawn, d7: -Pawn }, 'black')), 'd7', 'd5')
    expect(positionKey(ep)).not.toBe(positionKey({ ...ep, position: { ...ep.position, ep: -1 } }))
    const dormant = play(create(positionFrom({ a1: Envoy, h8: -Envoy, f5: Pawn, d7: -Pawn }, 'black')), 'd7', 'd5')
    expect(positionKey(dormant)).toBe(positionKey({ ...dormant, position: { ...dormant.position, ep: -1 } }))
    const endingKey = positionKey(play(similar, 'e1', 'e2'))
    expect(play({ ...similar, repetition: { ...similar.repetition, [endingKey]: 2 } }, 'e1', 'e2').end)
      .toEqual({ winner: null, reason: 'repetition' })
  })

  it('adjudicates a blocked envoy, validates stored stock and rejects wrong actors', () => {
    const trapped = create(positionFrom({ a1: Envoy, a2: -Pawn, b1: -Envoy, b2: -Rook, a3: -Rook }))
    expect(trapped.end).toEqual({ winner: null, reason: 'stalemate' })
    const state = create()
    expect(accepts(state, { kind: 'move', move: walk('e2', 'e4') }, 'black')).toBe(false)
    expect(accepts(state, { kind: 'move', move: walk('e2', 'e4'), actor: 'black' }, 'white')).toBe(false)
    expect(accepts(state, { kind: 'move', move: { ...walk('e2', 'e4'), pass: true } }, 'white')).toBe(false)
    expect(accepts(state, { kind: 'move', move: { from: '12', to: square('e4') } }, 'white')).toBe(false)
    expect(valid({ ...state, passes: { white: -1, black: 1 } })).toBe(false)
    expect(valid({ ...state, ply: 1 })).toBe(false)
    const offer = apply(state, { kind: 'offer-draw' }, 'white')
    expect(accepts(offer, { kind: 'accept-draw' }, 'white')).toBe(false)
    expect(apply(offer, { kind: 'accept-draw' }, 'black').end).toEqual({ winner: null, reason: 'agreement' })
  })

  it('runs every taught move and reply through the normal game rules', () => {
    for (const [index, exercise] of exercises.entries()) {
      const initial = lessonState({ index, phase: 'move' })
      for (const [answer, move] of exercise.answers.entries()) {
        expect(moves(initial)).toContainEqual(move)
        if (exercise.reply) expect(moves(lessonState({ index, phase: 'reply', answer }))).toContainEqual(exercise.reply)
        expect(valid(lessonState({ index, phase: 'done', answer }))).toBe(true)
      }
    }
    const defence = lessonState({ index: 1, phase: 'done', answer: 1 })
    expect(defence.position.board[square('b3')]).toBe(Rook)
    expect(gateControlled(defence.position, square('b1'), 'white')).toBe(true)
    const finish = lessonState({ index: 3, phase: 'done' })
    expect(finish.end).toEqual({ winner: 'white', reason: 'gate' })
  })

  it('the engine blocks an imminent exit and never submits a classic-king move', () => {
    const state = exercises[1].start()
    const command = choose(state, 10, 7)
    expect(command?.kind).toBe('move')
    const after = apply(state, command!, 'white')
    expect(after).not.toBe(state)
    expect(after.end).toBeNull()
    expect(gateControlled(after.position, square('b1'), 'white')).toBe(true)
  })
})

it('compares both permit rates with the free step and an uncontested exit', () => {
  const ordinary = lessonState({index:4,phase:'done'})
  const discount = lessonState({index:4,phase:'done',cheap:true})
  const noPermit = lessonState({index:4,phase:'done',answer:1})
  expect(discount.position.board).toEqual(ordinary.position.board)
  expect(noPermit.position.board).toEqual(ordinary.position.board)
  expect([ordinary,discount,noPermit].map(s=>s.passes.white)).toEqual([0,1,3])
  expect([ordinary,discount,noPermit].map(s=>s.end?.reason)).toEqual(['permit-exit','permit-exit',undefined])
  expect(lessonState({index:0,phase:'quiet'}).end?.reason).toBe('gate')
})
