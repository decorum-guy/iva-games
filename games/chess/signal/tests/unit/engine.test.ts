import { expect, it } from 'vitest'
import { createGame, legalMoves, moveKey } from '../../src/core'
import { presets, search } from '../../src/engine/search'
it('uses ten distinct budgets and returns a legal SIGNAL move without mutating the state', () => {
  const s = createGame(),
    before = JSON.stringify(s)
  expect(new Set(presets.map((p) => p.maxNodes))).toHaveProperty('size', 10)
  for (const level of [1, 5, 10]) {
    const r = search(s, level, { timeLimitMs: 60 })
    expect(
      r.action &&
        'from' in r.action &&
        legalMoves(s).some((m) => moveKey(m) === moveKey(r.action as typeof m)),
    ).toBe(true)
    expect(r.diagnostics.nodes).toBeGreaterThan(0)
  }
  expect(JSON.stringify(s)).toBe(before)
})
