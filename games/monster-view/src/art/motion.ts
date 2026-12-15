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

export type Foot = Vec & { yaw: number; pitch: number; contact: number; air: number; load: number }
export type Pose = {
  centre: Vec; feet: [Foot, Foot]; yaw: number; roll: number; pitch: number; compression: number
  aim: Vec; pelvis: number; headTurn: number; inertia: number
  lift: number; beat: number; hit: number; step: number; gaze: number; flash: number; time: number
}
export function angle(a: number, b: number, t: number) {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a))
  return a + d * t
}
const look = (a: Vec, b: Vec) => Math.atan2(b.x - a.x, b.z - a.z)
const standing = 0.32
const width = 0.238
const back = -0.07
const sole = (p: Vec, yaw: number, side: number, forward = 0): Foot => ({
  x: p.x + width * side * Math.cos(yaw) + forward * Math.sin(yaw),
  y: p.y,
  z: p.z - width * side * Math.sin(yaw) + forward * Math.cos(yaw),
  pitch: 0, yaw: yaw + side * 0.075, contact: 1, air: 0, load: 0.5,
})

// Turn in small arcs around the weight-bearing paw. A long turn to/from
// the photographer needs extra placements so the ankles never cross.
function pivot(p: Vec, from: number, to: number, side: number, u: number, offset = 0): Foot {
  const part = ease(u)
  const foot = sole(p, angle(from, to, part), side, offset * (1 - part))
  const lift = arc(part)
  foot.y += 0.092 * lift
  foot.pitch = 0.19 * lift
  foot.air = lift
  foot.contact = lift ? 0 : 1
  return foot
}

function opening(p: Vec, course: number, side: number, lead: number, time: number) {
  const n = Math.ceil(Math.abs(angle(standing, course, 1) - standing) / 1.15)
  const u = clamp((time - 65) / 668) * (n + 1)
  const first = (side === lead) === (n % 2 === 1)
  const i = first ? (u < 2 ? 0 : 2) : (u < 3 ? 1 : 3)
  const at = (k: number) => angle(standing, course, clamp(k / n))
  return pivot(p, at(i-1), at(i+1), side, u-i)
}

// At a corner the following paw has already caught up halfway through
// the turn. Leave it planted while the other one points down the street.
function nextStance(p: Vec, from: number, to: number, side: number, lead: number, sinceHit: number) {
  if (side === lead) return sole(p, angle(from, to, 0.5), side)
  if (from === to) return sole(p, from, side, back)
  return pivot(p, from, to, side, (sinceHit - 580) / 320, back)
}

function closing(p: Vec, from: number, side: number, lead: number, t: number) {
  const u = (t - 580) / 744
  const at = (k: number) => angle(from, standing, k / 3)
  if (side !== lead) return pivot(p, at(1), standing, side, u * 3 - 1)
  return u < 2 / 3 ? pivot(p, from, at(2), side, u * 3, back)
    : pivot(p, at(2), standing, side, u * 3 - 2)
}

