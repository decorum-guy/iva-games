import type { Object3D } from 'three'
import { neighbours } from '../core/board'
import { arc, contacts, foldAt, hotelHeight, mix, point, ramp, thump } from './motion'
import type { Hotel } from '../core/city'
import { Kit, brass, dark, group, ink, ivory, paint, pi, plaster, type XYZ } from './kit'
import { umbrellas } from './pier'

const mahogany = '#8b473e'
const seaGlass = '#477f97'

function facade(owner: number, upstairs: boolean, parent: Object3D) {
  const shape = new Kit()
  const face = paint[owner], trim = ink[owner]
  const width = upstairs ? 0.531 : 0.588
  const depth = upstairs ? 0.492 : 0.562
  const front = depth / 2
  // Arcaded sun hotel, yacht club, a mint conservatory and a lilac villa.
  shape.block(plaster[owner], [0, 0.145, 0], [width, 0.294, depth], owner === 0 ? 0.044 : 0.015)
  shape.block(ivory, [0, 0.278, 0], [width + 0.052, 0.038, depth + 0.052], 0.012)
  shape.block(trim, [0, 0.021, 0], [width + 0.04, 0.042, depth + 0.038], 0.014)
  shape.block(ivory, [0, 0.038, 0], [width + 0.04, 0.015, depth + 0.038])
  for (const i of [-1, 0, 1]) {
    const x = 0.169 * i
    const door = !upstairs && !i
    shape.block(trim, [x, door ? 0.118 : 0.146, front], [0.115, door ? 0.239 : 0.173, 0.031], 0.012)
    shape.block(door ? mahogany : seaGlass, [x, 0.141, front + 0.017], [0.084, 0.134, 0.009])
    shape.block(ivory, [x, 0.155, front + 0.025], [0.086, 0.012, 0.011])
    if (owner !== 0 || !door) shape.block(ivory, [x, 0.143, front + 0.027], [0.009, 0.132, 0.01])
    if (owner === 1) shape.barrel(trim, [x, 0.216, front + 0.003], 0.056, 0.056, 0.022, 14, [pi/2, 0, 0])
    if (door) shape.barrel(brass, [x + 0.031, 0.105, front + 0.031], 0.009, 0.009, 0.022, 6, [pi / 2, 0, 0])
    for (const s of [-1, 1]) {
      const wall = s * width / 2
      if (owner === 0) {
        shape.block(trim, [wall, 0.154, x], [0.031, 0.119, 0.155])
        shape.block(seaGlass, [wall * 1.058, 0.153, x], [0.012, 0.087, 0.136])
      } else {
        const height = owner === 2 ? 0.159 : 0.136
        shape.block(dark, [wall, 0.143, x], [0.023, height, 0.084])
        shape.block('#45758b', [wall + s * 0.013, 0.141, x], [0.008, height - 0.025, 0.066])
        if (owner === 1) {
          shape.barrel(dark, [wall, 0.203, x], 0.043, 0.043, 0.027, 12, [0, 0, pi / 2])
          for (const v of [-1, 1]) shape.block(face, [wall + s * 0.009, 0.147, x + v * 0.057], [0.021, 0.15, 0.023])
        }
      }
      shape.block(ivory, [wall + s * 0.019, 0.068, x], [0.043, 0.025, 0.125])
      shape.block(ivory, [wall + s * 0.022, 0.156, x], [0.013, 0.118, 0.008])
      shape.block(face, [x + 0.067 * s, 0.146, front + 0.009], [0.025, 0.154, 0.025])
      if (owner === 3 && !i) shape.block(ivory, [wall + s*0.022, 0.223, 0], [0.018, 0.08, 0.08], 0, [pi/4, 0, 0])
    }
  }
  for (const s of [-1, 1]) {
    if (owner === 2) {
      shape.barrel(ivory, [0.241 * s, 0.138, front + 0.046], 0.019, 0.025, 0.25, 10)
      shape.block(ivory, [s * width * 0.537, 0.228, 0], [0.055, 0.029, 0.492])
    } else if (owner === 3) {
      shape.barrel(face, [0.254 * s, 0.137, front * 0.808], 0.057, 0.057, 0.256, 8)
      shape.barrel(ivory, [0.254 * s, 0.235, front * 0.808], 0.074, 0.059, 0.052, 8)
    } else if (owner === 0) {
      shape.barrel(ivory, [0.244 * s, 0.145, front * 0.804], 0.036, 0.036, 0.256, 10)
    }
  }
  const floor = shape.mesh(upstairs ? 'Gallery' : 'Lobby', parent)
  const glow = new Kit()
  for (const i of [-1,0,1]) {
    const x = 0.169 * i
    if (i || upstairs) glow.block('#ffde82', [x,0.141,front + 0.023], [0.081,0.13,0.003])
    for (const s of [-1,1]) {
      glow.block('#ffe4a3', [s*(width / 2 + (owner ? 0.018 : 0.024)),0.148,x],
        [0.002, owner === 0 ? 0.083 : 0.09, owner ? 0.062 : 0.121])
    }
  }
  const lights = glow.mesh('Lamp light',floor)
  lights.castShadow = false
  lights.material.emissive.set('#ffd854')
  lights.material.emissiveIntensity = 0.94
  const awning = new Kit()
  const stripes = owner === 2 ? 5 : owner === 0 ? 7 : 9
  for (let j = 0; j < stripes; j++) {
    const w = 0.548 / stripes, i = j - (stripes - 1) / 2
    const stripe = j % 2 ? ivory : face
    const lip = owner === 1 ? 0.069 - 0.002 * i * i : owner === 0 ? 0.043 : 0.067
    const rot = owner === 0 ? 0.16 : owner === 2 ? 0.49 : 0.385
    awning.block(stripe, [i * w, -0.024, lip], [w + 0.0007, 0.024, 0.132], 0, [rot, 0, 0])
    if (owner === 1) awning.bead(stripe, [i * w, -0.055, lip + 0.052], [w * 0.513, 0.027, 0.016])
    else if (owner === 3) awning.barrel(stripe, [i * w, -0.063, lip + 0.053], 0.037, 0, 0.039, 4)
    else awning.block(stripe, [i * w, -0.048, lip + 0.054], [w, 0.049, 0.019])
  }
  awning.mesh('Striped awning', floor, [0, 0.27, front - 0.014])
  const balcony = new Kit()
  balcony.block(ivory, [0, 0, 0.061], [0.487, 0.025, 0.133], 0.009)
  balcony.block(face, [0, 0.069, 0.128], [0.495, 0.016, 0.014])
  for (let i = -4; i <= 4; i++) balcony.block(i % 2 ? trim : face, [i*0.057, 0.036, 0.127], [0.011, 0.072, 0.011])
  for (const v of [-1,1]) {
    balcony.block(mahogany, [v * 0.191, 0.053, 0.135], [0.092, 0.045, 0.039])
    for (let i = -1; i < 2; i++) {
      balcony.bead('#428249', [v*0.194+i*0.025, 0.082, 0.135], [0.023,0.024,0.022])
      balcony.bead(i % 2 ? '#f65e66' : brass, [v*0.194+i*0.022, 0.099, 0.145], [0.012,0.013,0.013])
    }
  }
  balcony.mesh('Opening balcony', floor, [0, 0.064, front])
  return floor
}

