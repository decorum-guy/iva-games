import { it, expect } from 'vitest'
import { create, choose, view, passMissing, GRACE } from '../engine'
import { advice } from './advice'
import { coverSeconds } from './clock'

it('waits the same 90 seconds across phone clocks, covers only one action and tells only the returning player', () => {
  const s = create('nightline', [{ name: 'A' }, { name: 'B' }], 1, 1000)
  const first = s.step
  expect(choose(s, 0, first, 0, 1050)).toBe(true)
  const sealed = view(s, 0)
  expect(sealed.waiting).toBe(true)
  expect(advice(sealed, 0, sealed.world.rail?.choices[sealed.selected], false, false, false)).toContain(
    'Ход скрыт',
  )
  expect(advice(sealed, 1, sealed.world.rail?.choices[sealed.selected], false, false, false)).toContain(
    'Sealed until',
  )
  for (const drift of [-120000, 0, 120000]) {
    expect(coverSeconds(1000, 1000 + drift, -drift)).toBe(90)
    expect(coverSeconds(1000, 1000 + drift + GRACE - 1, -drift)).toBe(1)
    expect(coverSeconds(1000, 1000 + drift + GRACE, -drift)).toBe(0)
  }
  expect(passMissing(s, 0, first, 1000 + GRACE - 1)).toBe(false)
  expect(passMissing(s, 0, first, 1000 + GRACE)).toBe(true)
  expect(passMissing(s, 0, first, 1000 + GRACE)).toBe(false)
  expect(view(s, 1).world.rail?.coveredNight).toBe(1)
  expect(view(s, 0).world.rail?.coveredNight).toBeUndefined()
  expect(choose(s, 1, s.step, 0, 1001 + GRACE)).toBe(true)
  expect(choose(s, 0, s.step, 0, 1002 + GRACE)).toBe(true)
  expect(view(s, 1).world.rail?.coveredNight).toBeUndefined()
})
