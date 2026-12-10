import * as T from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { mkdir, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const out = fileURLToPath(new URL('../public/assets/echo/', import.meta.url))
await mkdir(out, { recursive: true })
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((v) => {
      this.result = v
      this.onloadend?.()
    })
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((v) => {
      this.result = 'data:' + blob.type + ';base64,' + Buffer.from(v).toString('base64')
      this.onloadend?.()
    })
  }
}
// The master material is remapped to light bone or dark lacquer on the game board.
const shell = new T.MeshStandardMaterial({
  name: 'lacquer',
  color: '#ede3c1',
  roughness: 0.36,
  metalness: 0.08,
})
const brass = new T.MeshStandardMaterial({
  name: 'brass',
  color: '#cc9753',
  roughness: 0.32,
  metalness: 0.55,
})
const line = new T.MeshStandardMaterial({ name: 'groove', color: '#5c4a32', roughness: 0.58 })
function add(g, geo, mat, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, mat)
  m.position.set(x, y, z)
  g.add(m)
  return m
}
function turned(g, profile, mat = shell) {
  return add(
    g,
    new T.LatheGeometry(
      profile.map(([r, y]) => new T.Vector2(r, y)),
      72,
    ),
    mat,
  )
}
function ball(g, r, x, y, z, mat = shell) {
  return add(g, new T.SphereGeometry(r, r < 0.06 ? 16 : 36, r < 0.06 ? 10 : 24), mat, x, y, z)
}
function plate(g, outline, depth, mat = shell) {
  const shape = new T.Shape()
  outline.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)))
  shape.closePath()
  return add(
    g,
    new T.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.019,
      bevelSize: 0.014,
      bevelSegments: 4,
      steps: 1,
    }),
    mat,
    0,
    0,
    -depth / 2,
  )
}
const names = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king']
for (const type of names) {
  const g = new T.Group()
  g.name = 'Echo_' + type
  const small = type === 'pawn',
    neck = small ? 0.43 : type === 'knight' ? 0.4 : type === 'rook' ? 0.59 : 0.7
  turned(g, [
    [0, 0],
    [0.255, 0],
    [0.303, 0.029],
    [0.309, 0.067],
  ])
  // Adjacent turned surfaces share a rim. A separate torus here used to
  // intersect the foot and sample alternating metal and lacquer in one pixel.
  turned(g, [[0.309, 0.067], [0.308, 0.082], [0.292, 0.106], [0.279, 0.115]], brass)
  turned(g, [
    [0.279, 0.115],
    [0.265, 0.13],
    [0.223, 0.147],
    [0.19, 0.18],
    [0.155, 0.24],
    [0.107, neck - 0.085],
    [0.143, neck - 0.047],
    [0.18, neck - 0.029],
  ])
  turned(g, [[0.18, neck - 0.029], [0.187, neck - 0.019], [0.188, neck], [0.17, neck + 0.01]], brass)
  turned(g, [[0.17, neck + 0.01], [0.142, neck + 0.025], [0, neck + 0.025]])
  if (type === 'pawn') {
    ball(g, 0.144, 0, 0.554, 0)
  }
  if (type === 'knight') {
    const head = new T.Shape()
    head.moveTo(-0.202, 0.417)
    head.bezierCurveTo(-0.199, 0.535, -0.071, 0.613, -0.06, 0.739)
    head.quadraticCurveTo(-0.099, 0.746, -0.162, 0.698)
    head.quadraticCurveTo(-0.222, 0.658, -0.285, 0.714)
    head.quadraticCurveTo(-0.336, 0.749, -0.285, 0.824)
    head.bezierCurveTo(-0.237, 0.887, -0.155, 0.917, -0.104, 1.003)
    head.quadraticCurveTo(-0.075, 1.044, -0.04, 1.049)
    head.lineTo(-0.072, 1.158)
    head.quadraticCurveTo(-0.019, 1.144, 0.021, 1.075)
    head.quadraticCurveTo(0.06, 1.11, 0.091, 1.154)
    head.quadraticCurveTo(0.118, 1.099, 0.108, 1.035)
    head.bezierCurveTo(0.229, 0.949, 0.244, 0.79, 0.197, 0.642)
    head.bezierCurveTo(0.152, 0.541, 0.205, 0.474, 0.235, 0.414)
    head.closePath()
    const sculpture = add(
      g,
      new T.ExtrudeGeometry(head, {
        depth: 0.125,
        bevelEnabled: true,
        bevelThickness: 0.045,
        bevelSize: 0.023,
        bevelSegments: 7,
        curveSegments: 26,
        steps: 1,
      }),
      shell,
      0,
      0,
      -0.0625,
    )
    sculpture.name = 'Carved horse'
    for (const side of [-1, 1]) {
      ball(g, 0.018, -0.103, 0.96, side * 0.112, line)
      ball(g, 0.008, -0.107, 0.964, side * 0.127, brass)
      ball(g, 0.011, -0.258, 0.787, side * 0.109, line)
      const mane = new T.CatmullRomCurve3([
        new T.Vector3(0.076, 1.01, side * 0.104),
        new T.Vector3(0.131, 0.938, side * 0.106),
        new T.Vector3(0.159, 0.84, side * 0.108),
        new T.Vector3(0.144, 0.735, side * 0.108),
      ])
      add(g, new T.TubeGeometry(mane, 28, 0.01, 9, false), brass)
    }
  }
  if (type === 'bishop') {
    turned(g, [
      [0, 0.7],
      [0.125, 0.716],
      [0.176, 0.78],
      [0.174, 0.849],
      [0.126, 0.95],
      [0.06, 1.03],
      [0, 1.084],
    ])
    // Follow the mitre's surface on both faces so its engraving also reads from Black's seat.
    for (const face of [-1, 1]) {
      const curve = new T.CatmullRomCurve3([
        new T.Vector3(-0.067, 0.842, 0.164 * face),
        new T.Vector3(-0.031, 0.887, 0.154 * face),
        new T.Vector3(0.002, 0.925, 0.140 * face),
        new T.Vector3(0.033, 0.968, 0.108 * face),
        new T.Vector3(0.056, 1.006, 0.064 * face),
      ])
      add(g, new T.TubeGeometry(curve, 22, 0.016, 10, false), line)
    }
    ball(g, 0.037, 0, 1.081, 0, brass)
  }
  if (type === 'rook') {
    turned(g, [
      [0, 0.58],
      [0.204, 0.58],
      [0.216, 0.633],
      [0.19, 0.665],
    ])
    turned(g, [[0.19, 0.665], [0.197, 0.675], [0.198, 0.705]], brass)
    turned(g, [
      [0.198, 0.705],
      [0.205, 0.79],
      [0, 0.79],
    ])
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      const m = add(
        g,
        new T.BoxGeometry(0.106, 0.092, 0.087),
        shell,
        0.162 * Math.sin(a),
        0.826,
        0.162 * Math.cos(a),
      )
      m.rotation.y = a
    }
  }
  if (type === 'queen') {
    turned(g, [
      [0, 0.69],
      [0.14, 0.71],
      [0.115, 0.78],
      [0.19, 0.879],
      [0.207, 0.914],
      [0.17, 0.933],
      [0, 0.89],
    ])
    for (let i = 0; i < 7; i++) {
      const a = (i * 2 * Math.PI) / 7
      const tooth = add(
        g,
        new T.ConeGeometry(0.053, 0.169, 8),
        shell,
        0.178 * Math.sin(a),
        0.963,
        0.178 * Math.cos(a),
      )
      tooth.rotation.z = -0.14 * Math.sin(a)
      ball(g, 0.027, 0.183 * Math.sin(a), 1.045, 0.183 * Math.cos(a), brass)
    }
    ball(g, 0.052, 0, 0.992, 0, brass)
  }
  if (type === 'king') {
    turned(g, [
      [0, 0.7],
      [0.13, 0.7],
      [0.18, 0.773],
      [0.155, 0.855],
      [0.107, 0.9],
      [0.093, 0.96],
      [0, 0.988],
    ])
    plate(
      g,
      [
        [-0.036, 0.91],
        [0.036, 0.91],
        [0.036, 1.015],
        [0.127, 1.015],
        [0.127, 1.075],
        [0.036, 1.075],
        [0.036, 1.169],
        [-0.036, 1.169],
        [-0.036, 1.075],
        [-0.127, 1.075],
        [-0.127, 1.015],
        [-0.036, 1.015],
      ],
      0.073,
      brass,
    )
  }
  const polished = new T.Group()
  polished.name = g.name
  g.updateMatrixWorld(true)
  for (const material of [shell, brass, line]) {
    const surfaces = g.children
      .filter((item) => item.material === material)
      .map((item) => {
        const geometry = item.geometry.clone().applyMatrix4(item.matrixWorld)
        return geometry.index ? geometry : mergeVertices(geometry)
      })
    if (surfaces.length) polished.add(new T.Mesh(mergeGeometries(surfaces), material))
  }
  const bytes = await new GLTFExporter().parseAsync(polished, { binary: true })
  await writeFile(out + '/' + type + '.glb', Buffer.from(bytes))
}
if (process.argv.includes('--models-only')) process.exit(0)