function sunDeck(parent: Object3D, owner: number) {
  const cap = new Kit()
  const face = paint[owner]
  cap.block(ink[owner], [0, -0.084, 0], [0.693, 0.051, 0.651], 0.017)
  cap.block(face, [0, -0.049, 0], [0.677, 0.069, 0.628], owner === 0 ? 0.034 : 0.017)
  cap.block(ivory, [0, -0.02, 0], [0.575, 0.019, 0.502], 0.008)
  cap.block(face, [0, -0.011, 0], [0.54, 0.019, 0.461], 0.011)
  for (const i of [-1, 1]) for (const j of [-1, 1]) {
    const x = 0.292 * i, z = 0.267 * j
    cap.barrel(owner === 0 ? ivory : brass, [x, -0.012, z], 0.014, 0.026, 0.027, 8)
  }
  if (owner === 0) {
    for (let i = -1; i < 2; i++) {
      const z = i * 0.082
      for (let j = -4; j < 4; j++) {
        const at = (u: number): XYZ => [u * 0.044, 0.008, z + Math.sin(u * 0.91) * 0.022]
        cap.line(ivory, at(j), at(j + 1), 0.017, 6)
      }
    }
  } else if (owner === 1) {
    for (let i = 0; i < 8; i++) {
      const a = i * pi / 4
      cap.bead(ivory, [Math.sin(a) * 0.133, 0.008, Math.cos(a) * 0.133],
        [0.024, 0.013, 0.043], [0,a,0])
    }
    cap.barrel(ivory, [0, 0.006, 0], 0.099, 0.102, 0.013, 20)
    cap.barrel(brass, [0, 0.016, 0], 0.067, 0.067, 0.014, 18)
  } else if (owner === 2) {
    for (const x of [-1, 0, 1]) cap.barrel(ivory, [x * 0.076, 0.007, x ? 0.018 : -0.069], 0.081, 0.081, 0.013, 14)
    cap.block(ivory, [0, 0.008, 0.104], [0.049, 0.016, 0.11])
  } else {
    cap.block(ivory, [0, 0.006, 0], [0.255, 0.012, 0.255], 0, [0,pi/4,0])
    cap.block(brass, [0, 0.014, 0], [0.129, 0.012, 0.129], 0, [0,pi/4,0])
  }
  return cap.mesh('Sun deck', parent)
}
function cornice(parent: Object3D, owner: number, nights: number) {
  const cap = new Kit()
  // A new enamel star on the cornice for each night at the seaside.
  for (let k = 0; k < nights; k++) {
    const x = (k - (nights - 1) / 2) * 0.112
    cap.barrel(ink[owner], [x, -0.027, 0.318], 0.042, 0.042, 0.013, 8, [pi/2,0,0])
    cap.block('#ffcf42', [x, -0.027, 0.327], [0.047,0.047,0.009],0,[0,0,pi/4])
    cap.bead('#fff2cc', [x, -0.026, 0.332], [0.012,0.012,0.008])
  }
  return cap.mesh('Evenings by the sea', parent)
}

