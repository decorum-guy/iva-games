import { describe, expect, it } from 'vitest'
import { Pawn, Queen, Rook, square } from '@chess-2/engine-sdk/geometry'
import {
  Envoy, REFILL_ROUNDS, accepts, apply, create, createMatch, currentMatchRules, deportationOpen, enteredReserve, gateControlled,
  moveCost, moves, openGates, pendingPermit, permitPrice, positionFrom, positionKey, profileOf,
  reserveOpen, valid,
} from '../src/core/rules'
import type { PassageMove, State } from '../src/core/rules'
import { choose } from '../src/core/engine'

const step = (from: string, to: string, priorityEntry?: true): PassageMove =>
  ({ from: square(from), to: square(to), ...(priorityEntry ? { priorityEntry } : {}) })
const play = (state: State, move: PassageMove) => apply(state, { kind: 'move', move }, state.position.turn)
const jump = step('g6', 'g8', true)
const walk = step('g7', 'g8', true)
const base = { g7: Envoy, h6: -Rook, a8: -Envoy, a7: -Pawn }

describe('Diplomat rules profiles', () => {
  it('keeps saved original games readable with exactly the original options', () => {
    const standard = create()
    expect(valid(JSON.parse(JSON.stringify(standard)))).toBe(true)
    expect(standard.version).toBe('right-of-passage@1')
    expect(profileOf(standard)).toBe('standard')
    expect(standard.variant).toBeUndefined()
    const old = create(positionFrom(base), { ply: 20, passes: { white: 2, black: 2 } })
    expect(moves(old)).not.toContainEqual(walk)
    expect(play(old, walk)).toBe(old)
    expect(valid({ ...old, variant: { profile: 'permit', pending: null } })).toBe(false)
  })

  it('charges only a committed permit and wins under one attack after the reply', () => {
    const state = create(positionFrom(base), { profile: 'permit', ply: 20, passes: { white: 2, black: 2 } })
    expect(state.version).toBe('right-of-passage@2')
    expect(moves(state)).toContainEqual(walk)
    expect(moves(state)).toContainEqual(step('g7', 'g8'))
    expect(play(state, step('g7', 'f7', true))).toBe(state)
    const arrived = play(state, walk)
    expect(arrived.passes.white).toBe(0)
    expect(arrived.variant).toEqual({ profile: 'permit', pending: 'white' })
    expect(arrived.end).toBeNull()
    expect(valid(JSON.parse(JSON.stringify(arrived)))).toBe(true)
    expect(accepts(arrived, { kind: 'move', move: walk }, 'white')).toBe(false)
    const checked = play(arrived, step('h6', 'h8'))
    expect(checked.end).toEqual({ reason: 'permit-exit', winner: 'white' })
    expect(checked.variant).toEqual({ profile: 'permit', pending: null })
    expect(valid(checked)).toBe(true)
    const unused = play(play(state, step('g7', 'g8')), step('h6', 'h8'))
    expect(unused.end).toBeNull()
    expect(unused.passes.white).toBe(2)
  })

  it('lets a second attacker stop the permit, which expires after that response', () => {
    const state = create(positionFrom({ ...base, d8: -Rook }), {
      profile: 'permit', ply: 20, passes: { white: 2, black: 2 },
    })
    const arrived = play(state, walk)
    const stopped = play(arrived, step('h6', 'h8'))
    expect(stopped.end).toBeNull()
    expect(stopped.variant).toEqual({ profile: 'permit', pending: null })
    const left = play(stopped, step('g8', 'g7'))
    const oneRemaining = play(left, step('h8', 'h7'))
    expect(play(oneRemaining, walk)).toBe(oneRemaining)
    expect(valid(oneRemaining)).toBe(true)
  })

  it('adds the jump to the permit cost and never borrows the forthcoming refill', () => {
    const state = create(positionFrom({ g6: Envoy, g7: -Pawn, e8: -Envoy, h6: -Rook }), {
      profile: 'permit', ply: 20, passes: { white: 2, black: 1 },
    })
    expect(moveCost(state, jump)).toBe(3)
    expect(moves(state)).not.toContainEqual(jump)
    expect(moves(state)).toContainEqual(step('g6', 'g8'))
    const position = positionFrom({ g3: -Envoy, g2: Pawn, e1: Envoy, h3: Rook }, 'black')
    const before = create(position, { profile: 'permit', ply: 59, passes: { white: 0, black: 3 } })
    const moved = play(before, step('g3', 'g1', true))
    expect(moved.ply).toBe(60)
    expect(moved.passes).toEqual({ white: 1, black: 1 })
    expect(moved.history[0]).toMatchObject({ pass: true, refill: true })
    expect(moved.end).toBeNull()
    expect(play(moved, step('h3', 'h1')).end).toEqual({ reason: 'permit-exit', winner: 'black' })
  })

  it('opens the reserve exits after Black’s twentieth turn and requires a fresh entry', () => {
    const state = create(positionFrom({ c7: Envoy, e4: -Envoy, h7: -Pawn }), {
      profile: 'reserve', ply: 38,
    })
    expect(openGates(state, 'white').map(at => at)).not.toContain(square('d7'))
    const early = play(state, step('c7', 'd7'))
    const opened = play(early, step('h7', 'h6'))
    expect(reserveOpen(opened)).toBe(true)
    expect(openGates(opened, 'white')).toContain(square('d7'))
    expect(openGates(opened, 'black')).toContain(square('d2'))
    expect(enteredReserve(opened, 'white')).toBe(false)
    expect(opened.end).toBeNull()
    expect(opened.passes).toEqual({ white: 2, black: 2 })
    expect(play(opened, walk)).toBe(opened)

    const withdraw = play(opened, step('d7', 'c7'))
    const reply = play(withdraw, step('h6', 'h5'))
    const arrival = play(reply, step('c7', 'd7'))
    expect(enteredReserve(arrival, 'white')).toBe(true)
    expect(arrival.end).toBeNull()
    const end = play(arrival, step('h5', 'h4'))
    expect(end.end).toEqual({ reason: 'reserve-exit', winner: 'white' })
    expect(valid(end)).toBe(true)
    expect(positionKey(arrival)).not.toBe(positionKey({ ...arrival, variant: undefined }))
  })

  it('counts normal attacks at a reserve exit and uses the same rule for Black', () => {
    const position = positionFrom({ c2: -Envoy, e5: Envoy, h3: Rook, h2: Pawn }, 'black')
    let state = create(position, { profile: 'reserve', ply: 41 })
    state = play(state, step('c2', 'd2'))
    expect(state.end).toBeNull()
    const covered = play(state, step('h3', 'd3'))
    expect(covered.end).toBeNull()
    const win = play(state, step('e5', 'e6'))
    expect(win.end).toEqual({ reason: 'reserve-exit', winner: 'black' })
  })

  it('preserves profile state and a paid action in engine search', () => {
    const permit = create(positionFrom({ ...base, h6: -Rook }), {
      profile: 'permit', ply: 20, passes: { white: 2, black: 2 },
    })
    expect(choose(permit, 10, 123)).toEqual({ kind: 'move', move: walk })
    const reserve = create(positionFrom({ c7: Envoy, e4: -Envoy, b6: -Rook, h7: -Pawn }), {
      profile: 'reserve', ply: 40,
    })
    expect(choose(reserve, 10, 456)).toEqual({ kind: 'move', move: step('c7', 'd7') })
  })
})

