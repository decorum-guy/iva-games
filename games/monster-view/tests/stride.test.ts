import { expect, it, vi } from 'vitest'
import { angle, animationMS, contacts, ground, point, pose, type Vec } from '../src/art/motion'
import { harbourClock } from '../src/art/tide'
import { departures } from '../src/core/board'
import { head, settle, start, type City } from '../src/core/city'
import { original, postcard, postcardOffer, shortcut } from '../src/core/postcard'
import { Band, soundtrack } from '../src/foley'
import { receipt } from '../src/ui/receipt'

const gap = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z)
const arc = (a: number, b: number) => angle(a,b,1) - a

it('lands in the direction of travel and always has a planted, stationary sole', () => {
  let slide = 0, slip = 0, height = 0, airborne = 0, gapMin = Infinity, leap = 0
  const routes = [...departures([12]).routes.map(r => [12,...r.steps]),[19,24,23,22],[6,7,12,11]]
  for (const route of routes) {
    const path = route.slice(1)
    const city: City = { ...start(2,1), trail:[route[0]], hotels:route.flatMap((tile,i) =>
      tile === 12 ? [] : [{tile,id:i,owner:i%2,floors:i%2 ? 1 : 2}]) }
    const at = (time:number) => pose(city,path,time,false)
    const landing: number[] = []
    for (const [j,ms] of contacts.entries()) {
      const a = point(route[j]), b = point(path[j])
      const p = at(ms)
      const yaw = Math.atan2(b.x - a.x, b.z - a.z)
      expect(arc(p.yaw,yaw)).toBeCloseTo(0)
      expect(arc(p.pelvis,yaw)).toBeCloseTo(0)
      const k = p.feet.findIndex(f => gap(b,f) < 0.35)
      expect(k).toBeGreaterThan(-1)
      expect(p.feet[k]).toMatchObject({contact:1, pitch:0})
      expect(at(ms-1).feet[k].contact).toBe(0)
      expect(at(ms-1).feet[k].y).toBeGreaterThan(p.feet[k].y)
      landing.push(k)
    }
    expect(landing).toEqual([landing[0],1-landing[0],landing[0]])
    let prev = at(0)
    for (let t=10; t<=animationMS; t+=10) {
      const p = at(t)
      if (!p.feet.some(f => f.contact)) airborne++
      gapMin = Math.min(gapMin,Math.hypot(gap(...p.feet),p.feet[0].y - p.feet[1].y))
      for (const [i,f] of p.feet.entries()) {
        const last = prev.feet[i]
        leap = Math.max(leap,Math.abs(f.y-last.y),gap(f,last))
        if (!f.contact) continue
        if (last.contact) {
          slide = Math.max(slide,gap(f,last))
          slip = Math.max(slip,Math.abs(arc(f.yaw,last.yaw)))
        }
        const tile = Math.round(f.x)+2 + 5*(Math.round(f.z)+2)
        height = Math.max(height,Math.abs(f.y - ground(city,path,t,tile)))
      }
      prev = p
    }
    const next = settle(city,path,[]).next
    const fresh = pose(next,departures(next.trail).routes[0].steps,0,false)
    expect(head(next)).toBe(path[2])
    expect(fresh.feet).toEqual(prev.feet)
    expect(fresh.centre).toEqual(prev.centre)
  }
  expect(airborne).toBe(0)
  expect(gapMin).toBeGreaterThan(0.39)
  expect(slide).toBeLessThan(1e-8)
  expect(slip).toBeLessThan(1e-8)
  expect(height).toBeLessThan(1e-8)
  expect(leap).toBeLessThan(0.048)
})

it('leads a turn with the head and lets the camera strap trail the shoulders', () => {
  for (const path of [shortcut,[11,6,7]]) {
    const p = pose(postcard(),path,contacts[0]+702,false)
    const sign = Math.sign(p.headTurn)
    expect(Math.abs(p.headTurn)).toBeGreaterThan(0.1)
    expect(sign*arc(p.pelvis,p.yaw)).toBeGreaterThan(0.1)
    expect(sign*p.inertia).toBeGreaterThan(0)
  }
})

it('keeps roof, step, ledger and sound on the same side of each cue, including a seek', () => {
  const c = postcard(), offers = [postcardOffer(original)]
  const notes = soundtrack(c,shortcut,offers)
  for (const t of [0,1549,1550,3249,3250,4950,4949,7600,3250,0,7600]) {
    const ledger = receipt(c,shortcut,offers,t)
    for (const reduced of [true,false]) {
      const p = pose(c,shortcut,t,reduced)
      expect(p.step+1).toBe(ledger.count)
      expect(ledger.paid).toBe(t === 7600)
      expect(ledger.balances).toEqual(t === 7600 ? [4,3] : [0,0])
    }
  }
  const band = new Band()
  const play = vi.spyOn(band,'play').mockImplementation(() => {})
  band.sync('seek',3268,notes,0.4,3268)
  expect(play).not.toHaveBeenCalled()
  band.sync('back',3250,notes,1,3249)
  band.sync('back',3268,notes)
  band.sync('back',3268,notes)
  expect(play.mock.calls).toHaveLength(2)
  expect(play.mock.calls[1][0]).toBe('accordion')
})

it('never charges the idle harbour clock for the length of the walk a second time', () => {
  const tick = harbourClock()
  tick(1,-1,false)
  tick(51,-1,false)
  tick(80,0,false)
  tick(880,800,false)
  const end = tick(7679,7599,false)
  expect(end).toBe(7649)
  expect(tick(7680,-1,false)).toBe(end)
  expect(tick(7722,-1,false)).toBe(end+42)
  expect(tick(8000,-1,true)).toBe(end+42)
})