function visitor(owner: number, number: number, judge = false) {
  const k = new Kit()
  const skin = ['#ffc17c', '#a65335', '#f69562', '#cf713b'][(number + 2 * owner) % 4]
  const hat = [brass, '#71d6c9', '#ec7354', '#faf3c6'][(number + owner) % 4]
  k.bead(paint[owner], [0, 0.037, 0], [0.04, 0.054, 0.034])
  k.bead(skin, [0, 0.104, 0], [0.048, 0.052, 0.047])
  for (const s of [-1,1]) {
    k.bead(dark, [s*0.02, 0.111, 0.042], [0.016, 0.012, 0.009])
    k.line(skin, [s*0.022, 0.043, 0], [s*0.056, 0.059, 0.033], 0.014)
    k.bead(skin, [s*0.05, 0.064, 0.041], [0.015,0.015,0.017])
  }
  k.barrel(hat, [0, 0.14, 0], 0.065, 0.067, 0.012, 14)
  k.barrel(hat, [0, 0.154, 0], 0.032, 0.045, 0.027, 10)
  if (!judge) {
    k.block(dark, [0, 0.063, 0.059], [0.083, 0.054, 0.042])
    k.barrel(ivory, [0, 0.065, 0.084], 0.019, 0.019, 0.025, 10, [pi/2,0,0])
  }
  return k
}

