import {
  T,
  pi,
  group,
  lights,
  box,
  seatColors,
  sky,
  clean,
  rng,
  clamp,
  ease,
  shade,
  print,
  type Build,
  type V,
  type SetDesign,
} from '../atelier'
import { Blocks } from './voxel'
const white = '#fff7d7',
  cream = '#ffdfa3',
  wood = '#aa5840',
  dark = '#4c3550',
  aqua = '#217989',
  ink = '#213254'
function palm(m: Blocks, x: number, z: number, h: number, bend: number) {
  for (let i = 0; i < h; i++) {
    const a = x + bend * Math.round((i * i) / (h * 6))
    m.box(a, i, z, 2, 1, 2, i % 4 ? '#a95326' : '#e68537')
  }
  const a = x + bend * Math.round(h / 6)
  for (let b = 0; b < 9; b++) {
    const v = (b * pi * 2) / 9
    for (let r = 1; r < 11; r++) {
      const y = h + (b % 3) * 1.3 + Math.sin(r * 0.37) * 2.4 - r * r * 0.035
      const color = ['#66c538', '#188664', '#29af63', '#9ac83b'][b % 4]
      m.box(a + Math.sin(v) * r, y, z + Math.cos(v) * r, r < 9 ? 2 : 1, 1, r < 9 ? 2 : 1, color)
      if (r > 2 && r < 9)
        m.box(a + Math.sin(v) * r + (r % 2 ? 1 : -1), y - 0.7, z + Math.cos(v) * r + 1, 2, 1, 1, color)
    }
  }
  m.box(a - 1, h - 2, z, 2, 2, 2, '#763935')
  m.box(a + 1, h - 2, z + 1, 2, 2, 2, '#8e4625')
}
const scripts = [
  '111010010010111',
  '111001111100111',
  '111001111001111',
  '101101111001001',
  '111100111001111',
  '111100111101111',
]
function shop(m: Blocks, index: number, tier: number) {
  const color = ['#ff8b18', '#11b4bc', '#f34144', '#4380ed', '#7cba32', '#b258dd'][index]
  m.box(-10, 0, -8, 21, 2, 16, wood)
  m.box(-10, 2, -8, 21, 11, 15, cream)
  m.box(-8, 3, 7, 17, 9, 1, ink)
  for (const x of [-10, 9]) {
    m.box(x, 1, 7, 2, 13, 2, color)
    m.box(x, 1, 9, 2, 2, 1, white)
  }
  m.box(-9, 6, 9, 19, 1, 2, wood)
  m.box(-9, 2, 8, 19, 4, 1, color)
  for (let x = -8; x < 10; x += 3) m.box(x, 2, 9, 1, 4, 1, cream)
  for (let x = -10; x <= 10; x++)
    for (let j = 0; j < 7; j++) {
      const c = Math.floor((x + 10) / 3) % 2 ? white : color
      m.block(x, 14 - Math.floor(j * 0.5), 5 + j, c)
      if (j === 6) m.block(x, 10, 5 + j, c)
    }
  m.box(-11, 13, -9, 23, 2, 15, aqua)
  m.box(-11, 15, -9, 23, 1, 15, white)
  for (let j = 0; j < 4; j++) m.box(-10 + j * 2, 16 + j, -8 + j * 2, 21 - j * 4, 1, 13 - j * 4, color)
  m.box(-10, 13, 10, 7, 8, 2, dark)
  m.box(-10, 14, 12, 7, 7, 1, color)
  scripts[index].split('').forEach((q, i) => {
    if (q === '1') m.block((i % 3) - 8, 19 - Math.floor(i / 3), 13, white)
  })
  // Each rooftop is its own landmark, visible from the back of the queue.
  const coral = '#ef3928'
  if (index === 0) {
    for (let i = 0; i < 6; i++) m.disc(1, 19 + i, -1, 1 + Math.floor(i * 0.55), i % 2 ? '#e98b30' : '#b5572c')
    for (let i = 0; i < 8; i++) m.disc(1, 25 + i, -1, [4, 5, 5, 4, 4, 3, 2, 1][i], i < 3 ? '#fb75a6' : white)
    m.box(0, 33, -1, 2, 2, 2, coral)
  } else if (index === 1) {
    for (let i = 0; i < 7; i++) m.disc(0, 19 + i, -1, 3 + Math.floor(i / 3), white)
    m.disc(0, 26, -1, 5, white)
    m.disc(0, 27, -1, 4, '#51221c')
    m.box(4, 21, -1, 4, 1, 2, white)
    m.box(7, 22, -1, 1, 4, 2, white)
    m.box(5, 25, -1, 2, 1, 2, white)
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 6; i++) m.block(3 * j - 1 + Math.sin(i), 29 + i, -1, white)
  } else if (index === 2) {
    m.box(-4, 20, -3, 10, 5, 6, coral)
    for (const dir of [-1, 1]) {
      m.box(dir * 3, 25, 0, 2, 3, 2, white)
      m.box(dir * 3, 26, 2, 1, 2, 1, dark)
      m.box(dir * 7, 23, 0, 4, 3, 2, coral)
      m.box(dir * 7, 26, 0, 1, 2, 2, coral)
      m.box(dir * 7 + 3, 26, 0, 1, 2, 2, coral)
      for (let j = 0; j < 3; j++) m.line([dir * 4, 21, j - 2], [dir * 8, 18, j * 3 - 4], coral)
    }
  } else if (index === 3) {
    for (let j = 0; j < 6; j++) m.disc(0, 19 + j, 0, [7, 7, 6, 5, 3, 2][j], j % 2 ? white : color)
    m.box(-1, 25, -1, 3, 1, 3, white)
    m.block(0, 26, 0, coral)
  } else if (index === 4) {
    for (let j = 0; j < 8; j++)
      m.disc(0, 18 + j, -1, [3, 4, 5, 5, 5, 5, 4, 3][j], j % 2 ? '#f7ac14' : '#de7721')
    for (let i = -1; i <= 1; i++) m.line([0, 25, -1], [i * 4, 31 - Math.abs(i) * 2, 0], '#128c51', 2)
  } else {
    for (let i = 0; i < 15; i++)
      m.box(
        i - 7,
        18 + Math.round(Math.sqrt(49 - (7 - i) ** 2)),
        0,
        1,
        2 + Math.floor(Math.sqrt(49 - (7 - i) ** 2)),
        2,
        coral,
      )
    m.box(-1, 23, 2, 3, 3, 1, white)
  }
  for (let i = 0; i < 5; i++) {
    m.box(-7 + i * 2, 7, 9, 1, 2, 1, [white, '#ff6c48', aqua][i % 3])
    m.block(-7 + i * 2, 9, 9, white)
  }
  m.box(5, 7, 9, 2, 2, 1, '#ff844e')
  m.box(5, 9, 9, 1, 1, 1, white)
  m.box(-2, 7, 7, 4, 2, 1, '#f8ab75')
  m.box(-3, 9, 7, 6, 1, 1, white)
  for (let i = 0; i < tier; i++) {
    const x = i % 2 ? 13 : -13,
      z = 8 - 5 * Math.floor(i / 2)
    m.box(x, 0, z, 1, 6, 1, dark)
    m.box(x - 2, 6, z - 1, 5, 1, 3, white)
    m.box(x - 1, 7, z, 3, 1, 1, color)
    m.box(x - 1, 1, z + 2, 3, 1, 1, color)
  }
}
function umbrella(m: Blocks, x: number, z: number, c: string) {
  m.box(x, 0, z, 1, 9, 1, wood)
  for (let r = 4; r >= 0; r--) m.disc(x, 9 - Math.floor(r * 0.66), z, r, r % 2 ? white : c)
  for (const i of [-3, 2]) {
    m.box(x + i, 0, z + 2, 2, 1, 6, white)
    m.box(x + i, 1, z + 2, 2, 1, 2, c)
  }
}
function boat(m: Blocks, c: string) {
  m.box(-5, 0, -2, 11, 2, 5, c)
  m.box(-6, 2, -3, 13, 1, 7, white)
  for (let j = 1; j <= 6; j++) m.box(6 + j, 2, -3 + Math.floor(j / 2), 1, 1, 7 - 2 * Math.floor(j / 2), white)
  m.box(0, 2, 0, 1, 16, 1, wood)
  for (let i = 0; i < 13; i++) m.box(1, 4 + i, 0, Math.ceil((13 - i) * 0.54), 1, 1, i % 4 === 0 ? c : white)
  for (let i = 0; i < 10; i++)
    m.box(-1 - Math.ceil((10 - i) * 0.4), 4 + i, 0, Math.ceil((10 - i) * 0.4), 1, 1, '#fff6b8')
  m.box(1, 17, 0, 3, 1, 1, c)
}
function tourist(parent: T.Object3D, index: number, k: number) {
  const b = new Blocks(),
    c = seatColors[index]
  const skin = ['#df985b', '#ffca82', '#a45129'][(k + index) % 3]
  const root = group(parent),
    hip = group(root)
  const size = 0.064
  b.box(-2, 3, -1, 4, 4, 3, c)
  b.box(-2, 4, 1, 4, 1, 1, white)
  b.box(-2, 7, -2, 4, 4, 4, skin)
  b.box(-2, 9, 2, 4, 1, 1, dark)
  b.block(-2, 9, 2, '#2cbad3')
  b.block(0, 9, 2, '#2cbad3')
  b.block(-1, 8, 2, '#fd7b4c')
  b.box(-2, 10, -2, 4, 2, 4, k % 2 ? wood : '#59224a')
  if (k % 3 === 0) {
    b.box(-3, 11, -3, 6, 1, 7, white)
    b.box(-2, 12, -2, 4, 2, 4, c)
  } else if (k % 3 === 1) {
    b.box(-3, 11, -3, 6, 1, 6, '#ffb927')
    b.box(-2, 12, -2, 4, 2, 4, wood)
  } else {
    b.box(-1, 12, -1, 2, 2, 2, '#763135')
    b.box(-2, 11, -1, 4, 1, 4, '#ff6173')
  }
  b.box(-2, 3, -2, 4, 4, 1, '#a24b2c')
  b.box(-1, 5, -3, 2, 2, 1, '#ffbb36')
  b.build(hip, size * 0.5, 0, 0, size)
  const limbs = [-1, 1].map((side) => {
    const foot = new Blocks(),
      arm = new Blocks()
    foot.box(0, 0, -1, 1, 3, 2, dark)
    foot.box(0, 0, -1, 1, 1, 3, white)
    arm.box(0, -2, -1, 1, 4, 2, skin)
    arm.box(0, 0, -1, 1, 2, 2, c)
    return {
      foot: foot.build(root, side * 0.074, size * 0.5, 0, size),
      arm: arm.build(hip, side * 0.161, 0.343, 0, size),
    }
  })
  // Only a seated guest receives a towering scoop from the kiosk.
  const treat = new Blocks()
  treat.box(0, 0, 0, 1, 3, 1, '#e68c39')
  treat.box(-1, 3, -1, 3, 2, 3, k % 2 ? '#f8639e' : '#9ee86a')
  treat.box(-1, 5, -1, 3, 1, 3, cream)
  treat.block(0, 6, 0, '#ff334d')
  const cone = treat.build(hip, 0.21, 0.38, 0.2, size)
  // Feet counter-travel at ground speed in stance. Only the free foot lifts.
  function walk(metres: number, moving: boolean, turnedAway: boolean, time: number, served: number) {
    cone.visible = served > 0
    cone.scale.setScalar(size * served)
    const cycle = metres / 0.59 + k * 0.44
    let rise = 0
    limbs.forEach(({ foot, arm }, j) => {
      const u = (cycle + j * 0.5) % 1
      const lift = moving && u > 0.5 ? Math.sin((u - 0.5) * 2 * pi) : 0
      foot.position.y = size * 0.5 + 0.105 * lift
      foot.position.z = moving ? 0.1475 - 0.59 * (u <= 0.5 ? u : 1 - u) : 0
      arm.rotation.x = turnedAway
        ? -2.37 + 0.31 * Math.sin(time * 6 + j)
        : served && j === 1
          ? -1.68 * served
          : foot.position.z * 4.4
      rise += lift
    })
    hip.position.y = 0.034 * rise
    hip.rotation.z = turnedAway ? 0.09 * Math.sin(time * 4) : 0
  }
  return { root, walk }
}
// Arc length, rather than the number of corners, drives the walking cycle.
function promenade(path: T.Vector3[]) {
  const points = path.filter((p, j) => j === 0 || p.distanceToSquared(path[j - 1]) > 0.0001)
  const route = points.slice(1).map((p, j) => ({ from: points[j], to: p, length: p.distanceTo(points[j]) }))
  const length = route.reduce((s, x) => s + x.length, 0)
  return (position: T.Vector3, f: number) => {
    let remaining = length * f
    for (const leg of route) {
      if (remaining <= leg.length || leg === route.at(-1)) {
        position.lerpVectors(leg.from, leg.to, Math.min(1, remaining / leg.length))
        return { distance: length * f, heading: Math.atan2(leg.to.x - leg.from.x, leg.to.z - leg.from.z) }
      }
      remaining -= leg.length
    }
    position.copy(points[0])
    return { distance: 0, heading: 0 }
  }
}
const beach: Build = (scene) => {
  sky(scene, '#71d9f4', '#fff0ad')
  scene.fog = new T.FogExp2('#ffedc4', 0.009)
  const random = rng(384)
  const sun = lights(scene, '#defaff', '#ffcca6', 0.99, '#fff1cb', [-10, 19, 7], 2.55, 14)
  const backdrop = group(scene)
  const water = box(backdrop, '#0eacbf', 0, -0.32, -8, 155, 0.45, 127)
  water.receiveShadow = true
  const glitter = new T.InstancedMesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshBasicMaterial({ color: '#fff8ca', transparent: true, opacity: 0.63 }),
    380,
  )
  backdrop.add(glitter)
  const stripes = Array.from({ length: 380 }, () => [
    random() * 48 - 24,
    random() * 48 - 30,
    random() * 4,
    random() * 0.72,
  ])
  const mat = new T.Matrix4(),
    size = new T.Vector3(),
    quat = new T.Quaternion(),
    pos = new T.Vector3()
  const beach = new Blocks()
  // A low island with a block-by-block foam fringe.
  for (let x = -64; x <= 64; x++)
    for (let z = -42; z <= 43; z++) {
      const d =
        Math.hypot(x / 61, z / 39) + Math.sin(z * 0.29 + x * 0.18) * 0.025 + 0.018 * Math.sin(0.62 * x)
      if (d > 1.06) continue
      if (d > 0.998) {
        if (random() > 0.14) beach.block(x, 0, z, '#85eade')
        continue
      }
      beach.block(x, 0, z, d > 0.969 ? '#e1ffed' : '#eda656')
      if (d > 0.95) continue
      beach.block(x, 1, z, d > 0.91 ? '#ffcd79' : '#ffd489')
      if (d > 0.89) continue
      beach.block(
        x,
        2,
        z,
        Math.abs(z) < 5 || Math.abs(x) < 4
          ? x % 5
            ? '#bc7356'
            : '#864234'
          : random() < 0.94
            ? '#ffe094'
            : '#ffd682',
      )
    }
  for (let z = 20; z <= 58; z++) {
    beach.box(-5, 2, z, 11, 1, 1, z % 4 ? '#c48159' : '#a9674d')
    if (!(z % 5)) for (const x of [-5, 5]) beach.box(x, 0, z, 1, 5, 1, wood)
  }
  for (const x of [-49, 47]) for (const z of [-8, 8]) umbrella(beach, x, z, x < 0 ? '#fa4e44' : '#0e9ca4')
  beach.build(scene, 0, 0, 0)
  const palms = new Blocks()
  for (const [x, z, h, tilt] of [
    [-50, -12, 29, 1],
    [-45, -16, 24, -1],
    [40, -18, 27, 1],
    [49, -10, 21, -1],
    [-21, -28, 25, -1],
    [17, -27, 21, 1],
    [-44, 13, 18, -1],
    [45, 16, 18, 1],
  ])
    palm(palms, x, z, h, tilt)
  palms.build(scene, 0, 0.42, 0)
  for (let i = 0; i < 9; i++) {
    const island = new Blocks()
    island.disc(0, 0, 0, 15, cream)
    island.disc(0, 1, 0, 12, '#65bb57')
    palm(island, 1, -1, 20, 1)
    palm(island, -5, 2, 14, -1)
    island.build(scene, i * 6 - 23, 0, -15 - random() * 9, 0.21)
  }
  const wheel = group(scene, -7, 4, -5.7)
  const ferris = new Blocks()
  for (let i = 0; i < 120; i++) {
    const t = (i * pi) / 60
    ferris.block(14 * Math.cos(t), 14 * Math.sin(t), 0, white)
    if (i % 15 === 0) ferris.line([0, 0, 0], [14 * Math.cos(t), 14 * Math.sin(t), 0], white)
  }
  ferris.disc(0, 0, 0, 2, '#ffdf3f')
  ferris.build(wheel)
  const stools = Array.from({ length: 8 }, (_, i) => box(wheel, seatColors[i], 0, 0, 0, 0.53, 0.42, 0.49))
  for (const x of [-1, 1]) {
    const support = new Blocks()
    support.line([x * 7, 0, 0], [0, 24, 0], dark, 2)
    support.build(scene, -7, 0, -6)
  }
  const sailing = [-1, 1].map((side) => {
    const m = new Blocks()
    boat(m, side === 1 ? '#ee5341' : aqua)
    return m.build(scene, side * 11, 0, side === 1 ? -6 : 1, 0.21)
  })
  const booths = group(scene),
    foreground = group(scene),
    people = group(scene),
    walkers: {
      model: ReturnType<typeof tourist>
      follow: ReturnType<typeof promenade>
      delay: number
      refused: boolean
      owner: number
    }[] = [],
    takings: T.Group[] = []
  let last = '',
    previousAge = 0
  const spot = (i: number, n: number): V => {
    if (i === 4 && n === 5) return [4.65, 0.48, 1.88]
    return [((i % 3) - 1) * 4.65, 0.48, i < 3 ? -2.6 : 1.88]
  }
  const stage: SetDesign = {
    focus: [0, 1.52, -0.65],
    eye: [2.1, 13.3, 17],
    span: 12.35,
    width: 16.4,
    drift: 0.38,
    update(v) {
      const n = v?.seats.length ?? 5,
        levels = v?.world.marks ?? [1, 2, 0, 1, 1],
        key = n + '|' + levels.join()
      // Above the roofs of the second row, everyone must see the rear promenade.
      const wide = v && n > 3
      stage.eye = wide ? [2.4, 20.7, 12.35] : [2.1, 13.3, 17]
      stage.focus = wide ? [0, 1.24, 0.63] : [0, 1.52, -0.65]
      stage.span = wide ? 14.3 : 12.35
      if (key !== last) {
        clean(booths)
        clean(foreground)
        last = key
        for (let i = 0; i < n; i++) {
          const p = spot(i, n),
            m = new Blocks()
          shop(m, i, levels[i])
          const row = i >= 3 ? foreground : booths
          m.build(row, ...p)
          shade(row, p[0], 0.409, p[2], 5, 4, 0.65)
        }
        const deco = new Blocks()
        if (n < 6) umbrella(deco, 0, 12, '#e94f3f')
        if (n < 5) umbrella(deco, 24, 14, '#FFA25B')
        if (n < 4) umbrella(deco, -24, 14, '#fa6586')
        deco.build(foreground, 0, 0.475, 0)
      }
      clean(people)
      foreground.position.y = 0
      previousAge = 0
      walkers.length = 0
      takings.length = 0
      for (let i = 0; i < n; i++) {
        const a = spot(i, n),
          b = spot(v?.world.routes?.[i] ?? i, n)
        if (v?.result && v.world.props?.[i]) {
          const sign = group(people, a[0], 2.03, a[2] + 1.97)
          box(sign, '#453323', 0, 0, 0, 1.8, 0.78, 0.18)
          box(sign, '#ffb316', -0.55, 0, 0.16, 0.34, 0.4, 0.13)
          box(sign, '#fff196', -0.59, 0.04, 0.23, 0.13, 0.22, 0.03)
          print(sign, v.world.props[i], 0.23, 0, 0.12, 1.07, 0.66, '#fff5c5')
          sign.rotation.x = -0.47
          takings.push(sign)
        }
        const arrived = v?.world.served?.[i] ?? Infinity
        for (let j = 0; j < Number(v?.world.cast?.[i] ?? 5); j++) {
          const model = tourist(people, i, j),
            offset = ((j % 4) - 1.5) * 0.49
          // Use the two promenades and the alleys between stalls, in either direction.
          const sx = a[0] + offset,
            dx = b[0] + (i - (n - 1) / 2) * 0.46 + ((j % 2) - 0.5) * 0.2
          const lane = (p: V) => p[2] + 2.53 + 0.06 * (i - (n - 1) / 2)
          const start = new T.Vector3(sx, 0.5, a[2] + 2.26 + Math.floor(j / 4) * 0.43)
          const path = [start, new T.Vector3(sx, 0.5, lane(a))]
          if (a[2] !== b[2]) {
            const alley = (a[0] + b[0] < 0 || (a[0] + b[0] === 0 && i % 2) ? -1 : 1) * 2.325
            path.push(new T.Vector3(alley, 0.5, lane(a)), new T.Vector3(alley, 0.5, lane(b)))
          }
          path.push(
            new T.Vector3(dx, 0.5, lane(b)),
            new T.Vector3(dx, 0.5, b[2] + 2.04 + Math.floor(j / 2) * 0.29),
          )
          // A full café leaves the excess group outside, facing the quay.
          if (j >= arrived) path.push(new T.Vector3(dx, 0.5, lane(b) + 0.54 + (j - arrived) * 0.08))
          walkers.push({
            model,
            follow: promenade(path),
            refused: j >= arrived,
            owner: i,
            delay: 0.065 * j + 0.019 * i,
          })
        }
      }
      sun.intensity = v?.world.variant === 2 ? 1.1 : 1.97
    },
    tick(t, a, v) {
      foreground.position.y = 0
      const turn = 1 - Math.exp(-22 * Math.max(0, a - previousAge))
      previousAge = a
      wheel.rotation.z = t * 0.155
      stools.forEach((s, i) => {
        const u = (i * pi) / 4
        s.position.set(Math.cos(u) * 2.24, Math.sin(u) * 2.24, 0)
        s.rotation.z = -wheel.rotation.z
      })
      sailing.forEach((s, i) => {
        s.position.y = Math.sin(t * 2 + i) * 0.075
        s.rotation.z = Math.sin(t + i) * 0.06
        s.position.x = (i ? 1 : -1) * (10.7 + Math.sin(t * 0.38 + i) * 1.72)
      })
      stripes.forEach(([x, z, phase, w], i) => {
        const s = 0.45 + 0.45 * Math.sin(t * 2 + phase * 18)
        pos.set(x + Math.sin(t + phase) * 0.24, -0.07, z)
        size.set(w * s + 0.05, 0.028, 0.08)
        glitter.setMatrixAt(i, mat.compose(pos, quat, size))
      })
      glitter.instanceMatrix.needsUpdate = true
      takings.forEach((g, i) => g.scale.setScalar(Math.max(0.001, ease((a - 2.85 - i * 0.04) * 2.5))))
      walkers.forEach(({ model, follow, delay, refused }, i) => {
        const f = v?.result ? clamp((a - delay) / 2.18) : 0
        const { distance, heading } = follow(model.root.position, f)
        const walking = f > 0 && f < 1
        model.root.position.y = 0.401
        const served = v?.result && !refused ? ease((a - delay - 2.18) / 0.28) : 0
        const rest = f && !refused ? Math.PI * (1 - served) : Math.sin(i + t * 0.42) * 0.28
        const angle = walking ? heading : rest
        const previous = model.root.rotation.y
        model.root.rotation.y =
          previous + Math.atan2(Math.sin(angle - previous), Math.cos(angle - previous)) * turn
        model.walk(distance, walking, refused && f === 1, t, served)
      })
    },
    shot(a, v) {
      if (!v.result || !walkers.length) return
      const guide =
        walkers.find((w) => w.owner === v.mine && w.refused) ?? walkers.find((w) => w.owner === v.mine)
      if (!guide) return
      const q = guide.model.root.position
      const mix = ease(a / 0.73) * ease((3.84 - a) / 0.72)
      // Lower the downstage scenery out of shot like a theatre set while
      // looking into the rear counter. Never hide a player or change a path.
      const rear = ease((3.36 - q.z) / 1.84)
      foreground.position.y = -6.7 * ease(mix * 1.6) * rear
      return {
        focus: [q.x * 0.94, 1.08, q.z - 0.22],
        direction: [0.48 - 0.58 * ease(a / 3.2), 0.34, 1],
        width: 6.2,
        span: 4.32,
        mix,
      }
    },
  }
  return stage
}
export default beach
