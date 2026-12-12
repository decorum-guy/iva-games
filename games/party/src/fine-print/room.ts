import {
  T,
  box,
  ball,
  rod,
  group,
  lights,
  point,
  ring,
  bake,
  plate,
  lit,
  brass,
  cone,
  pi,
  canvas,
  finish,
  halo,
  shade,
  clean,
  print,
  curve,
  turned,
  clamp,
  snap,
  rng,
  motes,
  type Build,
} from '../atelier'
import { barrister } from './notary'
const cream = '#fcd397',
  olive = '#15352f',
  black = '#1b1220',
  leather = '#491c28'
const office: Build = (s, master) => {
  const random = rng(14),
    frame = group(s),
    gold = brass(),
    bronze = brass('#8e4b21'),
    oak = finish('#422023', 0.39),
    rosewood = finish('#6b3028', 0.337)
  s.environmentIntensity = 0.33
  s.background = new T.Color('#1e0e16')
  s.fog = new T.FogExp2('#1b0711', 0.017)
  lights(s, '#ebc4ae', '#c03730', 0.717, '#ffd7af', [-4, 8, 7], 1.26)
  box(frame, oak, 0, 4, -6.2, 36, 14, 0.62)
  for (let i = -5; i <= 5; i++) {
    const x = i * 2.85
    for (let j = 0; j < 7; j++) {
      const y = 1 + j * 1.044
      box(frame, rosewood, x, y, -5.54, 2.822, 0.151, 1.46, 0.047)
      box(frame, gold, x, y, -4.78, 2.822, 0.044, 0.038)
      if (Math.abs(i) > 0 && Math.abs(i) < 3 && j >= 2) {
        let xx = x - 1.32
        for (let k = 0; k < 11; k++) {
          const w = 0.12 + random() * 0.15,
            h = 0.485 + random() * 0.389
          const col = ['#982026', '#384534', '#a35e27', '#57273a', '#243041'][Math.floor(random() * 5)]
          box(frame, col, xx + w / 2, y + 0.08 + h / 2, -5.28, w - 0.013, h, 0.58, 0.035)
          for (const dz of [0, 0.071])
            box(frame, bronze, xx + w / 2, y + 0.15 + dz, -4.977, w - 0.02, 0.02, 0.025)
          if (random() < 0.66) box(frame, bronze, xx + w / 2, y + h - 0.056, -4.967, 0.078, 0.115, 0.03)
          xx += w
        }
      } else {
        box(frame, rosewood, x, y + 0.51, -5.077, 2.75, 0.841, 0.417, 0.047)
        box(frame, oak, x, y + 0.51, -4.84, 2.39, 0.62, 0.067, 0.028)
        box(frame, gold, x, y + 0.53, -4.77, 1.03, 0.417, 0.081, 0.032)
        box(frame, cream, x, y + 0.53, -4.715, 0.787, 0.269, 0.035)
        ball(frame, black, x, y + 0.289, -4.736, 0.171, 0.09, 0.151)
      }
    }
    box(frame, oak, x + 1.41, 4.24, -4.82, 0.198, 8.084, 0.233, 0.06)
  }
  const emblem = group(frame, -0.66, 4.606, -4.4)
  for (const [r, m] of [
    [2.381, bronze],
    [2.22, oak],
    [1.95, gold],
  ] as const)
    ring(emblem, m, 0, 0, 0, r, 0.067)
  for (let j = 0; j < 56; j++) {
    const t = (j * pi) / 28
    box(emblem, gold, 2.1 * Math.sin(t), 2.1 * Math.cos(t), 0.037, 0.034, 0.169, 0.052).rotation.z = -t
  }
  const desk = group(frame, 0, 1.443, 1.481)
  box(desk, oak, 0, -0.8, 0, 24, 1.44, 6)
  box(desk, rosewood, 0, -0.094, 0, 24, 0.24, 6.17, 0.094)
  box(desk, gold, 0, -0.104, 3.073, 24, 0.042, 0.04)
  box(desk, leather, 0, 0.057, 0, 8.33, 0.092, 4.45, 0.039)
  box(desk, gold, 0, 0.115, 0, 8.077, 0.033, 4.24, 0.015)
  box(desk, olive, 0, 0.141, 0, 7.991, 0.036, 4.144, 0.016)
  const archive = group(desk, -0.24, 0.171, 0.56)
  archive.rotation.y = -0.173
  const sheet = canvas(512, 670, (g) => {
    g.fillStyle = '#ffe2a8'
    g.fillRect(0, 0, 512, 670)
    g.strokeStyle = '#733126'
    for (const n of [11, 22]) g.strokeRect(n, n, 512 - 2 * n, 670 - 2 * n)
    g.fillStyle = '#552222'
    g.textAlign = 'center'
    g.font = 'italic 53px Georgia'
    g.fillText('Ad infinitum', 256, 100)
    for (let j = 0; j < 20; j++) {
      let x = 51
      for (let k = 0; k < 6; k++) {
        const w = 18 + random() * 45
        g.fillRect(x, 143 + j * 19, w, random() * 2 + 1)
        x += w + 9
      }
    }
    for (let j = 0; j < 21; j++) {
      g.beginPath()
      g.moveTo(81, 571)
      g.bezierCurveTo(117 + random() * 61, 488 + random() * 57, 141 + random() * 52, 682, 208, 569)
      g.stroke()
    }
  })
  for (let i = 0; i < 5; i++)
    box(archive, i % 2 ? cream : '#b99159', 0, 0.008 * i, 0, 2.37, 0.012, 2.737, 0.005).rotation.y =
      (4 - i) * 0.019
  plate(archive, new T.MeshStandardMaterial({ map: sheet }), 0, 0.043, 0, 2.37, 2.737).rotation.x = -pi / 2
  const wax = group(archive, 0.708, 0.07, 0.852)
  for (let j = 0; j < 15; j++) {
    const angle = (j * pi) / 7.5
    ball(
      wax,
      '#be1730',
      0.236 * Math.sin(angle),
      0,
      0.236 * Math.cos(angle),
      0.089 + random() * 0.071,
      0.058,
      0.103,
      12,
    )
  }
  cone(wax, '#c91b29', 0, 0.034, 0, 0.26, 0.086)
  ring(wax, bronze, 0, 0.082, 0, 0.182, 0.014).rotation.x = -pi / 2
  const clerk = barrister(s)
  const stamp = group(s, 2.24, 1.614, 1.84)
  stamp.add(master)
  stamp.scale.setScalar(0.767)
  function stack(x: number, z: number, n: number) {
    for (let j = 0; j < n; j++) {
      const g = group(desk, x, 0.17 + j * 0.297, z)
      g.rotation.y = 0.27 * random() - 0.12
      box(g, cream, 0, 0.137, 0, 1.73, 0.218, 1.151, 0.022)
      for (const y of [0.022, 0.262]) box(g, j % 2 ? leather : olive, 0, y, 0, 1.846, 0.067, 1.24, 0.017)
      box(g, j % 2 ? leather : olive, 0, 0.139, 0.581, 1.833, 0.248, 0.096, 0.043)
      for (const side of [-0.68, -0.52, 0.68]) box(g, gold, side, 0.135, 0.637, 0.049, 0.245, 0.031)
      box(g, bronze, 0, 0.135, 0.631, 0.41, 0.109, 0.032)
    }
  }
  stack(-4.42, -0.19, 3)
  stack(4.01, -0.63, 4)
  const lamp = group(desk, -3.96, 1.021, -0.131)
  turned(lamp, bronze, 0, 0, 0, [
    [0, 0],
    [0.52, 0.01],
    [0.552, 0.08],
    [0.26, 0.126],
    [0.138, 0.256],
    [0.078, 0.349],
    [0.078, 1.293],
    [0.171, 1.45],
    [0, 1.62],
  ])
  for (const x of [-0.87, 0.87])
    curve(
      lamp,
      gold,
      [
        [0, 1.12, 0],
        [x, 1.53, 0],
        [x, 1.99, 0],
      ],
      0.04,
    )
  const bell = group(lamp, 0, 1.92, 0)
  bell.rotation.x = 0.25
  const green = new T.MeshPhysicalMaterial({
    color: '#009876',
    roughness: 0.22,
    clearcoat: 1,
    emissive: '#006f3c',
    emissiveIntensity: 0.42,
  })
  box(bell, green, 0, 0, 0, 1.803, 0.86, 1.04, 0.34)
  box(bell, lit('#ffe6a3'), 0, -0.359, 0, 1.52, 0.27, 0.937, 0.117)
  rod(lamp, gold, [-0.684, 1.619, 0.24], [-0.687, 0.941, 0.24], 0.017)
  ball(lamp, gold, -0.682, 0.918, 0.24, 0.064)
  point(lamp, '#ffe294', 0.21, 1.138, 0, 8, 5)
  halo(lamp, 0, 1.431, 0, 2.06, '#ffc460', 0.4)
  const quill = group(desk, 3.921, 1.353, -0.728)
  turned(quill, black, 0, 0, 0, [
    [0, 0],
    [0.364, 0.04],
    [0.351, 0.366],
    [0.186, 0.437],
    [0.18, 0.53],
    [0, 0.54],
  ])
  for (const y of [0.104, 0.395]) ring(quill, gold, 0, y, 0, 0.342, 0.032).rotation.x = pi / 2
  const pen = group(quill, 0, 0.491, 0)
  pen.rotation.z = -0.42
  rod(pen, gold, [0, 0, 0], [0, 2.29, 0], 0.041, 0.008)
  for (let i = 0; i < 18; i++)
    for (const side of [-1, 1]) {
      const y = 0.44 + 0.092 * i,
        r = 0.195 * Math.sin((i * pi) / 18)
      const vane = ball(pen, side === 1 ? cream : '#df9e73', r * side, y, 0, r, 0.28, 0.036, 9)
      vane.rotation.z = -side * 0.59
    }
  for (const i of [-1, 1]) {
    const light = group(frame, i * 4.239, 4.399, -3.175)
    point(light, '#ff760e', 0, 0, 0, 12, 6)
    halo(light, 0, 0, 0.38, 2.2, '#ff790f', 0.73)
    cone(light, gold, 0, -0.495, 0, 0.081, 0.683, 0.246)
    ball(light, lit('#ffeab2'), 0, 0.011, 0, 0.194, 0.36, 0.176)
  }
  point(s, '#ff7538', 0.65, 4.717, -2.14, 16, 6)
  point(s, '#ffbf6a', 1.18, 3.123, 2.37, 4.1, 5)
  shade(desk, 1.891, 0.165, 0.466, 1.89, 1.47)
  wax.removeFromParent()
  bake(wax)
  bake(frame)
  archive.add(wax)
  const contact = wax.getWorldPosition(new T.Vector3())
  const dust = motes(s, [11, 6, 9], 206, '#ffb355', 0.069)
  dust.position.y = 3
  const fine = group(s, 0, 0, 0)
  let sealed = false
  return {
    focus: [0, 2.66, 0],
    eye: [0, 7.264, 14],
    span: 6.93,
    width: 8.432,
    drift: 0.145,
    update(v, l) {
      clean(fine)
      sealed = !!v?.result
      const clauses = v?.world.marks ?? []
      const forever = v?.world.props?.includes('1') && clauses.includes(0)
      for (let j = 0; j < clauses.length; j++) {
        const f = group(fine, -2.951 + 0.057 * j, 1.681 + j * 0.062, 2.081)
        box(f, cream, 0, 0, 0, 1.11, 0.042, 1.432, 0.021)
        cone(f, '#ac1635', 0.278, 0.037, 0.474, 0.143, 0.081)
        f.rotation.y = random() * 0.633
      }
      if (forever || clauses.includes(0)) {
        for (let i = 0; i < (forever ? 20 : 4); i++) {
          const date = group(
            fine,
            2.847 + 0.4 * Math.sin(i * 1.33),
            1.69 + i * 0.154,
            2.196 + 0.31 * Math.cos(i),
          )
          box(date, '#ffdfb2', 0, 0, 0, 0.642, 0.03, 0.69)
          print(date, l ? 'SAT' : 'СБ', 0, 0.023, 0, 0.45, 0.273, '#cf1521').rotation.x = -pi / 2
          date.rotation.y = i * 0.743
        }
      }
    },
    tick(t, a, v) {
      clerk(t, a, !!v?.result?.positive)
      dust.rotation.y = t * 0.025
      const move = sealed ? smooth((a - 0.1) / 0.39) - smooth((a - 0.83) / 0.43) : 0
      const lift = sealed
        ? smooth(a / 0.28) - smooth((a - 0.44) / 0.16) + smooth((a - 0.71) / 0.21) - smooth((a - 1.05) / 0.39)
        : 0
      stamp.position.set(
        2.24 + (contact.x - 2.24) * move,
        1.614 + (contact.y + 0.071 - 1.614) * move + lift * 0.81,
        1.84 + (contact.z - 1.84) * move,
      )
      stamp.rotation.z = -Math.sin(move * pi) * 0.19
      wax.visible = !v || (sealed && a >= 0.6)
      if (sealed) wax.scale.setScalar(Math.max(0.01, snap((a - 0.59) * 2.65)))
      else wax.scale.setScalar(1)

      fine.rotation.y = Math.sin(t) * 0.002
    },
  }
}
const smooth = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v))
export default office