// Pose is a function of public walk time. Rewinding, a skipped frame and
// joining mid-step all sample the same footprint and the same folding roof.
export function pose(c: City, path: number[], time: number, reduced: boolean): Pose {
  const route = [head(c), ...path]
  const at = (i: number) => point(route[i], ground(c, path, time, route[i], reduced))
  const done = contacts.filter((t) => t <= time).length
  if (path.length !== 3 || time < 0 || reduced || time >= animationMS) {
    const index = path.length === 3 ? done : 0
    const centre = at(index)
    return {
      centre, aim: centre, feet: [sole(centre, standing, -1), sole(centre, standing, 1)],
      yaw: standing, pelvis: standing, headTurn: 0, inertia: 0,
      roll: 0, pitch: 0, compression: 0, lift: 0, beat: 0,
      hit: 0, step: index - 1, gaze: 0, flash: 0, time,
    }
  }

  const step = time < contacts[0]+580 ? 0 : time < contacts[1]+580 ? 1 : 2
  const t = time - contacts[step]
  const a = at(step), b = at(step + 1)
  // A vacated roof springs up only after the rear foot has cleared it.
  if (step && t > 0) a.y = ground(c, path, contacts[step], route[step])
  const last = step === 2
  const courses = [standing, ...path.map((_, i) => look(at(i), at(i+1))), standing]
  const [prev, course, next] = courses.slice(step, step + 3)
  // Choose the starting foot once, then alternate. When possible, land
  // on the near side of a roof when the street leads away from the viewer.
  const target = path.findIndex((tile, i) => tile < route[i] && c.hotels.some(h => h.tile === tile))
  const priority = target < 0 ? 0 : target
  const near = Math.sin(0.59 - courses[priority+1]) < 0 ? -1 : 1
  const first = priority === 1 ? -near : near
  const lead = step === 1 ? -first : first

  // Eyes lead, shoulders wind through, hips settle. Use unwrapped angles
  // so a west-to-north corner goes a quarter turn, including on rewind.
  function heading(ms: number) {
    let v = standing
    for (let i = 0; i < 4; i++) {
      const start = i === 0 ? 130 : contacts[i-1] + 350
      v = angle(v, courses[i+1], ramp(ms, start, start + (i === 3 ? 956 : 700)))
    }
    return v
  }
  const yaw = heading(time)
  const pelvis = heading(time - 106)
  const headTurn = heading(time + 124) - yaw
  const inertia = yaw - 1.36 * heading(time - 160) + 0.36 * heading(time - 347)

  const stride = ramp(t, -750, 0)
  const lift = arc(stride)
  const beat = arc(ramp(t, 70, 552))
  const wind = arc(ramp(t, -995, -471))
  const hit = thump(t, 230, 64) * (1 - ramp(t, 369, 580))
  const weight = wind * 0.091 + hit * 0.157
  const progress = ramp(t, -526, 574)
  const roof = ground(c, path, contacts[step], path[step])
  const climb = ramp(roof - a.y, 0.02, 0.41)
  const reach = ramp(t, -623, -61) * (1 - ramp(t, 38, 509)) * climb
  const centre = between(a, b, progress - 0.151 * reach)
  const high = ramp(t, -636, -84)
  centre.y = mix(a.y, b.y, 0.51 * high + 0.49 * ramp(t, 26, 520))
  const rise = Math.max(0, b.y-a.y)
  const aim = between(a, b, progress)
  // The lens tracks the route, not each shoulder dip or collapsing floor.
  aim.y = mix(a.y, roof, 0.56 * high) * (1 - ramp(t, 0, 575)) + b.y * ramp(t, 0, 575)

  function shoe(side: number): Foot {
    const landing = side === lead
    if (t <= -750) return step === 0 ? opening(a, course, side, lead, time)
      : nextStance(a, prev, course, side, lead, t + contacts[step] - contacts[step-1])
    if (last && t >= 580) return closing(b, course, side, lead, t)

    const start = step === 0 ? sole(a, course, side) : nextStance(a, prev, course, side, lead, 960)
    const end = landing ? sole(b, course, side, back) : sole(b, angle(course, next, last ? 1/3 : 0.5), side)
    const air = landing ? lift : beat
    const f = landing ? ramp(t, -638, -66) : ramp(t, 86, 532)
    if (landing ? t >= 0 : t >= 552) return end
    if (!landing && t <= 70) return start
    const foot = between(start, end, f)
    if (landing) {
      // Clear the roof edge before lowering the entire sole onto it.
      foot.y = mix(a.y, Math.max(a.y,b.y) + 0.176, ramp(t, -750, -399))
      foot.y = mix(foot.y, b.y, ramp(t, -350, 0))
    } else {
      // The leading paw has already folded the destination. Do not pull
      // the trailing ankle up to a roof which is descending underneath it.
      foot.y = mix(a.y,b.y,f) + 0.208 * beat
    }
    return {
      ...foot, yaw: angle(start.yaw, end.yaw, f),
      pitch: (landing ? -0.29 : 0.37) * air,
      air, contact: 0, load: 0.5,
    }
  }
  const feet: [Foot, Foot] = [shoe(-1), shoe(1)]
  const balance = ramp(t,-980,-702) - ramp(t,-206,124)
  const shift = lead * (ramp(t,-70,127) - ramp(t,323,575) - balance)
  const turnWeight = feet[1].air - feet[0].air
  const sway = shift * 0.106 - turnWeight * 0.03 - lead * reach * 0.084
  centre.x += Math.cos(pelvis) * sway
  centre.z -= Math.sin(pelvis) * sway
  centre.y += lift * 0.075 - 0.337 * weight + beat * 0.039
  feet[0].load -= shift * 0.41 - turnWeight * 0.084
  feet[1].load = 1 - feet[0].load
  return {
    centre, aim, feet, yaw, pelvis, headTurn, inertia,
    roll: -sway * 0.9 + lead * hit * 0.08,
    pitch: 0.132 * lift + 0.128 * hit - 0.05 * beat - 0.076 * high * rise * (1 - ramp(t, 0, 530)),
    compression: weight, lift, beat, hit, step: done - 1,
    gaze: last ? ramp(t, 660, 1190) * (1 - ramp(t, 1700, 2200)) : 0,
    flash: last ? arc((t - 1400) / 200) : 0, time,
  }
}
