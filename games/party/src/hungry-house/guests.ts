import {
  T,
  ball,
  box,
  cone,
  rod,
  curve,
  ring,
  brass,
  bake,
  group,
  finish,
  lit,
  pi,
  type Surface,
} from '../atelier'
const coats: Record<string, string[]> = {
  wolf: ['#566177', '#b9bec5', '#3c263c'],
  alpha: ['#49363d', '#d5ba95', '#78112d'],
  fox: ['#cb5121', '#ffe4b3', '#144750'],
  owl: ['#81553c', '#e7c89a', '#522137'],
  crow: ['#17172d', '#3c4160', '#29354b'],
  hare: ['#afa5a0', '#fff2dd', '#522943'],
  cat: ['#343047', '#cfad7a', '#21605e'],
  bear: ['#744529', '#c1824d', '#372137'],
  bat: ['#302742', '#81839a', '#43253b'],
  stag: ['#91512e', '#deb374', '#143c32'],
  ram: ['#c9b9a2', '#fbe5c9', '#3a2a3e'],
  moth: ['#ada991', '#f9d99e', '#3d363c'],
}
export function guest(parent: T.Object3D, id: string) {
  const root = group(parent),
    body = group(root),
    head = group(root, 0, 1.08, -0.04),
    skull = group(head)
  const [fur, tuft, coat] = coats[id] || coats.wolf,
    jewel = brass(),
    black = finish('#130f19', 0.26, 0.05)
  const bird = id === 'owl' || id === 'crow',
    wolf = id === 'alpha' || id === 'wolf' || id === 'fox',
    cat = id === 'cat',
    long = id === 'hare',
    deer = id === 'stag',
    bear = id === 'bear',
    moth = id === 'moth'
  const neck = '#efe0bf'
  ball(body, coat, 0, 0.32, 0, 0.78, 0.85, 0.53)
  cone(body, neck, 0, 0.54, 0.39, 0.13, 0.86, 0.38, 16)
  for (const i of [-1, 1]) {
    const lapel = box(body, coat, i * 0.34, 0.49, 0.43, 0.27, 0.87, 0.12, 0.04)
    lapel.rotation.z = -i * 0.29
    rod(body, jewel, [i * 0.1, 0.08, 0.51], [i * 0.37, 0.91, 0.52], 0.016)
    ball(body, '#9b2135', i * 0.151, 0.6, 0.642, 0.17, 0.096, 0.073).rotation.z = i * 0.22
    ball(body, coat, i * 0.64, 0.22, 0.07, 0.224, 0.56, 0.27).rotation.z = i * 0.27
  }
  ball(body, jewel, 0, 0.6, 0.706, 0.082)
  for (let j = 0; j < 3; j++) ball(body, jewel, 0, 0.37 - 0.17 * j, 0.571, 0.037)
  const size = long ? 0.57 : bird ? 0.75 : 0.68
  const dark = '#271d33'
  ball(skull, fur, 0, 0.25, 0, size, bear ? 0.61 : 0.69, 0.6, 28)
  const ears: T.Group[] = [],
    lids: T.Group[] = []
  for (const i of [-1, 1]) {
    const ear = group(head, i * (bird ? 0.49 : 0.416), 0.619, -0.04)
    ears.push(ear)
    if (long) {
      ball(ear, fur, 0, 0.52, 0, 0.173, 0.66, 0.149)
      ball(ear, '#d98179', 0, 0.52, 0.094, 0.084, 0.51, 0.07)
    } else if (bear || deer || id === 'ram') {
      ball(ear, fur, 0, 0.07, 0, 0.247, 0.245, 0.147)
      ball(ear, '#703332', 0, 0.07, 0.09, 0.16, 0.15, 0.07)
    } else if (moth) {
      curve(
        ear,
        dark,
        [
          [0, 0, 0],
          [0.18 * i, 0.52, 0],
          [0.39 * i, 0.63, 0],
        ],
        0.029,
      )
      ball(ear, tuft, 0.39 * i, 0.63, 0, 0.092)
    } else {
      cone(ear, fur, 0.01 * i, 0.246, 0, 0.293, bird ? 0.56 : 0.827, 0.008, 5).scale.z = 0.6
      cone(
        ear,
        wolf ? '#57313f' : tuft,
        0.017 * i,
        0.251,
        0.079,
        0.186,
        bird ? 0.36 : 0.52,
        0.009,
        5,
      ).scale.z = 0.55
    }
    if (deer) {
      const horn = brass('#ca8b50')
      curve(
        skull,
        horn,
        [
          [0.28 * i, 0.6, -0.17],
          [0.72 * i, 0.96, -0.21],
          [0.84 * i, 1.5, -0.34],
        ],
        0.068,
      )
      for (let j = 0; j < 3; j++)
        rod(
          skull,
          horn,
          [i * (0.5 + 0.15 * j), 0.85 + 0.22 * j, -0.23],
          [i * (0.32 + 0.34 * j), 1.2 + 0.22 * j, -0.28],
          0.06,
          0.01,
        )
    }
    if (id === 'ram') {
      ring(skull, brass(), i * 0.685, 0.56, 0.167, 0.309, 0.126)
      for (let j = 0; j < 6; j++) ball(skull, tuft, i * (0.08 + j * 0.08), 0.75 - 0.04 * j, 0.25, 0.183)
    }
    if (moth)
      for (let j = 0; j < 2; j++) {
        const wing = ball(
          body,
          j ? '#ea963e' : '#d7692b',
          i * 0.94,
          0.8 - j * 0.7,
          -0.25,
          0.515,
          0.9 - j * 0.18,
          0.126,
        )
        wing.rotation.z = i * (j ? 0.68 : -0.58)
        ball(body, dark, i * 1.1, 0.98 - j * 0.8, -0.143, 0.2, 0.24, 0.057)
        ball(body, tuft, i * 1.1, 0.98 - j * 0.8, -0.086, 0.1, 0.132, 0.047)
      }
    if (wolf || cat || bird)
      for (let j = 0; j < 4; j++) {
        const whisk = cone(
          skull,
          j === 0 ? fur : tuft,
          i * (0.57 - j * 0.045),
          0.28 - 0.11 * j,
          0.219,
          0.189,
          0.55,
          0.009,
          6,
        )
        whisk.rotation.z = -i * (1.9 + j * 0.21)
      }
    ball(skull, tuft, i * 0.247, 0.084, 0.362, 0.322, 0.292, 0.195)
    const eyes = group(head, i * (bird ? 0.292 : 0.273), 0.358, 0.489)
    lids.push(eyes)
    eye(
      eyes,
      bird ? 0.259 : long || bear ? 0.133 : 0.162,
      black,
      cat ? '#67c97c' : moth ? '#ffc6fc' : '#e49827',
      bird,
      tuft,
    )
    if (!bird) {
      const brow = ball(skull, wolf ? fur : tuft, i * 0.295, 0.532, 0.467, 0.245, 0.077, 0.131)
      brow.rotation.z = i * (wolf ? 0.36 : cat ? 0.15 : -0.14)
    }
    if (cat)
      for (let j = 0; j < 3; j++)
        rod(
          skull,
          '#f8e7c9',
          [0.15 * i, 0.032 - j * 0.032, 0.699],
          [i * 0.847, 0.147 - 0.133 * j, 0.68],
          0.008,
          0.004,
        )
    bake(ear)
    bake(eyes)
  }
  if (bird) {
    const beak = cone(skull, id === 'crow' ? '#ffb44c' : '#d2842e', 0, 0.133, 0.69, 0.15, 0.38, 0.01, 5)
    beak.rotation.x = 2.21
  } else {
    const reach = wolf ? 0.87 : bear ? 0.811 : 0.69
    ball(skull, tuft, 0, 0.086, 0.588, 0.265, 0.182, reach - 0.445)
    ball(skull, black, 0, 0.136, reach + 0.025, 0.154, 0.092, 0.102)
    ball(skull, '#f8cdaf', -0.035, 0.183, reach + 0.099, 0.028, 0.011, 0.008, 10)
    curve(
      skull,
      dark,
      [
        [-0.145, 0.04, reach + 0.032],
        [0, -0.015, reach + 0.058],
        [0.146, 0.05, reach + 0.032],
      ],
      0.012,
    )
    for (const i of [-1, 1])
      if (wolf) cone(skull, neck, i * 0.103, -0.022, reach + 0.061, 0.01, 0.101, 0.034, 7)
  }
  if (id === 'alpha') {
    cone(skull, jewel, 0, 0.94, 0, 0.369, 0.177, 0.4)
    for (let j = 0; j < 6; j++)
      cone(
        skull,
        jewel,
        0.31 * Math.cos((j * pi) / 3),
        1.134,
        0.31 * Math.sin((j * pi) / 3),
        0.115,
        0.33,
        0,
        5,
      )
    ball(skull, '#bc1629', 0, 0.97, 0.383, 0.082)
  }
  bake(skull)
  bake(body)
  return { root, head, ears, lids }
}
function eye(p: T.Object3D, r: number, black: Surface, iris: string, bird: boolean, tuft: string) {
  if (bird) ball(p, tuft, 0, 0, -0.054, r * 1.34, r * 1.45, r * 0.63)
  ball(p, black, 0, 0, 0.009, r, r * 1.085, r * 0.75)
  ball(p, finish(iris, 0.22), 0, 0, r * 0.39, r * 0.856, r * 0.88, r * 0.61)
  ball(p, black, 0, 0, r * 0.67, r * 0.5, r * 0.735, r * 0.54)
  ball(p, lit('#ffffeb'), -r * 0.253, r * 0.32, r * 1.132, r * 0.166, r * 0.166, r * 0.095, 10)
}
