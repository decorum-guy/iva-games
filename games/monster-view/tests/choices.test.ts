import { expect, it } from 'vitest'
import { branches, cells } from '../src/core/board'
import { forecast, freePlot, guide } from '../src/core/city'
import { act, advance, createMatch, view, type Match } from '../src/core/play'
import { practice, original, promenade, shortcut } from '../src/core/postcard'
import { context, edit, type Desk, type Gesture } from '../src/ui/choices'

function seat(m: Match, i: number) {
  let desk: Desk = {}
  function send(g: Gesture) {
    const event = edit(view(m,i,0),desk,g)
    if (!event) return
    if (event.move) expect(act(m,i,event.move,0)).toEqual(true)
    desk = event.desk
    return event
  }
  return {
    send, read:() => context(view(m,i,0),desk),
    tap:(tile:number) => send({kind:'tile',tile}),
    arrow:(dir:string) => send({kind:'arrow',key:'Arrow'+dir}),
    enter:() => send({kind:'commit'}),
    back:() => send({kind:'back'}),
  }
}

it('will not accept empty Enter, leak a sketch or publish a study route from the wrong seat', () => {
  const m = practice(['A','B'])
  const guide = seat(m,0), owner = seat(m,1)
  for (let k=0;k<8;k++) { owner.enter(); guide.enter() }
  expect(m.phase).toBe('bid')
  expect(m.edits).toEqual([0,0])
  guide.arrow('Right')
  owner.arrow('Right')
  owner.send({kind:'tip',tip:4})
  expect(view(m,0,0).offers).toEqual([])
  expect(view(m,1,0).path).toEqual([])
  owner.send({kind:'study'})
  for (const tile of shortcut) owner.tap(tile)
  expect(owner.read().path).toEqual(shortcut)
  expect(m.draft).toEqual([13])
  owner.send({kind:'study'})
  owner.enter()
  expect(m.phase).toBe('route')
  expect(owner.read().path).toEqual([13])
  expect(guide.read().offers).toEqual([{owner:1,tile:13,tip:4}])
  owner.tap(18)
  owner.enter()
  owner.tap(8)
  owner.enter()
  expect(m.pings).toEqual([null,18])
})

it('compares two actual paths, restores either and blocks all input in the film', () => {
  const m = practice(['A','B'],0,original)
  const user = seat(m,0)
  for (const tile of shortcut) user.tap(tile)
  user.back()
  user.tap(7)
  user.send({kind:'compare'})
  for (const tile of promenade) user.send({kind:'drag',tile})
  expect(m.draft).toEqual(promenade)
  user.send({kind:'use'})
  expect(m.draft).toEqual(shortcut)
  user.enter()
  expect(m.phase).toBe('show')
  const saved = structuredClone(m)
  for (const t of cells) { user.enter(); user.tap(t); user.back() }
  expect(m).toEqual(saved)
})

it('allows every highlighted legal guide edge and prevents a diagonal from wrapping at the coast', () => {
  const m = practice(['A','B'],0,original)
  for (const tile of cells) {
    m.city.trail = [tile]
    const g = seat(m,guide(m.city))
    for (const next of branches([tile],[]).next) {
      expect(g.read().targets).toContain(next)
      g.tap(next)
      expect(m.draft).toEqual([next])
      g.back()
    }
    if (tile % 5 === 4) {
      g.arrow('Right')
      expect(m.draft).toEqual([])
    }
  }
})

it('edits a full move including a backup and removes each fallback before confirmation', () => {
  const m = createMatch(['A','B','C','D'].map((name) => ({name})),86,0)
  m.phase = 'night'
  m.city.turn = 4
  const p = seat(m,1)
  const [a,b] = m.city.hotels.filter((h) => h.owner === 1)
  a.floors = 2
  const [to,spare] = cells.filter((t) => freePlot(m.city,t))
  p.enter()
  p.tap(a.tile)
  expect(p.read().targets).not.toContain(12)
  p.tap(to)
  p.send({kind:'spare'})
  p.tap(spare)
  p.send({kind:'fallback'})
  p.tap(b.tile)
  expect(m.orders[1]).toEqual({kind:'move',hotel:a.id,to,spare,fallback:b.id})
  p.back()
  expect(m.orders[1]).toEqual({kind:'move',hotel:a.id,to,spare})
  p.back()
  expect(m.orders[1]).toEqual({kind:'move',hotel:a.id,to})
  p.back()
  p.tap(b.tile)
  p.send({kind:'floor'})
  p.enter()
  expect(m.orders[1]).toEqual({kind:'floor',hotel:b.id})
  expect(m.ready[1]).toBe(true)
  expect(view(m,0,0).order).toBeNull()
})

