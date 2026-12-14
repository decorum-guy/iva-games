import { expect, it } from 'vitest'
import { branches, departures } from '../src/core/board'
import { postcard, promenade, shortcut } from '../src/core/postcard'
import { animationMS, contacts, deck, foldAt, ground, hotelHeight, point, pose } from '../src/art/motion'
import { cameraRig, frameCamera, layout, type Frame } from '../src/art/camera'

it('associates the fold with the later footfall, keeps the supporting paw on the roof, and resets it', () => {
  const city = postcard()
  const roof = hotelHeight(city.hotels[1])
  const at = (ms: number) => pose(city, shortcut, ms, false)
  expect(at(0)).toMatchObject({ centre: point(12, deck), step: -1 })
  const hit = contacts[1]
  expect(ground(city, shortcut, hit, 8)).toBeCloseTo(roof)
  expect(at(hit - 5).feet[0].y).toBeGreaterThan(roof)
  expect(at(hit - 5).step).toBe(0)
  expect(at(hit).step).toBe(1)
  expect(at(hit).feet[0].y).toBeCloseTo(roof)
  for (let t = hit; t <= hit + 580; t += 20) {
    const foot = at(t).feet[0]
    expect(foot.x).toBeCloseTo(at(hit).feet[0].x)
    expect(foot.z).toBeCloseTo(at(hit).feet[0].z)
    expect(foot.y).toBeCloseTo(ground(city, shortcut, t, 8))
    expect(ground(city, promenade, t, 8)).toBeCloseTo(roof)
  }
  expect(foldAt(1, hit + 200)).toBeGreaterThan(0.5)
  expect(foldAt(1, hit + 200)).toBeLessThan(0.65)
  expect(foldAt(1, hit + 399)).toBe(1)
  expect(foldAt(1, animationMS - 100)).toBe(0)
  expect(at(animationMS).centre).toEqual(point(7, deck))
})

it('keeps projected hit areas fixed while trying paths and returns to the same projection after the show', () => {
  const city = postcard()
  const rig = cameraRig()
  const screen: Frame = { w: 1366, h: 768, box: { left: 226, top: 82, width: 914, height: 593 } }
  for (const lens of ['promenade', 'island'] as const) {
    const sample = (path: number[], time: number, reduced = false) => layout(frameCamera(rig, screen, lens, pose(city, path, time, reduced), time, reduced), screen)
    const open = sample([], -1)
    for (const r of departures(city.trail).routes) {
      expect(sample(r.steps, -1)).toEqual(open)
      expect(sample(r.steps, animationMS)).toEqual(open)
      expect(sample(r.steps, 3300, true)).toEqual(open)
    }
    expect(branches(city.trail, [13]).next).toContain(8)
  }
})
