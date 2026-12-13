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
  type Build,
} from '../atelier'
const navy = '#101c42',
  ruby = '#c82137',
  red = '#ff313f',
  gray = '#182239',
  milk = '#f7e9c8',
  blue = '#6acffe'
function anchor(p: T.Group, hero: string) {
  const animal = hero === 'beaver',
    crab = hero === 'crab',
    duck = hero === 'duck'
  const skin = animal ? '#90522e' : crab ? '#d4371e' : duck ? '#ffe9a7' : '#ce8365',
    white = '#ffefda'
  const body = group(p),
    head = group(p, 0, 1.63, 0.02),
    eyes = []
  const gold = brass(),
    black = finish('#130e21', 0.24, 0.14)
  ball(body, navy, 0, 0.219, 0.01, 1.14, 1.27, 0.691)
  for (const i of [-1, 1]) {
    const arm = group(body, i * 0.95, 0.35, 0)
    ball(arm, navy, 0, 0, 0.06, 0.36, 0.91, 0.396).rotation.z = i * 0.32
    ball(arm, navy, 0, -0.52, 0.451, 0.325, 0.31, 0.663)
    ball(arm, milk, 0, -0.505, 0.963, 0.267, 0.262, 0.184)
    if (crab) {
      ball(arm, skin, 0, -0.46, 1.24, 0.41, 0.42, 0.3)
      for (const d of [-1, 1])
        cone(arm, skin, d * 0.185, -0.09, 1.27, 0.213, 0.567, 0, 16).rotation.z = d * 0.21
    } else {
      ball(arm, skin, 0, -0.51, 1.24, 0.351, 0.243, 0.29)
      for (let j = 0; j < 3; j++) ball(arm, skin, (j - 1) * 0.172, -0.521, 1.39, 0.113, 0.156, 0.174)
    }
    const lapel = box(body, '#263557', i * 0.43, 0.418, 0.49, 0.468, 1.32, 0.19, 0.09)
    lapel.rotation.z = -i * 0.4
    box(body, milk, 0.21 * i, 0.74, 0.577, 0.42, 0.53, 0.127, 0.046).rotation.z = i * 0.521
  }
  cone(body, white, 0, 0.37, 0.657, 0.047, 1.08, 0.452, 4).scale.z = 0.3
  cone(body, ruby, 0, 0.271, 0.87, 0.16, 0.63, 0.084, 6)
  ball(body, '#e4373b', 0, 0.66, 0.91, 0.14, 0.118, 0.123, 10)
  ball(body, gold, 0.792, 0.527, 0.51, 0.122, 0.113, 0.06)
  ball(head, skin, 0, 0.18, 0, crab ? 1.39 : 1.04, crab ? 0.788 : 1.05, 0.831, 36)
  if (!animal && !duck && !crab) {
    ball(head, '#b3afad', 0, 0.891, -0.025, 1.031, 0.54, 0.79)
    ball(head, '#ddd3c8', -0.235, 1.027, 0.387, 0.91, 0.4, 0.452, 30).rotation.z = 0.16
    ball(head, skin, 0, 0.013, 0.82, 0.224, 0.28, 0.21)
    curve(
      head,
      '#431f29',
      [
        [-0.28, -0.291, 0.75],
        [0, -0.34, 0.795],
        [0.28, -0.291, 0.75],
      ],
      0.034,
    )
  }
  for (const i of [-1, 1]) {
    if (animal) {
      ball(head, skin, i * 0.793, 0.871, 0.013, 0.311, 0.314, 0.174)
      ball(head, '#633123', i * 0.806, 0.872, 0.108, 0.198, 0.195, 0.114)
      ball(head, '#b56836', i * 0.659, -0.113, 0.32, 0.443, 0.59, 0.403)
      ball(head, '#dd9b62', i * 0.33, -0.105, 0.841, 0.437, 0.384, 0.393)
      box(head, white, i * 0.127, -0.498, 1.017, 0.235, 0.413, 0.18, 0.04)
      for (let j = 0; j < 4; j++)
        ball(
          head,
          '#744526',
          i * (0.43 + 0.146 * (j % 2)),
          -0.045 - 0.094 * Math.floor(j / 2),
          1.205 - 0.07 * (j % 2),
          0.026,
        )
    } else if (crab) {
      rod(head, skin, [i * 0.612, 0.622, 0.14], [i * 0.612, 1.193, 0.32], 0.127)
    } else if (!duck) ball(head, skin, 1.024 * i, 0.212, -0.01, 0.209, 0.286, 0.155)
    const eye = group(head, i * (crab ? 0.623 : 0.445), crab ? 1.123 : 0.449, crab ? 0.321 : 0.711)
    eyes.push(eye)
    ball(eye, white, 0, 0, 0.02, 0.262, 0.33, 0.173)
    ball(eye, black, -0.023 * i, -0.028, 0.138, 0.166, 0.231, 0.119)
    ball(eye, lit('#fffffe'), -0.064, 0.056, 0.244, 0.041)
    if (!duck && !crab) ring(head, gold, eye.position.x, eye.position.y, eye.position.z + 0.183, 0.345, 0.034)
    if (!crab)
      ball(head, animal ? '#4b231e' : '#614a49', i * 0.504, 0.869, 0.621, 0.326, 0.071, 0.074).rotation.z =
        -i * 0.157
    bake(eye)
  }
  if (animal) {
    ball(head, black, 0, 0.125, 1.088, 0.269, 0.171, 0.187)
    for (let j = 0; j < 3; j++)
      ball(head, skin, (j - 1) * 0.157, 1.174, 0.214, 0.153, 0.245, 0.136).rotation.z = 0.72
  }
  if (duck) ball(head, '#eb7021', 0, -0.138, 0.934, 0.646, 0.182, 0.527)
  if (crab)
    curve(
      head,
      '#581022',
      [
        [-0.427, 0.16, 0.771],
        [0, 0.071, 0.831],
        [0.424, 0.17, 0.77],
      ],
      0.032,
    )
  if (!duck && !crab) rod(head, gold, [-0.12, 0.497, 0.912], [0.12, 0.497, 0.912], 0.031)
  // Glasses stay rigid while the presenters blink.
  for (const eye of eyes) eye.removeFromParent()
  bake(head)
  head.add(...eyes)
  bake(body)
  return { head, eyes }
}
function story(root: T.Group, k: string) {
  const m = group(root, 0, 0.173, 0)
  if (k === 'ice' || k === 'volcano' || k === 'palm') {
    const snow = k === 'ice'
    cone(m, snow ? '#56cdee' : '#e19d6b', 0, 0, 0, 1.36, 0.452, 1.04, 12)
    if (k === 'palm') {
      rod(m, '#814927', [-0.27, 0, 0], [0.04, 2, 0], 0.151, 0.112)
      for (let j = 0; j < 9; j++) {
        const g = group(m, 0, 2, 0)
        g.rotation.y = j * 0.699
        ball(g, '#1ea569', 0.722, 0, 0, 0.839, 0.133, 0.261).rotation.z = j % 2 ? 0.13 : -0.33
      }
    } else
      for (let j = -1; j < 2; j++) {
        const x = 0.723 * j,
          h = j ? 1.19 : 2.06
        cone(m, snow ? '#96deef' : '#803439', x, h * 0.5, j * 0.32, 0.76, h, 0.25, 6)
        cone(m, snow ? '#ffede3' : lit('#ff5000'), x, h - 0.24, j * 0.32, 0.402, 0.58, 0.21, 6)
      }
  } else if (k === 'ufo') {
    ball(m, brass('#bbcad8'), 0, 1, 0, 1.633, 0.343, 1.52)
    ball(m, finish('#188d8a', 0.26), 0, 1.28, 0, 0.85, 0.66, 0.85)
    for (let i = 0; i < 16; i++)
      ball(m, lit('#a4fff7'), Math.sin((i * pi) / 8) * 1.61, 1, Math.cos((i * pi) / 8) * 1.49, 0.066)
  } else {
    turned(m, '#7fa7cd', 0, 0, 0, [
      [0, 0],
      [0.46, 0],
      [0.87, 0.35],
      [0.914, 0.922],
      [0.664, 1.416],
      [0.31, 1.626],
      [0, 1.7],
    ])
    rod(m, '#769dcd', [-0.6, 0.59, 0], [-1.416, 1.363, 0], 0.337, 0.19)
    ring(m, '#2b4568', 0.845, 0.882, 0, 0.594, 0.1)
    ball(m, brass(), 0, 1.699, 0, 0.161)
  }
  bake(m)
  return m
}
const studio: Build = (s, master) => {
  s.background = new T.Color('#080c2b')
  lights(s, '#c7e9ff', '#a9868b', 1.25, '#ffe0ce', [-3, 7, 5], 2.239)
  const frame = group(s),
    chrome = brass('#becbd7'),
    dark = finish(navy, 0.23, 0.39),
    pink = lit(red),
    cyan = lit(blue)
  const random = rng(14)
  const city = canvas(1536, 580, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 580)
    sky.addColorStop(0, '#070d36')
    sky.addColorStop(0.52, '#286acf')
    sky.addColorStop(1, '#ff746d')
    g.fillStyle = sky
    g.fillRect(0, 0, 1536, 580)
    for (let k = 0; k < 2; k++)
      for (let j = 0; j < 67; j++) {
        const x = 1536 * random(),
          h = 40 + random() * (k ? 247 : 351)
        g.fillStyle = k ? '#0c1846' : '#162566'
        g.fillRect(x, 580 - h, 64, h)
        for (let a = 0; a < 5; a++)
          for (let b = 0; b < h / 14; b++)
            if (random() > 0.46) {
              g.fillStyle = random() > 0.9 ? '#ffae79' : '#448cf0'
              g.fillRect(x + 4 + a * 12, 586 - h + b * 14, 7, 5)
            }
      }
  })
  plate(frame, new T.MeshBasicMaterial({ map: city }), 0, 3.8, -6.27, 28, 12)
  for (let i = -6; i <= 6; i++) {
    box(frame, alloy(), i * 2.39, 3.1, -6.18, 0.093, 10, 0.21)
    if (i % 2 !== 0) box(frame, cyan, i * 2.39 + 0.074, 3.1, -6, 0.023, 10, 0.082)
  }
  function alloy() {
    return finish('#243675', 0.34, 0.41)
  }
  for (const y of [0.5, 6.42]) {
    box(frame, dark, 0, y, -5.7, 30, 0.97, 0.85, 0.11)
    box(frame, pink, 0, y - 0.21, -5.12, 30, 0.157, 0.041)
    box(frame, cyan, 0, y + 0.151, -5.11, 30, 0.05, 0.058)
  }
  const screens = group(s)
  for (const side of [-1, 1]) {
    const pillar = group(frame, side * 6.124, 3, -2.61)
    pillar.rotation.y = -side * 0.43
    box(pillar, dark, 0, 0, 0, 1.34, 9, 1.1, 0.19)
    for (const x of [-0.42, -0.22, 0.22, 0.42]) box(pillar, x > 0 ? pink : cyan, x, 0, 0.61, 0.077, 8, 0.13)
    const screen = group(frame, side * 3.67, 3.59, -3.22)
    screen.rotation.y = -side * 0.382
    box(screen, chrome, 0, 0, 0, 3.88, 2.52, 0.25, 0.081)
    box(screen, ink(), 0, 0, 0.095, 3.8, 2.43, 0.216, 0.072)
    box(screen, lit('#152f69'), 0, 0, 0.231, 3.66, 2.288, 0.057)
    box(screen, pink, 0, -0.782, 0.284, 3.54, 0.4, 0.028)
    for (let j = 0; j < 12; j++)
      box(screen, cyan, 0.26 * j - 1.42, -0.41, 0.295, 0.141, 0.04 + random() * 0.31, 0.024)
    for (let j = 0; j < 9; j++) box(pillar, chrome, 0, -2.79 + j * 0.433, 0.73, 1.64, 0.073, 0.131)
    point(s, side < 0 ? '#2660ff' : '#fa2842', side * 4, 4, -1, 17, 7)
    halo(pillar, 0, 2.22, 1.15, 3.28, side < 0 ? blue : red, 0.6)
  }
  function ink() {
    return '#030926'
  }
  const counter = group(frame, 0, 1.361, 0.77)
  for (const [h, r, c] of [
    [-0.94, 4.52, dark],
    [-0.41, 4.74, chrome],
    [-0.32, 4.77, pink],
    [-0.234, 4.81, dark],
    [0.02, 4.91, chrome],
    [0.113, 4.918, navy],
  ] as const)
    cone(counter, c, 0, h, 0, r, h < -0.9 ? 1.56 : 0.143, r, 64).scale.z = 0.385
  shade(counter, 0, 0.194, 0.48, 4.41, 1.68)
  for (const j of [1, -1]) {
    box(counter, '#ece8d1', j * 2.13, 0.207, 0.665, 1.22, 0.044, 0.86, 0.021).rotation.y = j * 0.24
    rod(counter, navy, [j * 1.93, 0.268, 0.319], [j * 2.42, 0.266, 1.01], 0.043)
  }
  const mic = group(s, 1.489, 1.55, 1.42)
  mic.rotation.y = -0.3
  mic.scale.setScalar(0.69)
  mic.add(master)
  const globe = group(s, -4.01, 4.11, -2.94)
  for (let j = 0; j < 6; j++) ring(globe, cyan, 0, 0, 0, 0.707, 0.015).rotation.y = (j * pi) / 6
  for (let j = -2; j <= 2; j++)
    ring(globe, cyan, 0, j * 0.212, 0, Math.sqrt(0.5 - j * j * 0.045), 0.016).rotation.x = pi / 2
  const prompter = group(s, -4.651, 2.07, 2.718)
  prompter.rotation.y = 0.843
  box(prompter, gray, 0, 0, 0, 1.13, 1.49, 1.83, 0.121)
  box(prompter, night(), 0, 0.072, 0.908, 0.96, 0.89, 0.142, 0.08)
  box(prompter, pink, 0, 0.814, 0.11, 0.73, 0.11, 0.155)
  cone(prompter, gray, 0, 0.08, -1.03, 0.47, 0.936, 0.342).rotation.x = pi / 2
  box(prompter, gray, 0, -1.19, 0, 0.34, 1.41, 0.283)
  function night() {
    return '#04091b'
  }
  bake(frame)
  bake(prompter)
  const desk = group(s, 0, 1.979, 0.087),
    presenter = group(s, 0, 1.604, 0.87)
  let current = '',
    title = '',
    host: ReturnType<typeof anchor> | undefined
  const live = group(s, 0, 5.867, -3.884)
  box(live, pink, 0, 0, 0, 3.51, 0.772, 0.21, 0.093)
  print(live, '•  ON  AIR', 0, 0, 0.123, 3.05, 0.644, '#ffffff')
  halo(live, 0, 0, 0.12, 3, red, 0.167)
  return {
    focus: [0, 3.04, 0],
    eye: [0, 4.15, 17],
    span: 7.11,
    width: 9.18,
    drift: 0.28,
    update(v, l) {
      const k = v?.world.cast?.[0] ?? 'beaver'
      const kind = ['beaver', 'mayor', 'duck', 'crab'].includes(k) ? k : 'beaver'
      if (kind !== current) {
        clean(desk)
        host = anchor(desk, kind)
        current = kind
      }
      const newTitle = l + k + '-' + v?.step
      if (newTitle === title) return
      title = newTitle
      clean(screens)
      clean(presenter)
      // The title scene is also the still used while loading and after GPU loss.
      // Only a live table can supply a rating or a story result.
      const rating = v?.world.marks?.[0]
      const report = !v
        ? 'IVA   NEWS'
        : v.result
          ? v.result.positive
            ? l
              ? 'EXCLUSIVE'
              : 'ЭКСКЛЮЗИВ'
            : l
              ? 'CORRECTION'
              : 'ПОПРАВКА'
          : l
            ? 'BREAKING'
            : 'СРОЧНО'
      for (const side of [-1, 1]) {
        const panel = group(screens, side * 3.67, 3.59, -3.22)
        panel.rotation.y = -side * 0.382
        print(panel, side === 1 ? report : 'IVA   NEWS  24', 0, -0.778, 0.307, 3.27, 0.36, '#ffffff')
        if (side === 1) {
          print(
            panel,
            rating === undefined ? 'STUDIO' : l ? 'RATING' : 'РЕЙТИНГ',
            0,
            0.949,
            0.314,
            2.31,
            0.313,
            blue,
          )
          print(panel, rating === undefined ? 'LIVE' : rating + ' / 12', 0, 0.393, 0.321, 3, 0.759, '#fef7df')
        } else print(panel, '24', 0.786, 0.49, 0.32, 1.32, 0.831, '#ffffff')
      }
      if (!['live', 'ad', 'beaver', 'mayor', 'duck', 'crab'].includes(k))
        story(presenter, k).scale.setScalar(0.48)
      if (k === 'ad') {
        box(presenter, ruby, 0, 1.35, 0.61, 4.27, 2.67, 0.2, 0.11)
        print(presenter, l ? 'ADS' : 'РЕКЛАМА', 0, 1.35, 0.724, 3.95, 0.788)
      }
      if (k === 'live') {
        box(presenter, navy, 0, 0.558, 0.82, 1.51, 0.82, 0.186, 0.121)
        print(presenter, '?', 0, 0.558, 0.928, 0.52, 0.67)
      }
    },
    tick(t, a, v) {
      globe.rotation.y = t * 0.66
      globe.rotation.z = 0.123
      if (host) {
        host.head.rotation.y = Math.sin(t * 0.91) * 0.19
        host.head.rotation.z = Math.sin(t * 1.4) * 0.053
        host.head.position.y =
          1.61 +
          0.029 * Math.cos(t * 3) +
          (v?.result?.positive === false ? 0.158 * Math.sin(a * 19) * Math.exp(-a) : 0)
        for (const eye of host.eyes) eye.scale.y = 1 - 0.96 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.982), 90)
      }
      desk.position.y = 1.98 + (v?.result?.positive ? 0.22 : 0) * (snap(a * 2) - 1)
      prompter.rotation.y = 0.92 + Math.sin(t * 0.391) * 0.146
      presenter.position.x = v?.world.cast?.[0] === 'ad' ? 4 * (1 - clamp(a * 3)) : 0
    },
  }
}
export default studio
