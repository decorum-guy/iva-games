import { expect, it } from 'vitest'
import { notation } from '@chess-2/engine-sdk/geometry'
import { choose, search } from '../src/core/engine'
import { apply, create, moves, profiles, type State } from '../src/core/rules'

function line(s:State, text:string) {
  for (const token of text.split(' ')) {
    const move = moves(s).find(m => notation(m) === token)
    if (!move) throw Error(token)
    s = apply(s, {kind:'move',move}, s.position.turn)
  }
  return s
}

for (const profile of profiles) {
  it('looks beyond the only escape from a forcing queen check in ' + profile, () => {
    const start = line(create(undefined,{profile}), 'e2e4 c7c5 f1c4 e7e5 d1h5')
    const trapped = line(start,'d8c7 h5f7')
    expect(moves(trapped).map(notation)).toEqual(['e8d8'])
    expect(line(trapped,'e8d8 f7f8').end).toEqual({winner:'white',reason:'mate'})
    const budget = {maxDepth:2, maxNodes:750, maxTimeMs:665, temperature:42}
    for (let i=0;i<32;i++) {
      const { action, diagnostics } = search(start,budget,i*754877+11,'balanced',{now:()=>0})
      expect(diagnostics.nodes).toBeLessThanOrEqual(budget.maxNodes)
      expect(diagnostics.depth).toBe(2)
      expect(notation(action!)).not.toBe('d8c7')
      const after = apply(start, {kind:'move',move:action!}, 'black')
      const attack = moves(after).find(m => notation(m) === 'h5f7')
      if (!attack) continue
      const check = apply(after,{kind:'move',move:attack},'white')
      expect(moves(check).some(reply => {
        const escaped = apply(check,{kind:'move',move:reply},'black')
        return !moves(escaped).some(m => apply(escaped,{kind:'move',move:m},'white').end?.reason === 'mate')
      })).toBe(true)
    }
  })
}

it('keeps a legal reply when the budget expires, and takes a mate when available', () => {
  const start = line(create(), 'e2e4 c7c5 f1c4 e7e5 d1h5 d8c7 h5f7')
  const { action } = search(start,{maxDepth:3,maxNodes:1,maxTimeMs:1,temperature:0},7)
  expect(notation(action!)).toBe('e8d8')
  const white = line(start,'e8d8')
  expect(apply(white,choose(white,4,11)!, 'white').end).toEqual({winner:'white', reason:'mate'})
})