// Original cut-paper profiles for flat play. The game serves raster images.
const profiles = [
  'M27 67Q34 61 36 51L39 46Q31 43 31 34A13 13 0 1 1 57 34Q57 43 49 46L52 53Q53 62 61 67Z',
  'M23 67Q27 56 34 47L36 39L28 46L22 44L21 37L33 23L38 19L39 9L46 16L52 10Q66 24 65 43Q65 55 61 67Z',
  'M26 67Q36 58 36 49L31 46L33 41Q28 29 44 14Q57 25 57 36L48 25L45 28L54 40L55 45L50 49Q52 60 62 67Z',
  'M25 67L32 62L34 45L30 39L27 36L27 19L34 19L34 25L40 25L40 17L48 17L48 25L54 25L54 19L62 19L62 36L57 41L54 45L56 61L63 67Z',
  'M25 67Q34 61 34 51L32 46L27 28L36 34L34 20L44 32L53 20L52 34L62 28L57 46L53 51Q54 61 63 67Z',
  'M26 67Q34 62 35 50L31 46L33 42Q28 30 39 27L41 26L41 20L34 20L34 15L41 15L41 8L47 8L47 15L54 15L54 20L47 20L47 26L49 27Q61 30 55 42L57 46L53 51Q54 62 62 67Z',
]
const { chromium } = await import('playwright')
const browser = await chromium.launch({
  executablePath: chromium.executablePath(),
  headless: true,
  args: ['--mute-audio'],
})
try {
  const page = await browser.newPage({ viewport: { width: 176, height: 176 }, deviceScaleFactor: 4 })
  for (const [i, type] of names.entries())
    for (const white of [true, false]) {
      const stroke = white ? '#443e31' : '#1f2623',
        fill = white ? '#faf0ce' : '#263936',
        highlight = white ? '#b49a67' : '#a9b5a2'
      const detail =
        i === 1
          ? '<path d="M37 24l8-5-3 5M49 22q10 10 8 24" fill="none"/><circle cx="37" cy="28" r="1.8"/>'
          : i === 4
            ? '<circle cx="44" cy="17" r="2.7"/>'
            : ''
      const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" width="176" height="176" viewBox="0 0 88 88"><g fill="' +
        fill +
        '" stroke="' +
        stroke +
        '" stroke-width="2.4" stroke-linejoin="round"><path d="' +
        profiles[i] +
        '"/><path d="M26 65Q44 67 62 65L64 70L66 74Q44 78 22 74L24 70Z"/></g><g stroke="' +
        highlight +
        '" fill="' +
        highlight +
        '" stroke-width="1.7" stroke-linecap="round"><path d="M28 70Q44 73 60 70" fill="none"/>' +
        detail +
        '</g></svg>'
      await page.setContent('<style>*{margin:0}body{background:transparent}</style>' + svg)
      await page.screenshot({
        path: out + '/' + (white ? 'w' : 'b') + '-' + type + '.png',
        omitBackground: true,
      })
    }
} finally {
  await browser.close()
}
// A brass tine, felt hammer and tape head are synthesized from original partials.
for (const [id, notes] of Object.entries({
  move: [248, 371],
  capture: [164, 329, 507],
  echo: [622, 466, 349, 262],
  check: [495, 660],
  end: [330, 415, 495, 660],
  select: [575],
})) {
  const rate = 24000,
    dur = id === 'echo' ? 0.9 : id === 'end' ? 0.94 : 0.3
  const samples = Buffer.alloc(Math.ceil(rate * dur) * 2)
  for (let n = 0; n < samples.length / 2; n++) {
    const t = n / rate
    let v = 0
    notes.forEach((f, j) => {
      const onset = id === 'echo' || id === 'end' ? j * 0.115 : j * 0.018,
        u = t - onset
      if (u >= 0)
        v +=
          (Math.sin(2 * Math.PI * f * u) + 0.27 * Math.sin(2 * Math.PI * 2.013 * f * u)) *
          (1 - Math.exp(-u * 230)) *
          Math.exp(-u * (id === 'echo' ? 8 : 15))
    })
    const tail = Math.min(1, (dur - t) * 65)
    samples.writeInt16LE(Math.round((6500 * v * tail) / Math.sqrt(notes.length)), n * 2)
  }
  execFileSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      's16le',
      '-ar',
      String(rate),
      '-ac',
      '1',
      '-i',
      'pipe:0',
      '-c:a',
      'pcm_s16le',
      out + '/' + id + '.wav',
    ],
    { input: samples },
  )
}
console.log('Six sculptures, twelve flat pieces, six original sound cues.')