describe('The base permit', () => {
  it.each([3, 4] as const)('pins price %d and pays for one response under the base rules', price => {
    const firstPossiblePly = (price - 1) * 2 * REFILL_ROUNDS
    const before = create(positionFrom(base, 'black'), {
      permitCost: price, ply: firstPossiblePly - 1, passes: { white: price - 1, black: price - 1 },
    })
    const ready = play(before, step('a7', 'a6'))
    expect(ready.passes).toEqual({ white: price, black: price })
    expect(profileOf(ready)).toBe('standard')
    expect(permitPrice(ready)).toBe(price)
    expect(createMatch('standard', ready).variant).toEqual({ profile: 'standard', permitCost: price, pending: null })
    expect(moves(ready)).toContainEqual(walk)
    expect(moveCost(ready, walk)).toBe(price)

    const arrived = play(ready, walk)
    expect(arrived.end).toBeNull()
    expect(arrived.passes.white).toBe(0)
    expect(pendingPermit(arrived)).toBe('white')
    expect(valid(JSON.parse(JSON.stringify(arrived)))).toBe(true)
    expect(play(arrived, step('h6', 'h8')).end).toEqual({ winner: 'white', reason: 'permit-exit' })
    expect(play(play(ready, step('g7', 'g8')), step('h6', 'h8')).end).toBeNull()

    const guarded = create(positionFrom({ ...base, d8: -Queen }), {
      permitCost: price, ply: firstPossiblePly, passes: { white: price, black: price },
    })
    const stopped = play(play(guarded, walk), step('h6', 'h8'))
    expect(stopped.end).toBeNull()
    expect(pendingPermit(stopped)).toBeNull()
    expect(valid(stopped)).toBe(true)
  })

  it.each([3, 4] as const)('requires %d passes plus the jump before the refill', price => {
    const position = positionFrom({ g3: -Envoy, g2: Pawn, e1: Envoy, h3: Rook }, 'black')
    const funds = create(position, {
      permitCost: price, ply: price * 2 * REFILL_ROUNDS - 1, passes: { white: 0, black: price },
    })
    const long = step('g3', 'g1', true)
    expect(moves(funds)).not.toContainEqual(long)
    expect(play(funds, long)).toBe(funds)
    const ready = create(position, {
      permitCost: price, ply: (price + 1) * 2 * REFILL_ROUNDS - 1, passes: { white: 0, black: price + 1 },
    })
    const paid = play(ready, long)
    expect(moveCost(ready, long)).toBe(price + 1)
    expect(paid.passes).toEqual({ white: 1, black: 1 })
    expect(valid(paid)).toBe(true)
    expect(play(paid, step('h3', 'h1')).end).toEqual({ winner: 'black', reason: 'permit-exit' })
  })

  it('resumes and restarts a v3 standard match under its recorded rules', () => {
    const previous = create(undefined, { rules: currentMatchRules })
    expect(valid(previous)).toBe(true)
    expect(createMatch('standard', previous)).toEqual(previous)
    expect(permitPrice(previous)).toBeUndefined()
  })
})

