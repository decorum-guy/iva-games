import { describe, expect, it } from 'vitest'
import { matchesSearchIdentity } from '@chess-2/engine-sdk'
import { Bishop, King, Knight, Pawn, Rook, Queen, square } from '@chess-2/engine-sdk/geometry'
import {
  createAdapter, evaluate, handleSearch, presets, requestSearch, searchDoubles,
} from '../src/core/engine'
import { advance, create, moves, positionFrom } from '../src/core/rules'

describe('Doubles search', () => {
  it.each(['balanced', 'activity'] as const)('rejects taking the insured pawn under %s', policy => {
    const pos = positionFrom({ g1: King, d1: Queen, a4: Pawn, e8: -King, h5: -Queen, c6: -Bishop, a6: -Pawn },
      'black', 0, [['a4', 'h5'], ['d1', 'a6']])
    const state = create(pos)
    const capture = { from: square('c6'), to: square('a4') }
    const quiet = { from: square('a6'), to: square('a5') }
    expect(moves(state)).toContainEqual(capture)
    const [costly, block] = createAdapter(policy).orderActions!(state, [capture, quiet])
    expect(costly.priority).toBeLessThan(block.priority)
    const before = structuredClone(state)
    const pick = searchDoubles(state, 10, { maxDepth: 2, timeLimitMs: Infinity, nodeLimit: 700, policy }).action
    expect(pick).not.toEqual(capture)
    expect(state).toEqual(before)
  })

  it.each(['balanced', 'activity'] as const)('removes its own bishop to force a rook mate with %s evaluation', policy => {
    const state = create(positionFrom({ g1: King, e1: Rook, e3: Bishop, c3: Knight,
      e8: -King, d5: -Knight, d7: -Pawn, f7: -Pawn, d8: -Rook, f8: -Rook }, 'white', 0, [['e3', 'd5']]))
    const result = searchDoubles(state, 10, { maxDepth: 1, timeLimitMs: Infinity, policy })
    expect(result.action).toEqual({ from: square('c3'), to: square('d5') })
    expect(advance(state, result.action!).end).toEqual({ winner: 'white', reason: 'checkmate' })
  })

  it('counts the paired attacker only once in a mutual capture and respects a terminal draw', () => {
    const state = create(positionFrom({ g1: King, b7: Pawn, h8: -King, a8: -Rook }, 'white', 0, [['b7', 'a8']]))
    const mutual = { from: square('b7'), to: square('a8') }
    const [ranked] = createAdapter('balanced').orderActions!(state, [mutual])
    expect(ranked.priority).toBeGreaterThan(750)
    const next = advance(state, mutual)
    expect(next.position.board[square('a8')]).toBe(0)
    expect(searchDoubles(next, 7).action).toBeNull()
  })

  it('changes the relative weight of activity and remains antisymmetric in both policies', () => {
    const state = create(positionFrom({ e1: King, e4: Queen, a8: -King, d7: -Rook }))
    for (const policy of ['balanced', 'activity'] as const) {
      expect(evaluate(state, 'white', policy)).toBe(-evaluate(state, 'black', policy))
    }
    expect(evaluate(state, 'white', 'activity')).not.toBe(evaluate(state, 'white', 'balanced'))
  })

  it('provides ten distinct search profiles and reproduces seeded choices with fixed node budgets', () => {
    const state = create(1234)
    expect(presets.map(preset => preset.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(new Set(presets.map(preset => preset.temperature)).size).toBe(10)
    expect(presets.slice(1).every((p, index) => p.maxNodes > presets[index].maxNodes)).toBe(true)
    const options = { seed: 1264, nodeLimit: 80, timeLimitMs: Infinity, now: () => 0 }
    const a = searchDoubles(state, 4, options)
    expect(a.action).not.toBeNull()
    expect(a.diagnostics.nodes).toBeLessThanOrEqual(80)
    expect(searchDoubles(state, 4, options)).toEqual(a)
    expect(() => searchDoubles(state, 0)).toThrow()
  })

  it('separates the position clock, castling rights and immutable repetition history', () => {
    const adapter = createAdapter('balanced')
    const state = create(1234)
    const original = adapter.cacheIdentity(state)
    for (const patch of [{ quiet: 99 }, { castle: 7 }, { turn: 'black' as const }]) {
      expect(adapter.cacheIdentity({ ...state, position: { ...state.position, ...patch } }).position)
        .not.toBe(original.position)
    }
    const changedDeal = create(4321)
    expect(changedDeal.position.board).toEqual(state.position.board)
    expect(adapter.cacheIdentity(changedDeal).position).not.toEqual(original.position)
    expect(adapter.cacheIdentity({ ...state, repetition: { ...state.repetition, other: 2 } }).history)
      .not.toBe(original.history)
  })
})

describe('Doubles worker contract', () => {
  const identity = { requestId: 'search-1', gameId: 'match-1', gameRevision: 0, sessionGeneration: 1, presetId: 1 }
  const state = create(1234)
  const request = requestSearch(state, identity)

  it('returns a legal command and preserves the identity needed to discard stale results', () => {
    const reply = handleSearch(request)
    expect(reply?.type).toBe('result')
    if (reply?.type !== 'result') throw new Error('Missing search result')
    expect(moves(state)).toContainEqual(reply.command)
    expect(matchesSearchIdentity(request, reply)).toBe(true)
    for (const changed of [{ gameId: 'other' }, { gameRevision: 1 }, { sessionGeneration: 2 }]) {
      expect(matchesSearchIdentity({ ...request, ...changed }, reply)).toBe(false)
    }
  })

  it.each([
    { publicState: {} }, { publicState: { ...state, version: 'obsolete' } },
    { rulesVersion: 'obsolete' }, { engineVersion: 'obsolete' }, { presetVersion: 'obsolete' },
    { gameId: '' }, { gameRevision: -1 }, { sessionGeneration: -1 }, { presetId: 11 },
  ])('rejects invalid snapshots and identities', patch => {
    expect(handleSearch({ ...request, ...patch })).toMatchObject({ type: 'error', code: 'invalid-request' })
  })
})
