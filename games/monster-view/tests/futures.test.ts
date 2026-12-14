import { describe, expect, it } from 'vitest'
import { branches, cells } from '../src/core/board'
import { original, postcard, postcardOffer, promenade, shortcut } from '../src/core/postcard'
import { following, morning, preview, traffic } from '../src/ui/futures'

describe('private rehearsal', () => {
  it('switches the same camera address between a move, a spare site and a floor without ordering', () => {
    const city = postcard()
    const saved = structuredClone(city)
    const s = morning(city,0,{kind:'move',hotel:0,to:18,spare:20,fallback:0})
    expect(s.models.map(m => m.branch)).toEqual(['main','spare','fallback'])
    expect(s.models.map((m) => [m.at,m.extraFloor])).toEqual([[18,false],[20,false],[14,true]])
    expect(preview(s,0,promenade).before).toEqual([2,4])
    expect(preview(s,0,promenade).after).toEqual([0,4]) // D4 folded
    expect(preview(s,1,promenade).after).toEqual([0,4]) // A5 too far
    expect(preview(s,2,promenade).after).toEqual([4,4]) // E3 upgraded
    expect(preview(s,2,shortcut).after).toEqual([4,0])
    expect(city).toEqual(saved)
  })
  it('projects both deals to the next position without inventing future booths', () => {
    const city = postcard(), offers = [postcardOffer(original)]
    const a = following(city,promenade,offers)!
    const b = following(city,shortcut,offers)!
    expect(a.current.trail).toEqual([12,13,18,17])
    expect(b.current.trail).toEqual([12,13,8,7])
    expect(a.prior).toEqual([4,7])
    expect(b.prior).toEqual([4,3])
    expect(preview(a,0,[]).after).toEqual([0,0])
    expect(following(city,[13],offers)).toBeUndefined()
    expect(following(city,[13,12,17],offers)).toBeUndefined()
    expect(following({...city,turn:23},promenade,offers)).toBeUndefined()
    expect(city.cash).toEqual([0,0])
    expect(city.trail).toEqual([12])
  })
  it('counts legal ways through a chosen plot without treating traffic as a probability', () => {
    const city = postcard()
    expect(traffic(city,12).through).toBe(0)
    expect(traffic(city,0).through).toBe(0)
    const total = branches(city.trail,[]).count
    expect(traffic(city,13).through).toBeGreaterThan(total / 4)
    expect(cells.reduce((sum,t) => sum + traffic(city,t).through,0)).toBe(3 * total)
  })
})