describe('Diplomatic immunity and deportation', () => {
  it('starts the new game with opposing queens, keeps the old rules pinned, and permits queen promotion', () => {
    const fresh = createMatch()
    expect(fresh.version).toBe('right-of-passage@4')
    expect(fresh.position.board[square('d1')]).toBe(Queen)
    expect(fresh.position.board[square('d8')]).toBe(-Queen)
    expect(valid(fresh)).toBe(true)
    expect(createMatch('permit', create(undefined, { profile: 'permit' })).version).toBe('right-of-passage@2')
    expect(createMatch('standard', create()).position.board[square('d1')]).toBe(0)
    const position = positionFrom({ a1: Envoy, h8: -Envoy, a7: Pawn, d8: -Queen })
    expect(gateControlled(position, square('b8'), 'black')).toBe(true)
    expect(gateControlled(position, square('g8'), 'black')).toBe(true)
    const promoted = play(create(position, { rules: currentMatchRules }), { ...step('a7', 'a8'), promotion: Queen })
    expect(promoted.position.board[square('a8')]).toBe(Queen)
    expect(valid(promoted)).toBe(true)
  })

  it.each([20, 40] as const)('opens at ply %d and can first be paid after the fortieth pair', unlock => {
    const rules = { ...currentMatchRules, deportationAfter: unlock }
    const position = positionFrom({ g7: Envoy, g8: -Rook, a8: -Envoy, a7: -Pawn }, 'black')
    const paid = { ...step('g7', 'g8'), deportation: true } as const
    expect(deportationOpen({ rules, ply: unlock - 1 })).toBe(false)
    expect(deportationOpen({ rules, ply: unlock })).toBe(true)
    const justBefore = create(position, { rules, ply: 79, passes: { white: 4, black: 4 } })
    expect(moves(justBefore).every(move => !move.deportation)).toBe(true)
    const ready = play(justBefore, step('a7', 'a6'))
    expect(ready.passes).toEqual({ white: 5, black: 5 })
    expect(moveCost(ready, paid)).toBe(5)
    expect(play(ready, step('g7', 'g8'))).toBe(ready)
    const removed = play(ready, paid)
    expect(removed.end).toBeNull()
    expect(removed.passes).toEqual({ white: 0, black: 5 })
    expect(removed.position.board[square('g8')]).toBe(Envoy)
    expect(removed.position.quiet).toBe(0)
    expect(removed.history.at(-1)).toMatchObject({ move: paid, captured: -Rook, pass: false })
    expect(valid(JSON.parse(JSON.stringify(removed)))).toBe(true)
    expect(play(removed, step('a6', 'a5')).end).toEqual({ winner: 'white', reason: 'gate' })
    expect(choose(ready, 10, 123)).toEqual({ kind: 'move', move: paid })
  })

  it('only removes a neighbouring enemy piece and keeps the normal reply and immunity', () => {
    const position = positionFrom({ g2: -Envoy, g1: Rook, f2: Envoy, h2: -Pawn, e1: Queen }, 'black')
    const ready = create(position, { profile: 'permit', rules: currentMatchRules, ply: 99, passes: { white: 5, black: 5 } })
    const paid = { ...step('g2', 'g1'), deportation: true } as const
    expect(play(ready, { ...paid, priorityEntry: true })).toBe(ready)
    for (const to of ['f2', 'h2', 'e1', 'h3']) {
      expect(play(ready, { ...step('g2', to), deportation: true })).toBe(ready)
    }
    const next = play(ready, paid)
    expect(next.passes).toEqual({ white: 6, black: 1 })
    expect(next.end).toBeNull()
    expect(next.variant).toEqual({ profile: 'permit', pending: null })
    expect(moves(next)).not.toContainEqual(step('e1', 'g1'))
    const reply = play(next, step('e1', 'f1'))
    expect(reply.end).toBeNull()
    expect(gateControlled(reply.position, square('g1'), 'white')).toBe(true)
    expect(play(next, step('e1', 'e2')).end).toEqual({ winner: 'black', reason: 'gate' })
  })
})