function jury(parent: Object3D, hotel: Hotel) {
  const booth = group('Safe viewing box', parent)
  const k = visitor(hotel.owner, 2, true)
  k.block(ink[hotel.owner], [0,-0.062,0], [0.164,0.122,0.149],0.017)
  k.block(ivory, [0,0,0], [0.177,0.038,0.166],0.012)
  for (let i=-1; i<=1; i++) k.block(paint[hotel.owner], [0.058*i,-0.055,0.068], [0.029,0.068,0.025])
  k.mesh('Dignified guest', booth)
  const score = new Kit()
  score.line(mahogany, [0,0,0], [0,0.21,0], 0.013)
  score.block(ink[hotel.owner], [0,0.229,0], [0.234,0.161,0.041],0.02)
  score.block(ivory, [0,0.229,0.018], [0.211,0.138,0.023],0.009)
  score.block(dark, [-0.047,0.229,0.035], [0.023,0.093,0.011])
  score.block(dark, [-0.059,0.263,0.035], [0.024,0.021,0.011])
  score.bead(dark, [0.033,0.229,0.034], [0.042,0.051,0.011])
  score.bead(ivory, [0.033,0.229,0.043], [0.018,0.03,0.011])
  score.mesh('Ten out of ten', booth, [0.057,0.057,0.043])
  return booth
}

function reaction(booth: Object3D) {
  const card = booth.getObjectByName('Ten out of ten')!
  return (t: number, reduced: boolean) => {
    const rise = ramp(t, 164, 382) * (1 - ramp(t, 1660, 1970))
    booth.visible = rise > 0
    if (!booth.visible) return
    booth.position.set(0.436, 0.153, 0.246)
    booth.rotation.y = 0.46
    booth.scale.setScalar((0.425 + 0.945 * rise))
    card.scale.y = reduced ? 1 : ramp(t, 396, 599) * (1 - ramp(t, 1532, 1689))
    card.rotation.z = -0.276 + (reduced ? 0 : thump(t - 566, 258, 69) * 0.304)
  }
}

// Each stage owns one shelf of immutable painted parts. Plots can move,
// gain a second storey and be rebuilt from a replay without recreating
// the same geometry or keeping a detached animated object alive.
export function hotelParts(shelf: Object3D) {
  const parts = new Map<string, Object3D>()
  return (key: string, parent: Object3D, make: (storage: Object3D) => Object3D) => {
    let source = parts.get(key)
    if (!source) {
      source = make(shelf)
      parts.set(key, source)
    }
    const model = source.clone(true)
    parent.add(model)
    return model
  }
}

