import { describe, expect, it } from 'vitest'
import { matchesSearchIdentity } from '@chess-2/engine-sdk'
import { King, Knight, Pawn, Rook, Queen, square } from '@chess-2/engine-sdk/geometry'
import {
  createAdapter, evaluate, handleSearch, presets, requestSearch, searchTwoFaced,
} from '../src/core/engine'
import { advance, create, moves, positionFrom } from '../src/core/rules'

describe('Two-Faced search', () => {
  it.each(['balanced', 'activity'] as const)('finds the dark-square knight underpromotion with %s evaluation', policy => {
    // At b8 only the new knight attacks h8. Kg6 covers g7 and h7.
    const state = create(positionFrom({ g6: King, b7: Pawn, h8: -King }))
    const result = searchTwoFaced(state, 10, { maxDepth: 1, timeLimitMs: Infinity, policy })
    expect(result.action).toEqual({ from: square('b7'), to: square('b8'), promotion: Knight })
    expect(advance(state, result.action!).end?.winner).toBe('white')
    expect(result.diagnostics.depth).toBe(1)
  })

  it('orders a knight jump by its actual file check on arrival', () => {
    const state = create(positionFrom({ e1: King, b1: Knight, c8: -King, d7: -Rook }))
    const adapter = createAdapter('balanced')
    const jumps = moves(state).filter(move => move.from === square('b1'))
    const ordered = [...adapter.orderActions!(state, jumps)].sort((a, b) => b.priority - a.priority)
    expect(ordered[0].action.to).toBe(square('c3'))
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
    const a = searchTwoFaced(state, 4, options)
    expect(a.action).not.toBeNull()
    expect(a.diagnostics.nodes).toBeLessThanOrEqual(80)
    expect(searchTwoFaced(state, 4, options)).toEqual(a)
    expect(() => searchTwoFaced(state, 0)).toThrow()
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

describe('Two-Faced worker contract', () => {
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
