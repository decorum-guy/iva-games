import { x, y } from '../core/board'
import { head, type City, type Hotel } from '../core/city'
import { windows } from '../core/play'

export type Vec = { x: number; y: number; z: number }
export const point = (t: number, height = 0): Vec => ({ x: x(t) - 2, y: height, z: y(t) - 2 })
export const mix = (a: number, b: number, f: number) => a + (b - a) * f
export const clamp = (v: number) => Math.min(1, Math.max(0, v))
export const ease = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t) }
export const ramp = (t: number, a: number, b: number) => ease((t - a) / (b - a))
export const arc = (v: number) => v <= 0 || v >= 1 ? 0 : Math.sin(Math.PI * v)
export function between(a: Vec, b: Vec, f: number) {
  return { x: mix(a.x, b.x, f), y: mix(a.y, b.y, f), z: mix(a.z, b.z, f) }
}
export const thump = (t: number, decay = 230, period = 54) =>
  t < 0 ? 0 : Math.exp(-t / decay) * Math.sin(t / period)
export const contacts = [1550, 3250, 4950]
export const animationMS = windows.show
export const deck = 0.032
export const hotelHeight = (h: Hotel) => 0.49 + 0.30 * (h.floors - 1)
export function foldAt(step: number, time: number, reduced = false) {
  if (step < 0 || step > 2) return 0
  const t = time - contacts[step]
  const end = step === 2 ? 1550 : 1770
  const fall = reduced ? ramp(t, 0, 180) : 0.522 * ramp(t, 0, 167) + 0.478 * ramp(t, 149, 393)
  return fall * (1 - ramp(t, end, end + 500))
}
export function ground(c: City, path: number[], time: number, tile: number, reduced = false) {
  const hotel = c.hotels.find((h) => h.tile === tile)
  return hotel ? mix(hotelHeight(hotel), 0.065, foldAt(path.indexOf(tile), time, reduced)) : deck
}

export type Foot = Vec & { yaw: number; pitch: number; contact: number; load: number }
export type Pose = {
  centre: Vec; feet: [Foot, Foot]; yaw: number; roll: number; pitch: number; compression: number
  lift: number; beat: number; hit: number; step: number; gaze: number; flash: number; time: number
}
export function angle(a: number, b: number, t: number) {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a))
  return a + d * t
}
const look = (a: Vec, b: Vec) => Math.atan2(b.x - a.x, b.z - a.z)
const standing = 0.32
// A sideways shuffle upstage keeps the cheek, toes and edge of the hotel in
// profile. The soles still land in the actual direction of travel.
const facing = (direction: number) => Math.abs(direction) > 3 ? 1.461 : direction > 1.5 ? 1.215 : direction < -1.5 ? -0.744 : direction
const soles = (p: Vec, direction: number, side: number): Foot => ({
  x: p.x + 0.194 * side * Math.cos(direction) + 0.045 * Math.sin(direction),
  y: p.y,
  z: p.z - 0.194 * side * Math.sin(direction) + 0.045 * Math.cos(direction),
  pitch: 0, yaw: direction + side * 0.1, contact: 1, load: 0.5,
})

