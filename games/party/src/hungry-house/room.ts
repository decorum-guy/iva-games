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
  turned,
  curve,
  pi,
  canvas,
  finish,
  halo,
  motes,
  rng,
  ease,
  snap,
  shade,
  clean,
  type Build,
} from '../atelier'
import { guest } from './guests'
const walnut = '#492119',
  night = '#100e19',
  bone = '#fff1ca'
const dining: Build = (s, master) => {
  const random = rng(282)
  s.background = new T.Color('#170f1c')
  s.fog = new T.FogExp2('#1b111f', 0.021)
  lights(s, '#8c96ce', '#f18b60', 0.56, '#ffd3a0', [4, 8, 6], 1.12)
  s.environmentIntensity = 0.29
  const frame = group(s),
    gold = brass(),
    old = brass('#8a4823'),
    oak = finish(walnut, 0.41),
    veneer = finish('#672d22', 0.31)
  const pattern = canvas(256, 256, (g) => {
    g.fillStyle = '#153238'
    g.fillRect(0, 0, 256, 256)
    for (const x of [0, 128, 256])
      for (const y of [0, 128, 256]) {
        g.save()
        g.translate(x, y)
        for (let j = 0; j < 4; j++) {
          g.rotate(pi / 2)
          g.strokeStyle = '#465849'
          g.lineWidth = 2
          g.beginPath()
          g.moveTo(0, 62)
          g.quadraticCurveTo(32, 44, 31, 20)
          g.quadraticCurveTo(9, 12, 0, 62)
          g.stroke()
          g.fillStyle = '#324745'
          g.beginPath()
          g.ellipse(6, 23, 4, 16, 0.22, 0, 2 * pi)
          g.fill()
        }
        g.restore()
      }
  })
  pattern.wrapS = pattern.wrapT = T.RepeatWrapping
  pattern.repeat.set(10, 4)
  const pane = (moon: boolean) =>
    canvas(384, 660, (g) => {
      const gradient = g.createLinearGradient(0, 0, 0, 660)
      gradient.addColorStop(0, '#1c2748')
      gradient.addColorStop(0.59, '#5a9dc0')
      gradient.addColorStop(1, '#bbb8af')
      g.fillStyle = gradient
      g.fillRect(0, 0, 384, 660)
      g.fillStyle = '#fff9ce'
      g.beginPath()
      if (moon) g.arc(139, 232, 65, 0, pi * 2)
      g.fill()
      for (let j = 0; j < 60; j++) {
        const x = random() * 420,
          y = 260 + random() * 260
        g.fillStyle = j < 26 ? '#3e5a80' : '#21324c'
        g.fillRect(x - 2, y, 4, 490)
        for (let k = 0; k < 8; k++) {
          const a = y + k * 31,
            b = 14 + k * 6
          g.beginPath()
          g.moveTo(x, a)
          g.lineTo(x - b, a + 79)
          g.lineTo(x + b, a + 79)
          g.fill()
        }
      }
      for (let i = 0; i < 200; i++) {
        g.fillStyle = 'rgba(222,246,255,.32)'
        g.fillRect(random() * 384, random() * 660, 1 + random() * 2, random() * 28)
      }
    })
  box(frame, new T.MeshStandardMaterial({ map: pattern }), 0, 4.2, -6.61, 32, 12, 0.24)
  box(frame, oak, 0, -0.165, 0, 32, 0.3, 25)
  for (let i = -6; i <= 6; i++) {
    const x = 2.41 * i
    box(frame, oak, x, 1.3, -6.3, 2.4, 2.6, 0.24, 0.055)
    box(frame, veneer, x, 1.28, -6.1, 2.05, 2.18, 0.18, 0.12)
    box(frame, oak, x, 1.28, -5.985, 1.89, 2.04, 0.062, 0.025)
  }
  for (const y of [0.23, 2.55, 2.73, 7.92, 8.06]) {
    box(frame, oak, 0, y, -6.06, 31, 0.18, 0.76, 0.045)
    box(frame, gold, 0, y + 0.045, -5.65, 31, 0.044, 0.069)
  }
  for (const i of [-1, 0, 1]) {
    const x = i * 6.28
    const glass = plate(frame, new T.MeshBasicMaterial({ map: pane(!i) }), x, 4.94, -6.11, 3.8, 5.75)
    glass.scale.x = i === 1 ? -0.99 : 1
    glass.material.side = T.DoubleSide
    for (let j = -2; j <= 2; j++)
      box(frame, night, x + j * 0.93, 4.96, -5.98, j === 0 ? 0.146 : 0.085, 5.85, 0.14)
    for (let j = -2; j <= 2; j++) box(frame, night, x, 4.88 + j * 1.14, -5.97, 3.8, 0.07, 0.17)
    for (const r of [1.71, 1.85, 1.98]) ring(frame, r === 1.85 ? gold : walnut, x, 5.82, -5.91, r, 0.073, pi)
    for (let j = 1; j < 6; j++) {
      const a = (j * pi) / 6
      rod(frame, night, [x, 5.82, -5.86], [x + Math.cos(a) * 1.75, 5.82 + Math.sin(a) * 1.75, -5.86], 0.043)
    }
    ring(frame, old, x, 5.82, -5.87, 0.55, 0.067)
    for (const side of [-1, 1]) {
      for (let k = 0; k < 6; k++) {
        const tx = x + side * (1.22 + k * 0.155)
        curve(
          frame,
          k % 2 ? '#68142b' : '#450e27',
          [
            [tx - side * 0.55, 8, -5.53],
            [tx + side * 0.27, 5.7, -5.6],
            [tx + side * 0.48, 4.42, -5.59],
            [tx + side * 0.03, 2.45, -5.42],
          ],
          0.21,
          12,
        )
      }
      box(frame, gold, x + side * 2.08, 4.48, -5.37, 1.22, 0.13, 0.22, 0.059)
    }
    box(frame, veneer, x, 2.48, -5.6, 4.75, 0.22, 1.06, 0.062)
  }
  for (const i of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const x = i * (3.25 + j * 5.25)
      for (const side of [-1, 1]) {
        const u = x + side * 0.78
        cone(frame, oak, u, 4.77, -5.65, 0.147, 6.6, 0.157)
        for (let k = 0; k < 6; k++)
          cone(frame, k % 2 ? gold : oak, u, [1, 2.9, 3.05, 6.15, 7.24, 7.4][k], -5.65, 0.21, 0.115)
      }
      for (let y = 2.89; y < 7.5; y += 0.8) {
        box(frame, veneer, x, y, -5.72, 1.56, 0.092, 0.56)
        for (let b = 0; b < 8; b++) {
          const h = 0.38 + 0.284 * random()
          const xx = x - 0.57 + 0.158 * b
          box(
            frame,
            ['#47352c', '#712331', '#3c5a51', '#72482c', '#1e2639'][Math.floor(random() * 5)],
            xx,
            y + 0.059 + h / 2,
            -5.65,
            0.149,
            h,
            0.31,
          )
          box(frame, gold, xx, y + 0.126, -5.48, 0.145, 0.024, 0.021)
        }
      }
    }
    const x = i * 7.52
    box(frame, oak, x, 2, -1, 0.76, 9, 1.45, 0.13)
    for (const y of [0.25, 2.35, 2.58, 5.01, 6.02, 6.26]) box(frame, old, x, y, -1, 0.92, 0.16, 1.6, 0.04)
  }
  const slab = group(frame, 0, 0, 0.59)
  for (const [y, h, r, m] of [
    [1.63, 0.24, 4.62, oak],
    [1.77, 0.08, 4.795, gold],
    [1.868, 0.15, 4.84, veneer],
    [1.949, 0.024, 4.72, old],
    [1.966, 0.018, 4.595, oak],
  ] as const)
    cone(slab, m, 0, y, 0, r, h, r, 72).scale.z = 0.613
  const tableTex = canvas(512, 512, (g) => {
    g.fillStyle = '#8c1f34'
    g.fillRect(0, 0, 512, 512)
    g.strokeStyle = '#eeaa58'
    for (const x of [16, 30, 482, 496]) {
      g.beginPath()
      g.moveTo(x, 0)
      g.lineTo(x, 512)
      g.stroke()
    }
    for (let y = 0; y < 560; y += 126)
      for (let x = 74; x < 480; x += 92) {
        g.save()
        g.translate(x, y)
        g.rotate(pi / 4)
        g.strokeRect(-15, -15, 30, 30)
        g.restore()
      }
  })
  tableTex.wrapT = T.RepeatWrapping
  tableTex.repeat.y = 3
  plate(frame, new T.MeshStandardMaterial({ map: tableTex }), 0, 1.985, 0.6, 1.72, 5.76).rotation.x = -pi / 2
  const flames: T.Mesh[] = [],
    glows: T.Sprite[] = []
  function candle(p: T.Object3D, x: number, y: number, z: number, h: number, r = 0.073) {
    cone(p, bone, x, y + h * 0.5, z, r, h, r * 0.95, 14)
    cone(p, old, x, y + 0.05, z, r * 1.45, 0.078)
    const flame = ball(p, lit('#ffe6a3'), x, y + h + 0.104, z, 0.046, 0.128, 0.045, 10)
    flames.push(flame)
    glows.push(halo(p, x, y + h + 0.105, z + 0.023, 0.97, '#ff912a', 0.67))
  }
  function stem(x: number, z: number) {
    const p = group(frame, x, 1.98, z)
    turned(
      p,
      gold,
      0,
      0,
      0,
      [
        [0, 0],
        [0.26, 0.025],
        [0.26, 0.075],
        [0.104, 0.126],
        [0.07, 0.2],
        [0.075, 0.71],
        [0.132, 0.82],
        [0.102, 0.9],
      ],
      18,
    )
    candle(p, 0, 0.85, 0, 0.55)
    for (const i of [-1, 1]) {
      curve(
        p,
        gold,
        [
          [0, 0.46, 0],
          [0.31 * i, 0.35, 0],
          [0.384 * i, 0.632, 0.075],
        ],
        0.047,
      )
      candle(p, i * 0.384, 0.63, 0.075, 0.41)
    }
    point(p, '#ff8531', 0, 1.33, 0.2, 2.1, 4)
  }
  for (const i of [-1, 1]) {
    stem(3.21 * i, 0.18)
    for (const z of [-0.61, 1.83]) {
      const x = i * (z < 0 ? 1.82 : 2.55)
      shade(frame, x, 1.98, z, 1.79, 1.43)
      turned(frame, bone, x, 1.98, z, [
        [0, 0],
        [0.48, 0.01],
        [0.69, 0.097],
        [0.646, 0.134],
        [0.45, 0.072],
        [0, 0.06],
      ])
      ring(frame, gold, x, 2.097, z, 0.622, 0.016).rotation.x = -pi / 2
      for (let j = 0; j < 2; j++) {
        const xx = x + (0.746 + j * 0.132) * i
        rod(frame, gold, [xx, 2.01, z - 0.472], [xx, 2.011, z + 0.452], 0.029)
        box(frame, gold, xx, 2.023, z - 0.29, 0.069, 0.021, 0.28, 0.009)
      }
      const gx = x - 0.59 * i,
        gz = z - 0.47
      turned(
        frame,
        gold,
        gx,
        1.986,
        gz,
        [
          [0, 0],
          [0.178, 0.01],
          [0.12, 0.05],
          [0.031, 0.109],
          [0.026, 0.321],
          [0.17, 0.43],
          [0.176, 0.65],
          [0.145, 0.65],
          [0.13, 0.48],
          [0, 0.44],
        ],
        18,
      )
      cone(frame, '#660c27', gx, 2.571, gz, 0.141, 0.02)
    }
    for (let j = 0; j < 5; j++) candle(frame, 5.32 * i + i * j * 0.35, 2.621, -5.19, 0.25 + random() * 0.55)
  }
  const cover = group(s, 0, 2.01, 0.54)
  turned(
    cover,
    brass('#ccb18e'),
    0,
    0,
    0,
    [
      [0.75, 0],
      [0.775, 0.05],
      [0.726, 0.093],
      [0.671, 0.37],
      [0.542, 0.55],
      [0.265, 0.72],
      [0.028, 0.77],
    ],
    42,
  )
  for (const y of [0.066, 0.74])
    ring(cover, gold, 0, y, 0, y > 0.4 ? 0.204 : 0.752, 0.035).rotation.x = -pi / 2
  ball(cover, old, 0, 0.839, 0, 0.112)
  shade(frame, 0, 2, 0.56, 2, 2)
  const chandelier = group(s, 0, 6.83, -0.18)
  turned(chandelier, old, 0, -1.37, 0, [
    [0, 0],
    [0.074, 0.12],
    [0.15, 0.22],
    [0.1, 0.38],
    [0.22, 0.48],
    [0.24, 0.57],
    [0.12, 0.64],
    [0.068, 1.5],
    [0.09, 3.5],
  ])
  for (let j = 0; j < 10; j++) {
    const branch = group(chandelier)
    branch.rotation.y = j * pi * 0.2
    curve(
      branch,
      gold,
      [
        [0.01, -0.72, 0],
        [0.42, -1.02, 0],
        [0.85, -1.16, 0],
        [1.11, -0.84, 0],
      ],
      0.045,
    )
    curve(
      branch,
      old,
      [
        [0.04, 0.47, 0],
        [0.48, -0.4, 0],
        [1.11, -0.79, 0],
      ],
      0.022,
    )
    candle(branch, 1.11, -0.87, 0, 0.32, 0.052)
    cone(branch, brass('#e6c6a9'), 0.92, -1.324, 0, 0, 0.28, 0.064, 6)
  }
  bake(chandelier)
  bake(cover)
  bake(frame)
  point(s, '#ffba58', 0, 4.93, -0.33, 11.6, 9)
  point(s, '#73bcff', 0, 4.72, -4.68, 27, 9)
  const dust = motes(s, [15, 6, 6], 260, '#ffe182', 0.056)
  dust.position.y = 3
  const rain = group(s, 0, 4.9, -5.8)
  const streaks = new T.InstancedMesh(
    new T.BoxGeometry(0.012, 0.216, 0.012),
    new T.MeshBasicMaterial({ color: '#bee4ff', opacity: 0.43, transparent: true }),
    76,
  )
  rain.add(streaks)
  const matrix = new T.Matrix4(),
    drops = Array.from({ length: 76 }, (_, j) => [
      ((j % 3) - 1) * 6.28 + random() * 3.43 - 1.715,
      random() * 6,
    ])
  const diners = group(s),
    chairs = [-1, 1, 0].map((i) => {
      const a = group(s, i * 2.4, 0, -2.05 + (i ? 0.34 : 0))
      a.rotation.y = -i * 0.21
      a.add(master.clone())
      return a
    })
  const cast: { actor: ReturnType<typeof guest>; x: number; y: number; z: number; side: number }[] = []
  let last = ''
  return {
    focus: [0, 3.02, -0.48],
    eye: [0, 5.45, 17],
    span: 7.54,
    width: 11.86,
    drift: 0.38,
    update(v) {
      const house = v?.world.cast ?? ['wolf', 'wolf', 'alpha'],
        friends = v?.world.props ?? ['owl', 'fox']
      const key = [...house, '/', ...friends].join()
      if (key === last) return
      last = key
      clean(diners)
      cast.length = 0
      const seat = (id: string, x: number, z: number, side: number, y = 1.665, size = 1) => {
        const actor = guest(diners, id)
        actor.root.rotation.y = -Math.sign(x) * (Math.abs(x) > 3 ? 0.72 : 0.249)
        actor.root.scale.setScalar(size)
        cast.push({ actor, x, y, z, side })
      }
      seat(house[0], -2.37, -1.76, 0)
      seat(house[1], 2.37, -1.76, 0)
      if (house.length > 2) seat(house[2], 0, -2.02, 1)
      for (const dir of [-1, 1]) seat(friends[dir < 0 ? 0 : 1], dir * 4.68, -0.08, -1, 1.51, 1.13)
      const allocated = [...house.slice(3), ...friends.slice(2)]
      allocated.forEach((id, j) => {
        const x = (j - (allocated.length - 1) / 2) * 0.572
        const z = 2.92 - Math.abs(x) * 0.17
        cone(diners, j < house.length - 3 ? '#8f213a' : '#187565', x, 2.067, z, 0.272, 0.124, 0.234, 24)
        cone(diners, gold, x, 2.148, z, 0.245, 0.05, 0.255, 24)
        seat(id, x, z, 2, 2.197, 0.248)
      })
      for (let j = 0; j < (v?.world.marks?.[0] ?? 0); j++) {
        const key = group(diners, (j - 2) * 0.456, 2.041, 1.63)
        key.rotation.x = -pi / 2
        ring(key, gold, 0, -0.17, 0, 0.117, 0.037)
        rod(key, gold, [0, -0.051, 0], [0, 0.289, 0], 0.033)
        box(key, gold, 0.045, 0.244, 0, 0.111, 0.075, 0.061)
      }
    },
    tick(t, a, v) {
      chandelier.rotation.z =
        Math.sin(t * 0.67) * 0.035 + (v?.result ? Math.sin(a * 6) * 0.165 * Math.exp(-a * 1.9) : 0)
      dust.rotation.y = t * 0.043
      dust.position.y = 3 + Math.sin(t * 0.3) * 0.28
      drops.forEach(([x, y], j) => {
        const r = (t * 4 + y) % 5.1
        matrix.makeTranslation(x - r * 0.04, 2.7 - r, 0)
        streaks.setMatrixAt(j, matrix)
      })
      streaks.instanceMatrix.needsUpdate = true
      flames.forEach((o, j) => {
        o.scale.y = 0.12 + 0.026 * Math.sin(t * 7.6 + j * 27)
        o.rotation.z = 0.14 * Math.sin(t * 6 + j)
        glows[j].material.opacity = 0.69 + Math.sin(t * 5 + j) * 0.11
      })
      const applause = v?.result ? ease((a - 0.08) * 2.3) : 1
      chairs[2].position.z = -2.05 - (1 - applause) * 1.64
      cover.position.y = 2.01 + (v?.result ? ease(a * 2) * (1 - ease(a - 1)) * 0.21 : 0)
      cover.rotation.z = v?.result ? Math.sin(a * 4) * Math.exp(-a * 2) * 0.19 : 0
      cast.forEach(({ actor, x, y, z, side }, j) => {
        const yaw = Math.sin(t * 0.84 + j * 4.6)
        const high = side === 1 ? snap(a * 1.32) : 1
        if (side === 2) actor.root.scale.setScalar(0.248 * snap((a - 0.08 * j) * 1.8))
        actor.root.position.set(
          x,
          y +
            0.025 * Math.sin(t * 2 + j) +
            (side === 0 && v?.result?.positive === false ? 0.245 * applause : 0) -
            (1 - high) * 1.15,
          z - (side === 1 ? 1.64 * (1 - applause) : 0),
        )
        actor.head.rotation.y = yaw * 0.133 + (side === 0 && v?.result ? -Math.sign(x) * 0.44 * applause : 0)
        actor.head.rotation.z = Math.cos(t * 1.12 + j) * 0.067
        actor.head.rotation.x = 0.021 + Math.sin(t * 0.92 + j) * 0.066
        for (const [i, ear] of actor.ears.entries())
          ear.rotation.z = (i ? 1 : -1) * (-0.34 + 0.16 * Math.pow(0.5 + 0.5 * Math.sin(t * 3 + j + i), 8))
        for (const eye of actor.lids)
          eye.scale.y = 1 - 0.96 * Math.pow(0.5 + 0.5 * Math.cos(t * 1.61 - j * 2.6), 100)
      })
    },
  }
}
export default dining
