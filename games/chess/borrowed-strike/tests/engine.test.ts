import { describe, expect, it } from 'vitest'
import { matchesSearchIdentity } from '@chess-2/engine-sdk'
import { Bishop, King, Knight, Rook, Queen, square } from '@chess-2/engine-sdk/geometry'
import {
  createAdapter, evaluate, handleSearch, presets, requestSearch, searchBorrowedStrike,
} from '../src/core/engine'
import { advance, attackersTo, create, moves, positionFrom } from '../src/core/rules'

describe('Borrowed Strike search', () => {
  it.each(['balanced', 'activity'] as const)('takes a bishop along its own diagonal then checks by file with %s evaluation', policy => {
    const state = create(positionFrom({ g1: King, d4: Rook, f8: -King, f6: -Bishop }))
    const result = searchBorrowedStrike(state, 10, { maxDepth: 1, timeLimitMs: Infinity, policy })
    expect(result.action).toEqual({ from: square('d4'), to: square('f6') })
    const child = advance(state, result.action!)
    expect(child.log.at(-1)).toMatchObject({ borrowed: true, check: true })
    const otherTarget = create(positionFrom({ g1: King, d4: Rook, f8: -King, f6: -Knight }))
    expect(moves(otherTarget)).not.toContainEqual(result.action)
  })

  it.each(['balanced', 'activity'] as const)('rescues its checked king using the checking rook’s capture geometry with %s', policy => {
    const checkedState = create(positionFrom({ e1: King, a8: Knight, h7: -King, e8: -Rook }))
    const result = searchBorrowedStrike(checkedState, 10, { maxDepth: 2, timeLimitMs: Infinity, nodeLimit: 700, policy })
    expect(result.action).toEqual({ from: square('a8'), to: square('e8') })
    expect(advance(checkedState, result.action!).position.board[square('e8')]).toBe(Knight)
  })

  it('changes the recapture geometry when a knight replaces a queen on d7', () => {
    const state = create(positionFrom({ h1: King, b5: Knight, h8: -King, d7: -Queen, f8: -Rook }))
    const after = advance(state, { from: square('b5'), to: square('d7') })
    expect(searchBorrowedStrike(after, 10, { maxDepth: 1, timeLimitMs: Infinity }).action)
      .toEqual({ from: square('f8'), to: square('d7') })
    expect(attackersTo(after.position.board, square('d7'), King, 'black')).not.toContain(square('f8'))
    expect(attackersTo(after.position.board, square('d7'), Knight, 'black')).toContain(square('f8'))
  })

  it('changes the relative weight of activity and remains antisymmetric in both policies', () => {
    const state = create(positionFrom({ e1: King, e4: Queen, a8: -King, d7: -Rook }))
    for (const policy of ['balanced', 'activity'] as const) {
      expect(evaluate(state, 'white', policy)).toBe(-evaluate(state, 'black', policy))
    }
    expect(evaluate(state, 'white', 'activity')).not.toBe(evaluate(state, 'white', 'balanced'))
  })

  it('provides ten distinct search profiles and reproduces seeded choices with fixed node budgets', () => {
    const state = create()
    expect(presets.map(preset => preset.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(new Set(presets.map(preset => preset.temperature)).size).toBe(10)
    expect(presets.slice(1).every((p, index) => p.maxNodes > presets[index].maxNodes)).toBe(true)
    const options = { seed: 1264, nodeLimit: 80, timeLimitMs: Infinity, now: () => 0 }
    const a = searchBorrowedStrike(state, 4, options)
    expect(a.action).not.toBeNull()
    expect(a.diagnostics.nodes).toBeLessThanOrEqual(80)
    expect(searchBorrowedStrike(state, 4, options)).toEqual(a)
    expect(() => searchBorrowedStrike(state, 0)).toThrow()
  })

  it('separates the position clock, castling rights and immutable repetition history', () => {
    const adapter = createAdapter('balanced')
    const state = create()
    const original = adapter.cacheIdentity(state)
    for (const patch of [{ quiet: 99 }, { castle: 7 }, { turn: 'black' as const }]) {
      expect(adapter.cacheIdentity({ ...state, position: { ...state.position, ...patch } }).position)
        .not.toBe(original.position)
    }
    expect(adapter.cacheIdentity({ ...state, repetition: { ...state.repetition, other: 2 } }).history)
      .not.toBe(original.history)
  })
})

describe('Borrowed Strike worker contract', () => {
  const identity = { requestId: 'search-1', gameId: 'match-1', gameRevision: 0, sessionGeneration: 1, presetId: 1 }
  const state = create()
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
