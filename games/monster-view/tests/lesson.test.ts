import { expect, it } from 'vitest'
import { rotate } from '../src/core/board'
import { practice, promenade, shortcut, original } from '../src/core/postcard'
import { act } from '../src/core/play'
import { acceptBooth, grade, school, twoBills } from '../src/core/lesson'

it('teaches both prices with the original pair of buildings before confirmation', () => {
  for (const p of ['first','second'] as const) {
    const m = school(['A','B'],p,1)
    expect(acceptBooth(m,p)).toBe(false)
    expect(act(m,1,{ kind:'bid',value:{tile:13,tip:1},lock:false },0)).toBe(true)
    expect(acceptBooth(m,p)).toBe(false)
    const b = p === 'first' ? { tile:13,tip:2 } : { tile:18,tip:4 }
    expect(act(m,1,{ kind:'bid',value:b,lock:false },0)).toBe(true)
    expect(acceptBooth(m,p)).toBe(true)
    expect(m.city.hotels.map((h) => [h.owner,h.tile,h.floors])).toEqual([[0,14,1],[1,8,2]])
    expect(twoBills(m).map((a) => a.net)).toEqual(p === 'first' ? [[4,7],[4,3]] : [[6,5],[2,0]])
  }
})

it('requires a legal rotated path, a separate prediction and a direct hit on step two', () => {
  for (const angle of [1,2,3]) {
    const m = practice(['A','B'],angle,original)
    for (const path of [promenade,shortcut]) {
      const wrong = path === promenade ? 'hit' : 'past'
      const right = wrong === 'hit' ? 'past' : 'hit'
      const income = right === 'hit' ? 3 : 7
      for (let n=0;n<=3;n++) {
        const value = path.slice(0,n).map((t) => rotate(t,angle))
        expect(act(m,0,{ kind:'route',value,lock:false },0)).toBe(true)
        expect(grade(m,right,angle)).toBe(false)
        expect(grade(m,right,angle,0)).toBe(false)
        expect(grade(m,wrong,angle,income)).toBe(false)
        expect(grade(m,right,angle,income)).toBe(n===3)
      }
    }
  }
})
