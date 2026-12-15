import { expect, it } from 'vitest'
import { restoreStudy } from '../src/study'

it('accepts a reversible promotion or a blocked target only on the matching step', () => {
  const turn = { from: 49, to: 57 }
  const lines = [[{ ...turn, promote:true, blocked:false }], [{ from:1, to:2, promote:false, blocked:true }]]
  const choice = { index:0, step:0, selected:49, promotion:[5,4,3,2].map(promotion => ({ ...turn, promotion })), rotate:true }
  const held = { index:0, step:0, selected:49, inspectedSquare:57 }
  const denial = { index:1, step:0, selected:1, inspected:{ from:1, to:2 }, attemptedForbidden:true }
  for (const value of [choice, held, denial, { index:0, step:1, promoted:2 }]) {
    expect(restoreStudy(lines, value)).toEqual(value)
  }
  for (const damaged of [{ ...held, inspectedSquare:64 }, { ...choice, selected:13 }, { ...denial, index:0 }, { ...choice, step:1 },
    { index:0, step:1 }, { index:1, step:1, promoted:3 }, { ...choice, promotion:choice.promotion.slice(0,3) }]) {
    expect(restoreStudy(lines, damaged)).toBeNull()
  }
})
