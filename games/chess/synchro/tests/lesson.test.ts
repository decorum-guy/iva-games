import { expect, it } from 'vitest'
import { square } from '@chess-2/engine-sdk/geometry'
import { lessonChoice, restore, roundFor } from '../src/ui/lesson'

it('reconstructs the sealed order, ticks, missed ambush and equal weights', () => {
  for (const exercise of [0,1,2] as const) {
    const {from,to} = lessonChoice(exercise)
    if (exercise !== 2) expect(restore({exercise,selected:from,to})).toBeTruthy()
    const {after} = roundFor({exercise,to,tick:0})
    const ticks = after.history[0].ticks
    expect(ticks).toHaveLength([4,7,1][exercise])
    for (let tick = 0; tick <= ticks.length; tick++) {
      const cursor = {exercise,to,tick,flip:true}
      expect(restore(cursor)).toEqual(cursor)
      expect(roundFor(restore(cursor)!).after).toEqual(after)
    }
    expect(restore({exercise,to,tick:99})).toBeNull()
    if (exercise === 0) expect(after.end).toBeNull()
    else if (exercise === 1) expect(after.end?.reason).toBe('both-kings')
    else expect(ticks[0].clashes[0].winner).toBeNull()
  }
  expect(roundFor({exercise:0,to:square('c4'),tick:0}).after.end).toEqual({winner:'black',reason:'king'})
})