export function resort(parent: Object3D, hotel: Hotel, nights: number, copy: ReturnType<typeof hotelParts>,
  stage?: (base:Object3D, hotel:Hotel) => void) {
  const { owner, tile, floors } = hotel
  const p = point(tile)
  const base = group('Hotel' + hotel.id, parent, [p.x, 0.035, p.z])
  const roof = hotelHeight(hotel) - base.position.y
  copy('steps', base, (s) => new Kit()
    .block('#ce8748', [0, 0.013, 0], [0.706, 0.027, 0.678], 0.013)
    .block('#ffda93', [0, 0.021, 0], [0.691, 0.023, 0.664], 0.011)
    .mesh('Steps', s))
  const decks = Array.from({ length: floors }, (_, i) => {
    const floor = copy('floor' + owner + i, base, (s) => facade(owner, !!i, s))
    const balconyMesh = floor.getObjectByName('Opening balcony')!
    return { floor, balconyMesh, front:balconyMesh.position.z,
      lights:floor.getObjectByName('Lamp light')!, sunshade:floor.getObjectByName('Striped awning')! }
  })
  const lid = copy('lid' + owner, base, (s) => sunDeck(s, owner))
  if (nights) copy('stars' + owner + nights, lid, (s) => cornice(s, owner, nights))
  const shade = copy('parasol' + owner, base, (s) => {
    const shadeMaker = new Kit()
    umbrellas(shadeMaker, 0, 0, 0, 0.119, paint[owner])
    return shadeMaker.mesh('Parasol', s)
  })
  const rate = reaction(copy('jury' + owner, base, (s) => jury(s, hotel)))
  const guests = Array.from({ length: 3 }, (_, i) => {
    const row = decks[(i + 1) % floors]
    const figure = copy('visitor' + owner + i, row.floor, (s) => visitor(owner, i).mesh('Window guest', s))
    return { row, figure }
  })
  stage?.(base,hotel)
  return (path: number[], time: number, reduced: boolean, dusk = false) => {
    const step = path.indexOf(tile)
    const fold = foldAt(step, time, reduced)
    const touch = step >= 0 ? time - contacts[step] : -Infinity
    const seen = path.findIndex((t) => neighbours[t].includes(tile))
    const cheer = seen >= 0 ? time - contacts[seen] : -Infinity
    const crowd = ramp(cheer, 0, 289) * (1 - ramp(cheer, 1330, 1770)) * (1 - ramp(touch, -453,-113))
    const shake = reduced ? 0 : thump(touch + 511, 233, 18)
    // The lower level slides first. The upper one follows, with striped
    // awnings splaying outward so the two compressed storeys stay visible.
    const bottom = floors === 2 ? Math.min(1, fold * 1.415) : fold
    const top = 2 * fold - bottom
    let y = 0.028
    for (const [i, row] of decks.entries()) {
      row.lights.visible = dusk
      const tuck = i ? top : bottom
      const { floor, sunshade, balconyMesh } = row
      floor.position.set(shake * 0.019 + (i ? 1 : -1) * 0.045 * tuck, y, (i ? 0.058 : 0.133) * tuck)
      floor.scale.set(1 + 0.18 * tuck, Math.max(0.048, 1 - tuck), 1 + 0.155 * tuck)
      balconyMesh.scale.z = 0.374 + 0.584 * crowd
      balconyMesh.position.z = row.front - 0.014 + 0.022 * crowd
      const wave = reduced ? 0 : arc((cheer - i * 122) / 507)
      balconyMesh.rotation.x = wave * 0.247 - 0.246 * tuck
      sunshade.rotation.x = -crowd * 0.396 - 0.151 * wave + shake * 0.16 - 0.282 * tuck
      sunshade.scale.z = 1 + fold * 0.825
      y += 0.301 * floor.scale.y
    }
    const position = mix(roof, 0.03, fold)
    lid.position.set(0, position, 0.009 * shake)
    lid.scale.set(1 + 0.207 * fold, 1 - fold * 0.89, 1 + 0.194 * fold)
    lid.rotation.z = shake * 0.048
    const jump = reduced || touch >= 1320 ? 0 : ramp(touch, 0, 1300)
    // In the air the parasol separates from the roof. It parks out of view
    // before growing back in the holder on the recovered roof.
    const v = arc(jump)
    shade.position.set(-0.219 - jump * 0.777 - v * 0.447,
      position + v * 1.225 + jump * 0.073, -0.164 + v * 0.542)
    shade.rotation.z = jump * pi * 2.45
    shade.scale.setScalar(touch > 0 ? (1 - ramp(touch, 820, 1270)) + ramp(touch, 1930, 2280) : 1)
    rate(touch, reduced)
    for (const [i, { row, figure }] of guests.entries()) {
      const t = cheer - i * 93
      const pop = ramp(t, 6, 250) * (1 - ramp(t, 1140, 1470)) * crowd
      const bob = reduced ? 0 : thump(t - 317, 366, 88)
      figure.visible = fold < 0.381 && (pop > 0 || i === 1)
      if (!figure.visible) continue
      const size = 0.757 + 0.289 * pop
      figure.scale.set(size, size, size)
      figure.position.set((i - 1) * 0.148, 0.063 + bob * 0.023 + 0.021 * pop, row.front + 0.017 + pop * 0.063)
      figure.rotation.z = bob * 0.203
    }
  }
}