// Sample from a committed walk, never integrate from RAF deltas. A planted
// shoe is stored in the support's coordinates, not attached to the swaying root.
export function pose(c: City, path: number[], time: number, reduced: boolean): Pose {
  const route = [head(c), ...path]
  const at = (index: number) => {
    const t = route[index]
    return point(t, ground(c, path, time, t, reduced))
  }
  const done = contacts.filter((t) => t <= time).length
  const stop = (idx: number): Pose => {
    const centre = at(idx)
    return {
      centre, feet: [soles(centre, standing, -1), soles(centre, standing, 1)],
      yaw: standing, roll: 0, pitch: 0, compression: 0, lift: 0, beat: 0,
      hit: 0, step: idx - 1, gaze: 0, flash: 0, time,
    }
  }
  if (path.length !== 3 || time < 0) return stop(0)
  if (reduced || time >= animationMS) return stop(done)
  const step = time < contacts[0] + 690 ? 0 : time < contacts[1] + 690 ? 1 : 2
  const t = time - contacts[step]
  const a = at(step), b = at(step + 1)
  const direction = look(a, b)
  const prev = step === 0 ? standing : look(at(step - 1), a)
  const last = step === 2
  const north = direction > 3
  const landingOnRoof = c.hotels.some((h) => h.tile === path[step])
  const swing = landingOnRoof ? north || direction === 0 ? -1 : 1 : step % 2 === 0 ? 1 : -1
  const stride = ramp(t, -830, 0)
  const transfer = ramp(t, 0, 605)
  const heel = north ? 0.208 : direction < -1.5 && landingOnRoof ? 0.215 : 0.34
  const progress = heel * stride + (1 - heel) * transfer
  const lift = arc((t + 935) / 935)
  const wind = arc((t + 1000) / 540)
  const roofStep = b.y > deck + 0.04 ? ramp(t, -830, -521) * (1 - ramp(t, 22, 380)) : 0
  const hit = thump(t, 230, 64) * (1 - ramp(t, 420, 680))
  const beat = arc((t - 80) / 510)
  const load = wind * 0.088 + hit * 0.139 + (1 - ramp(t, -850, -510)) * wind * 0.044
  let yaw = angle(facing(prev), facing(direction), ramp(t, -1010, -340))
  if (last) yaw = angle(yaw, standing, ramp(t, 405, 1110))
  const centre = between(a, b, progress)
  const sway = swing * (-0.08 * wind - 0.085 * lift + 0.1 * beat)
  centre.x += Math.cos(direction) * sway
  centre.z -= Math.sin(direction) * sway
  if (b.y > a.y) centre.y += (b.y - a.y) * (1 - progress) * 0.626 * ramp(t, -720, -125)
  if (a.y > b.y) centre.y += (a.y - b.y) * progress * (1 - ramp(t, 40, 440))
  if (landingOnRoof && direction < -1.5) centre.x += ramp(t, -660, -180) * (1 - ramp(t, 12, 463)) * 0.058
  if (north) centre.x -= ramp(t, -610, -180) * (1 - ramp(t, 5, 463)) * 0.174
  centre.y += lift * 0.133 - 0.32 * load + beat * 0.042

  function shoe(side: number): Foot {
    const landing = side === swing
    const f = landing ? stride : ramp(t, 15, 585)
    const foot = between(soles(a, prev, side), soles(b, direction, side), f)
    const air = landing ? lift : beat
    // Rise above the edge before crossing it. The source and destination may
    // themselves be moving elevator roofs. After impact use the same roof height.
    if (landing && t < 0) {
      foot.y = mix(a.y, Math.max(a.y, b.y) + 0.39, ramp(t, -935, -522))
      foot.y = mix(foot.y, b.y, ramp(t, -320, 0))
    } else if (!landing && t > 15 && t < 585) {
      const high = Math.max(a.y, b.y) + 0.23
      foot.y = mix(a.y, high, ramp(t, 15, 220))
      foot.y = mix(foot.y, b.y, ramp(t, 220, 585))
    }
    const turn = angle(prev, direction, f)
    const finalTurn = last ? ramp(t, landing ? 580 : 885, landing ? 900 : 1205) : 0
    const pivot = arc(finalTurn)
    const end = soles(b, standing, side)
    return {
      ...between(foot, end, finalTurn), y: foot.y + pivot * 0.063,
      yaw: angle(turn + side * 0.1, end.yaw, finalTurn),
      pitch: (landing ? -0.37 : 0.46) * air,
      contact: 1 - clamp((Math.max(air, pivot)) * 20),
      load: 0.5 + (landing ? 1 : -1) * (0.44 * (beat - lift) + 0.15 * hit),
    }
  }
  return {
    centre, feet: [shoe(-1), shoe(1)], yaw, roll: -sway * 0.83 + swing * hit * 0.09,
    pitch: 0.13 * lift + 0.17 * hit - 0.048 * beat + 0.14 * roofStep, compression: load, lift,
    beat, hit, step: done - 1, gaze: last ? ramp(t, 590, 990) * (1 - ramp(t, 1700, 2200)) : 0,
    flash: last ? arc((t - 1400) / 200) : 0, time,
  }
}