it('never locks the previous booth when Enter points at a forbidden block', () => {
  for (const gesture of ['tap','key','timer'] as const) {
    const m = practice(['A','B'])
    const owner = seat(m,1)
    owner.arrow('Right')
    if (gesture === 'tap') owner.tap(12)
    else owner.arrow('Left')
    expect(owner.read().offTarget).toBe(true)
    expect(owner.enter()?.desk.note).toBe('reach')
    expect(owner.enter()?.move).toBeUndefined()
    expect(m.phase).toBe('bid')
    expect(view(m,1,0).offer).toEqual({tile:13,tip:2})
    if (gesture === 'timer') {
      m.lastSeen.fill(m.until)
      advance(m,m.until)
      expect(m.phase).toBe('route')
      expect(view(m,0,m.since).offers).toEqual([{tile:13,tip:2,owner:1}])
    } else {
      owner.back()
      expect(view(m,1,0).offer).toBeNull()
      owner.arrow('Up')
      expect(owner.read().offTarget).toBe(false)
      owner.enter()
      expect(view(m,0,0).offers).toEqual([{tile:7,tip:2,owner:1}])
    }
  }
})

it('rejects repeated Enter at the fountain after choosing a valid floor', () => {
  const m = createMatch([{name:'A'},{name:'B'}],11,0)
  m.phase = 'night'
  const owner = seat(m,0)
  const hotel = m.city.hotels[0]
  owner.tap(hotel.tile)
  owner.send({kind:'floor'})
  owner.tap(12)
  expect(owner.enter()?.desk.note).toBe('plot')
  expect(owner.enter()?.move).toBeUndefined()
  expect(view(m,0,0).order).toEqual({kind:'floor',hotel:hotel.id})
  expect(m.ready[0]).toBe(false)
})


it('lets the booth owner try several prices and locations against both hand-drawn paths, without publishing either', () => {
  const m = practice(['Саша','Лера'])
  const owner = seat(m,1)
  owner.tap(13)
  owner.send({kind:'study'})
  for (const tile of promenade) owner.tap(tile)
  owner.send({kind:'compare'})
  for (const tile of shortcut) owner.tap(tile)
  const check = (a:number[],b:number[]) => {
    const {offers,path} = owner.read()
    expect(path).toEqual(shortcut)
    expect(forecast(m.city,path,offers).net).toEqual(b)
    expect(forecast(m.city,promenade,offers).net).toEqual(a)
    expect(view(m,0,0).offers).toEqual([])
    expect(m.draft).toEqual([])
    expect(m.phase).toBe('bid')
  }
  check([4,7],[4,3])
  owner.send({kind:'tip',tip:1})
  check([3,8],[3,4])
  owner.enter()
  expect(owner.read().bid).toBe(true)
  owner.tap(18)
  owner.send({kind:'study'})
  const edit = owner.send({kind:'tip',tip:4})
  expect(edit?.desk.kept).toEqual(promenade)
  check([6,5],[2,0])
  owner.enter()
  owner.enter()
  expect(view(m,0,0).offers).toEqual([{owner:1,tile:18,tip:4}])
  owner.send({kind:'study'})
  expect(owner.send({kind:'tip',tip:2})?.move).toBeUndefined()
  expect(view(m,0,0).offers).toEqual([{owner:1,tile:18,tip:4}])
})

it('preserves backup orders on a change of destination and swaps a promoted alternate', () => {
  const m = createMatch([{name:'A'},{name:'B'}],1,0)
  m.phase = 'night'
  const owner = seat(m,0)
  const [to,spare,changed] = cells.filter((t) => freePlot(m.city,t))
  owner.tap(m.city.hotels[0].tile)
  owner.tap(to)
  owner.send({kind:'spare'})
  owner.tap(spare)
  owner.send({kind:'fallback'})
  owner.tap(m.city.hotels[1].tile)
  owner.tap(changed)
  expect(view(m,0,0).order).toEqual({kind:'move',hotel:0,to:changed,spare,fallback:1})
  owner.tap(spare)
  expect(view(m,0,0).order).toEqual({kind:'move',hotel:0,to:spare,spare:changed,fallback:1})
})
