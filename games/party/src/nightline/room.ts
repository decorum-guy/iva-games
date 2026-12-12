import {
  T,
  ball,
  bake,
  box,
  brass,
  canvas,
  cone,
  curve,
  finish,
  group,
  halo,
  lights,
  lit,
  motes,
  pi,
  point,
  print,
  put,
  ring,
  rng,
  rod,
  turned,
  type Build,
  type Surface,
} from '../atelier'
// The cab is a separate group so a future GLB can replace it without touching the running gear.
const room: Build = (s) => {
  const rand = rng(881)
  s.fog = new T.FogExp2(0x235378, 0.029)
  s.background = canvas(32, 512, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 512)
    for (const [k, c] of [
      [0, '#061439'],
      [0.46, '#1863a3'],
      [0.66, '#ffb687'],
      [1, '#153151'],
    ] as const)
      sky.addColorStop(k, c)
    g.fillStyle = sky
    g.fillRect(0, 0, 32, 512)
  })
  lights(s, '#b3dfff', '#b68355', 1.45, '#ffd3a0', [-6, 10, 5], 3.55)
  put(new T.DirectionalLight('#91deff', 4.5), s, 4, 5, -4)
  const gold = brass('#ffc16b'),
    red = finish('#a22c24', 0.36, 0.25),
    iron = finish('#1b2b3b', 0.34, 0.6),
    steel = finish('#9fb6c3', 0.31, 0.72),
    green = finish('#096575', 0.28, 0.6),
    light = lit('#ffdfa0', 1.3),
    black = finish('#071328', 0.44, 0.15)
  const moon = ball(s, lit('#ffe6ae'), -0.18, 4.72, -10.8, 1.56, 1.56, 1.56, 48)
  halo(s, moon.position.x, moon.position.y, moon.position.z, 10, '#78cbff', 0.7)
  const stars = motes(s, [69, 15, 12], 880, '#e0f8ff', 0.11)
  stars.position.set(6, 7, -13)
  const land = group(s)
  for (let p = 0; p < 3; p++)
    for (let j = 0; j < 39; j++) {
      const x = j * 1.35 - 19,
        z = -19 + 5 * p + rand() * 2,
        h = 6 + rand() * 4 + Math.sin(j * 0.5) * 1.5 - 1.6 * p
      const mass = group(land, x, -6, z)
      mass.scale.x = 1.6
      cone(mass, ['#48688b', '#274976', '#153659'][p], 0, h / 2, 0, 2.1, h, 0.07, 6)
      if (p === 0) cone(mass, '#a5e0fc', 0, h * 0.864, 0, 0.68, h * 0.3, 0, 6)
    }
  for (let j = 0; j < 126; j++) {
    const x = rand() * 44 - 14,
      z = -4 - rand() * 3,
      h = 1 + rand() * 3 + Math.sin(0.36 * x)
    for (let q = 0; q < 3; q++)
      cone(
        land,
        q ? '#0c2e45' : '#132d41',
        x,
        -3 + h * (0.4 + q * 0.17),
        z,
        0.23 + h * 0.068 - q * 0.09,
        h * 0.58,
        0,
        7,
      )
  }
  bake(land)
  const bridge = group(s)
  box(bridge, black, 0, -0.52, 0, 56, 0.41, 2.45)
  for (const z of [-0.67, 0.67]) box(bridge, steel, 0, -0.098, z, 55, 0.16, 0.13, 0.024)
  for (let j = -55; j < 55; j++) {
    box(bridge, '#704431', j * 0.5, -0.227, 0, 0.24, 0.14, 2)
    box(bridge, gold, j * 0.5, -0.52, 1.24, 0.12, 0.064, 0.03)
    if (j % 6 === 0) {
      box(bridge, '#1c303e', j * 0.5, -2, 0, 0.8, 3, 2.05)
      box(bridge, '#34445c', j * 0.5, -0.85, 0, 1.3, 0.24, 2.35)
    }
  }
  bake(bridge)
  const train = group(s),
    body = group(train),
    wheels: T.Group[] = []
  function wheel(x: number, z: number, r: number) {
    const o = group(train, x, r - 0.014, z)
    const flip = Math.sign(z)
    ring(o, steel, 0, 0, 0, r - 0.044, 0.04)
    ring(o, red, 0, 0, 0, r - 0.093, 0.052)
    for (let j = 0; j < 7; j++) box(o, red, 0, 0, 0, 0.053, 1.75 * r, 0.074).rotation.z = (j * pi) / 7
    rod(o, iron, [0, 0, -0.095], [0, 0, 0.095], r * 0.25)
    rod(o, gold, [0, 0, 0], [0, 0, flip * 0.14], r * 0.16)
    box(o, gold, 0, r * 0.48, flip * 0.09, 0.093, 0.092, 0.042, 0.016)
    bake(o)
    wheels.push(o)
  }
  const wheelBase = [-0.91, 0.3, 1.51]
  for (const z of [-0.66, 0.66]) {
    for (const x of wheelBase) wheel(x, z, 0.58)
    for (const x of [-2.64, -1.96, 2.37, 3.04]) wheel(x, z, 0.319)
  }
  box(body, iron, 0, 0.75, 0, 6.43, 0.44, 1.28, 0.1)
  box(body, red, 0.08, 1.083, 0, 6.78, 0.18, 1.84, 0.045)
  box(body, gold, 0.08, 1.184, 0, 6.8, 0.048, 1.87, 0.02)
  const drum = (col: Surface, x: number, length: number, r: number) =>
    rod(body, col, [x - length / 2, 1.985, 0], [x + length / 2, 1.985, 0], r, r, 52)
  drum(green, -0.18, 4.75, 0.812)
  drum(iron, -2.433, 1.02, 0.824)
  for (const x of [-2.93, -2.07, -1.88, -1.01, -0.14, 0.73, 1.59]) drum(gold, x, 0.068, 0.846)
  drum(black, -3, 0.12, 0.756)
  drum(gold, -3.08, 0.088, 0.562)
  drum(iron, -3.14, 0.081, 0.521)
  drum(gold, -3.204, 0.086, 0.328)
  drum(black, -3.26, 0.08, 0.28)
  const no = print(body, '24', -3.308, 1.99, 0, 0.444, 0.297, '#ffda80', '', 'Georgia')
  no.rotation.y = -pi / 2
  for (let j = 0; j < 24; j++)
    ball(
      body,
      gold,
      -3.08,
      1.985 + 0.666 * Math.cos((pi * j) / 12),
      0.666 * Math.sin((pi * j) / 12),
      0.034,
      0.034,
      0.034,
      8,
    )
  const cabin = group(train)
  box(cabin, green, 2.491, 2.052, 0, 1.738, 1.85, 1.93, 0.09)
  box(cabin, red, 2.54, 3.094, 0, 2.1, 0.23, 2.19, 0.1)
  box(cabin, gold, 2.54, 2.985, 0, 2.08, 0.076, 2.18, 0.037)
  for (const side of [-1, 1]) {
    for (const x of [2.14, 2.86]) {
      box(cabin, gold, x, 2.41, 0.968 * side, 0.637, 0.9, 0.09, 0.04)
      box(cabin, light, x, 2.41, 1.023 * side, 0.533, 0.8, 0.026, 0.004)
      for (const dy of [-0.16, 0.19]) box(cabin, iron, x, 2.41 + dy, 1.048 * side, 0.562, 0.031, 0.04)
      box(cabin, iron, x, 2.41, 1.048 * side, 0.044, 0.823, 0.04)
    }
    for (const y of [1.32, 1.77]) box(cabin, gold, 2.49, y, 0.97 * side, 1.6, 0.044, 0.048)
    const logo = print(
      cabin,
      'I V A   ✦   2 4',
      2.5,
      1.56,
      0.992 * side,
      1.34,
      0.31,
      '#ffcc6d',
      '',
      'Georgia',
    )
    if (side < 0) logo.rotation.y = pi
    for (const y of [1.44, 2.06, 2.4]) {
      const z = (y === 1.44 ? 0.718 : 0.876) * side
      curve(
        body,
        gold,
        [
          [-2.63, 1.33, z],
          [-2.59, y - 0.06, z],
          [-2.24, y, z],
          [1.76, y, z],
        ],
        0.031,
      )
      for (let j = 0; j < 7; j++) box(body, gold, j * 0.63 - 2.27, y, z, 0.053, 0.08, 0.087)
    }
    for (const x of [-2.48, -1.31, 0.16, 1.34]) box(body, gold, x, 0.965, 0.889 * side, 0.16, 0.115, 0.085)
    box(body, iron, -2.25, 0.693, 0.795 * side, 0.86, 0.46, 0.38, 0.085)
    box(body, gold, -2.52, 0.693, 0.99 * side, 0.109, 0.424, 0.04, 0.019)
  }
  bake(cabin)
  for (const x of [-1.17, 0.17, 1.14]) {
    turned(body, gold, x, 2.676, 0, [
      [0.354, 0],
      [0.35, 0.17],
      [0.287, 0.214],
      [0.263, 0.396],
      [0.247, 0.45],
      [0.201, 0.487],
      [0, 0.512],
    ])
    cone(body, green, x, 2.989, 0, 0.283, 0.145)
  }
  turned(body, iron, -2.362, 2.69, 0, [
    [0.39, 0],
    [0.4, 0.15],
    [0.256, 0.19],
    [0.24, 0.49],
    [0.409, 0.839],
    [0.409, 0.912],
    [0.336, 0.912],
    [0.27, 0.738],
  ])
  cone(body, gold, -2.362, 3.506, 0, 0.413, 0.076, 0.412)
  cone(body, gold, -2.362, 2.879, 0, 0.283, 0.051)
  for (const [x, y, z, sz] of [
    [-3.1, 2.843, 0, 0.244],
    [-3.29, 1.448, -0.705, 0.127],
    [-3.29, 1.448, 0.705, 0.127],
  ]) {
    box(body, iron, x + 0.09, y - 0.205, z, 0.25, 0.27, 0.11, 0.015)
    rod(body, gold, [x + 0.22, y, z], [x - 0.2, y, z], sz, sz, 32)
    ball(body, lit('#fff3bc', 2.1), x - 0.21, y, z, 0.066, sz * 0.84, sz * 0.84)
    halo(body, x - 0.31, y, z, sz * 9, '#ff9b47', 0.95)
  }
  for (let j = -6; j <= 6; j++)
    rod(body, red, [-3.14, 0.93, j * 0.145], [-3.9 + (0.3 * Math.abs(j)) / 6, 0.119, j * 0.168], 0.041)
  box(body, gold, -3.709, 0.151, 0, 0.2, 0.11, 2.14, 0.024)
  for (let j = 0; j < 4; j++) {
    const wagon = group(body, 6 + 5.12 * j, 0, 0)
    box(wagon, green, 0, 1.772, 0, 4.923, 2.25, 1.887, 0.116)
    box(wagon, black, 0, 2.96, 0, 5.044, 0.32, 2.068, 0.15)
    for (const y of [1.292, 1.661, 2.66]) box(wagon, gold, 0, y, 0.955, 4.937, 0.048, 0.077)
    for (let k = 0; k < 8; k++) {
      box(wagon, gold, k * 0.596 - 2.08, 2.173, 0.962, 0.47, 0.8, 0.06)
      box(wagon, light, k * 0.596 - 2.08, 2.173, 0.997, 0.4, 0.7, 0.04)
    }
    for (const x of [-2, -1.31, 1.31, 2]) rod(wagon, iron, [x, 0.36, 0.78], [x, 0.36, 0.45], 0.36)
  }
  bake(body)
  const piston = group(train)
  for (const side of [-1, 1]) {
    box(piston, steel, 0.31, 0.566, 0.836 * side, 2.632, 0.096, 0.073, 0.028)
    for (const x of wheelBase) ball(piston, gold, x, 0.566, 0.905 * side, 0.092, 0.092, 0.05, 12)
  }
  bake(piston)
  point(s, '#ff9d39', -4.1, 2.5, 1.56, 7)
  point(s, '#ffaf3e', 2.6, 2.3, 1.64, 3.3)
  const cloud = canvas(96, 96, (g) => {
    const a = g.createRadialGradient(48, 48, 1, 48, 48, 46)
    a.addColorStop(0, '#f7f8ff')
    a.addColorStop(0.64, '#a7cafd88')
    a.addColorStop(1, '#ffffff00')
    g.fillStyle = a
    g.fillRect(0, 0, 96, 96)
  })
  const steam = Array.from({ length: 18 }, () =>
    put(new T.Sprite(new T.SpriteMaterial({ map: cloud, transparent: true, depthWrite: false })), s),
  )
  const dust = motes(s, [20, 6, 6], 160, '#ffcf79', 0.055)
  return {
    focus: [-0.22, 1.35, 0],
    eye: [-8, 4.54, 11],
    span: 6.25,
    width: 9.66,
    drift: 0.38,
    update() {},
    tick(t) {
      const turn = (1.08 * t) / 0.58
      bridge.position.x = (1.08 * t) % 3
      train.position.y = 0.008 * Math.sin(turn * 4)
      dust.position.set(((t * 0.8) % 6) - 3, 1.2, 0)
      for (const axle of wheels) axle.rotation.z = (turn * 0.58) / (axle.position.y + 0.014)
      piston.position.set(-Math.sin(turn) * 0.278, Math.cos(turn) * 0.278, 0)
      steam.forEach((v, i) => {
        const a = (i / steam.length + t * 0.185) % 1
        v.position.set(
          -2.362 + 9 * a * a,
          3.56 + 2.35 * Math.sqrt(a) + 0.21 * Math.sin(a * 18 + i),
          0.246 * Math.cos(a * 7 + i),
        )
        v.material.opacity = (1 - a) * 0.64
        v.scale.setScalar(0.52 + a * 2.85)
      })
    },
  }
}
export default room
