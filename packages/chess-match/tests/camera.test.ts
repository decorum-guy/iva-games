import { afterEach, describe, expect, it, vi } from 'vitest'
import { OrthographicCamera, Vector3 } from 'three'
import { cameraHeights, cameraPitch, cameraSides, cameraYaw, fitChessCamera, fitChessOrbit } from '@iva-games/chess-table/camera-geometry'
import { createChessCameraOrbit } from '@iva-games/chess-table/camera'

const degrees = Math.PI / 180
const aim = new Vector3(0, .16, 0)
function pose(camera: OrthographicCamera) {
  const direction = camera.position.clone().sub(aim).normalize()
  return {pitch:Math.asin(direction.y), yaw:Math.atan2(direction.x,direction.z)}
}
function bounds(camera: OrthographicCamera, width: number, height: number) {
  const center = aim.clone().project(camera)
  expect(Math.hypot(center.x * width, center.y * height)).toBeLessThan(.001)
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    for (const [radius, y] of [[4.55, -.38], [3.9, 1.65]]) {
      const point = new Vector3(x * radius, y, z * radius).project(camera)
      expect(Math.abs(point.x)).toBeLessThan(1)
      expect(Math.abs(point.y)).toBeLessThan(1)
    }
  }
}

describe('camera presets and board framing', () => {
  for (const [width, height] of [[768, 560], [768, 638], [374, 376], [610, 285]]) {
    it('preserves independent angles and fits both seats at ' + width + '×' + height, () => {
      const camera = new OrthographicCamera()
      for (const flipped of [false,true]) for (const level of cameraHeights) for (const side of cameraSides) {
        fitChessCamera(camera, width, height, side, {height:level,flipped})
        const actual = pose(camera)
        expect(actual.pitch / degrees).toBeCloseTo({low:48, medium:54, high:60}[level])
        const yaw = actual.yaw - (flipped ? Math.PI : 0)
        expect(Math.cos(yaw)).toBeCloseTo(Math.cos(cameraYaw(side)))
        expect(Math.sin(yaw)).toBeCloseTo(Math.sin(cameraYaw(side)))
        bounds(camera, width, height)
      }
      // A height change alone must preserve the screen width, even between presets.
      for (const side of cameraSides) {
        fitChessCamera(camera, width, height, side, {height:'high'})
        const highZoom = camera.zoom
        for (let pitch = 48; pitch <= 60; pitch++) {
          fitChessOrbit(camera, width, height, cameraYaw(side), pitch * degrees)
          expect(camera.zoom).toBeCloseTo(highZoom, 10)
          bounds(camera, width, height)
        }
      }
      for (let yaw = 0; yaw <= 196; yaw += 7) for (const level of cameraHeights) {
        fitChessOrbit(camera, width,height, yaw * degrees,cameraPitch(level))
        bounds(camera, width, height)
      }
    })
  }
})

afterEach(() => vi.unstubAllGlobals())

function scene() {
  const preference = Object.assign(new EventTarget(), {matches:false})
  vi.stubGlobal('window', Object.assign(new EventTarget(), {matchMedia:() => preference}))
  vi.stubGlobal('document', Object.assign(new EventTarget(), {hidden:false}))
  let now = 100
  vi.spyOn(performance,'now').mockImplementation(() => now)
  const camera = new OrthographicCamera(), invalidate = vi.fn()
  const orbit = createChessCameraOrbit(camera,invalidate)
  const tick = () => { now += 16; orbit.advance(now); return pose(camera) }
  return {camera, orbit, invalidate, tick, preference}
}

describe('rendered orbit', () => {
  afterEach(() => vi.restoreAllMocks())
  it('centers a fresh board at medium height before the first frame', () => {
    vi.stubGlobal('localStorage', { getItem: () => null })
    const { camera, orbit } = scene()
    orbit.fit(380, 420)
    expect(pose(camera).yaw / degrees).toBeCloseTo(0)
    expect(pose(camera).pitch / degrees).toBeCloseTo(54)
    orbit.dispose()
  })

  it('loads the last view before drawing and follows the camera setting from other tabs', () => {
    const key = 'iva.chess.camera.v1'
    let saved = JSON.stringify({ side: 'far-right', height: 'low' })
    vi.stubGlobal('localStorage', { getItem: (name: string) => name === key ? saved : null })
    const { camera, orbit, invalidate } = scene()
    orbit.fit(380, 420, { reduced: true })
    expect(pose(camera).yaw / degrees).toBeCloseTo(16)
    expect(pose(camera).pitch / degrees).toBeCloseTo(48)
    saved = JSON.stringify({ side: 'right', height: 'invalid' })
    const storage = (key: string) => window.dispatchEvent(Object.assign(new Event('storage'), { key }))
    storage('another-key')
    expect(pose(camera).yaw / degrees).toBeCloseTo(16)
    storage(key)
    expect(pose(camera).yaw / degrees).toBeCloseTo(8)
    expect(pose(camera).pitch / degrees).toBeCloseTo(54)
    saved = '{'
    window.dispatchEvent(new Event('pageshow'))
    expect(pose(camera).yaw / degrees).toBeCloseTo(0)
    expect(pose(camera).pitch / degrees).toBeCloseTo(54)
    orbit.dispose()
    invalidate.mockClear()
    saved = JSON.stringify({ side: 'front', height: 'high' })
    storage(key)
    expect(invalidate).not.toHaveBeenCalled()
  })

  it('starts on the correct side, preserves both velocities on reversal and stops drawing', () => {
    const {camera,orbit,invalidate,tick} = scene()
    orbit.fit(600,600,{height:'high',flipped:true})
    const start = pose(camera)
    expect(start.pitch / degrees).toBeCloseTo(60)
    expect(Math.cos(start.yaw)).toBeLessThan(0)
    orbit.fit(600,600,{height:'low',flipped:false})
    expect(pose(camera)).toEqual(start)
    tick(); tick(); const before = tick()
    expect(before.pitch / degrees).toBeLessThan(60)
    expect(before.pitch / degrees).toBeGreaterThan(cameraPitch('low') / degrees)
    const previous = camera.position.clone()
    orbit.fit(600,600,{height:'high',flipped:true})
    expect(camera.position.distanceTo(previous)).toBe(0)
    const after = tick()
    expect(after.pitch).toBeLessThan(before.pitch)
    expect(after.yaw).toBeLessThan(before.yaw)
    for (let i=0; i<100; i++) tick()
    expect(pose(camera)).toEqual(start)
    invalidate.mockClear()
    tick()
    expect(invalidate).not.toHaveBeenCalled()
    orbit.dispose()
  })
  it('settles both axes immediately when reduced motion changes mid-flight', () => {
    const {orbit,tick,preference,camera} = scene()
    orbit.fit(380,420)
    orbit.fit(380,420,{height:'high',flipped:true})
    tick()
    preference.matches = true
    preference.dispatchEvent(new Event('change'))
    expect(pose(camera).pitch / degrees).toBeCloseTo(60)
    expect(Math.abs(pose(camera).yaw / degrees)).toBeCloseTo(180)
    orbit.fit(380,420,{height:'low',flipped:false})
    expect(pose(camera).pitch / degrees).toBeCloseTo(cameraPitch('low') / degrees)
    expect(pose(camera).yaw / degrees).toBeCloseTo(0)
    orbit.dispose()
  })
})
