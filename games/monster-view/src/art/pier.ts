import type { Group, Object3D } from 'three'
import { Kit, dark, ivory, brass, pi, group, type XYZ } from './kit'
import { tide } from './bay'

const crimson = '#e74436', lagoon = '#159b9e', wood = '#c07841', edge = '#8b452f'
const leaf = ['#417f51', '#99c65c', '#48aa75', '#338c60', '#57bd6d', '#88bd56']

// Props are cut in local space and merged once per moving assembly.
function lifebuoy(k: Kit, p: XYZ, r = 0.098, a = 0) {
  k.ring(ivory, p, r, r * 0.286, [0, a, 0])
  for (let i = 0; i < 4; i++) {
    const t = i * pi / 2 + pi / 4
    k.bead(crimson, [p[0] + r * Math.cos(a) * Math.sin(t), p[1] + r * Math.cos(t), p[2] - r * Math.sin(a) * Math.sin(t)],
      [r * 0.334, r * 0.463, r * 0.331], [0, a, t + pi / 2])
  }
}

function tree(k: Kit, x: number, y: number, z: number, h: number, dir: number) {
  const pos = (t: number): XYZ => [x + h * 0.251 * dir * t ** 2, y + t * h, z + Math.sin(t * pi) * 0.082]
  for (let i = 0; i < 10; i++) {
    k.line(i % 2 ? '#a46536' : wood, pos(i / 10), pos((i + 1) / 10), h * (0.062 - i * 0.0026), 8)
  }
  const [u, v, w] = pos(1)
  for (let i = 0; i < 10; i++) {
    const a = i * pi / 5 + dir * 0.137
    const radius = h * (i % 2 ? 0.519 : 0.426)
    const dip = i % 2 ? -0.26 : -0.062
    const base = (t: number, s: number): XYZ => [
      u + radius * (Math.cos(a) * t + Math.sin(a) * s),
      v + h * (Math.sin(t * pi) * 0.187 + t * dip - Math.abs(s) * 0.289),
      w + radius * (Math.sin(a) * t - Math.cos(a) * s),
    ]
    for (let j = 0; j < 5; j++) for (const sign of [-1, 1]) {
      const t = j / 5, end = (j + 1) / 5
      const blade = [base(t, 0), base(end, 0), base(end + 0.059, sign * (0.06 + Math.sin(end * pi) * 0.145)),
        base(t + 0.059, sign * (0.047 + Math.sin(t * pi) * 0.132))]
      if (sign < 0) blade.reverse()
      const a = leaf[(i + sign + leaf.length) % leaf.length]
      k.panel(a, blade[0], blade[1], blade[2], blade[3])
      k.panel('#35704d', blade[3], blade[2], blade[1], blade[0])
    }
  }
  for (const s of [-1, 0, 1]) k.bead('#92542e', [u + s * 0.069, v - 0.058, w + 0.086 - s * s * 0.032], [0.062, 0.084, 0.06])
}

function scrub(k: Kit, x: number, y: number, z: number, r: number) {
  for (let i = 0; i < 6; i++) {
    const a = i * 1.94
    k.bead(leaf[i], [x + 0.52 * r * Math.cos(a), y + r * 0.31, z + 0.53 * r * Math.sin(a)],
      [0.61 * r, (0.62 + 0.3 * (i % 2)) * r, 0.61 * r])
  }
  for (let i = 0; i < 4; i++) k.bead(i % 2 ? '#ff6763' : '#ffebaa',
    [x + r * (i / 2 - 0.7), y + r * (i % 2 ? 1 : 0.87), z + r * 0.41], [0.035, 0.044, 0.041])
}

function jetty(k: Kit, y: number, w: number, l: number) {
  const n = Math.round(l / 0.135)
  k.block('#985132', [0, y - 0.064, 0], [w - 0.048, 0.095, l])
  for (let i = 0; i < n; i++) {
    const z = l * ((i + 0.5) / n - 0.5)
    k.block(['#e7ab65', '#eab775', '#f7cb8d', '#dc9456'][i % 4], [0, y - 0.022, z], [w, 0.044, l / n - 0.008])
    for (const s of [-1, 1]) k.barrel(edge, [(w * 0.5 - 0.083) * s, y, z], 0.008, 0.009, 0.004, 6)
  }
  for (let j = 0; j < 4; j++) for (const s of [-1, 1]) {
    const x = s * w * 0.45, z = (j / 3 - 0.5) * (l - 0.184)
    k.barrel(wood, [x, y - 0.14, z], 0.052, 0.063, 0.574, 8)
    k.barrel(ivory, [x, y + 0.103, z], 0.058, 0.055, 0.062, 9)
    k.barrel(crimson, [x, y + 0.152, z], 0.053, 0.053, 0.037, 9)
  }
}

function bath(k: Kit, z: number, tint: string) {
  k.block(tint, [-0.203, 0.15, z], [0.5, 0.623, 0.541], 0.023)
  for (let i = -3; i <= 3; i++) {
    k.block(i % 2 ? tint : ivory, [0.052, 0.158, z + i * 0.072], [0.018, 0.62, 0.071])
    k.block(i % 2 ? tint : ivory, [-0.205 + i * 0.071, 0.153, z + 0.274], [0.07, 0.611, 0.022])
  }
  k.block('#254458', [0.079, 0.106, z], [0.054, 0.54, 0.285])
  k.block(tint, [0.109, 0.087, z - 0.01], [0.024, 0.492, 0.239])
  k.bead(brass, [0.129, 0.116, z + 0.062], [0.023, 0.022, 0.021])
  k.barrel(dark, [0.13, 0.25, z], 0.051, 0.051, 0.031, 12, [0, 0, pi / 2])
  k.ring(ivory, [0.149, 0.25, z], 0.052, 0.012, [0, pi / 2, 0])
  k.panel(ivory, [0.079, 0.454, z - 0.279], [0.079, 0.675, z], [0.079, 0.454, z + 0.279])
  for (const s of [-1, 1]) {
    k.block(crimson, [-0.173, 0.557, z + 0.157 * s], [0.761, 0.055, 0.401], 0.017, [s * 0.594, 0, 0])
    k.block(ivory, [0.221, 0.54, z + 0.153 * s], [0.042, 0.061, 0.406], 0.01, [s * 0.594, 0, 0])
  }
  k.barrel(tint, [0.105, 0.544, z], 0.047, 0.047, 0.041, 16, [0, 0, pi / 2])
  k.block('#ffdb98', [0.163, -0.138, z], [0.19, 0.04, 0.341])
}

export function umbrellas(k: Kit, x: number, y: number, z: number, radius: number, colour: string) {
  k.line(wood, [x, y, z], [x, y + radius * 1.74, z], radius * 0.046)
  const tip: XYZ = [x, y + radius * 1.663, z]
  const at = (i: number, r: number, h: number): XYZ => [
    x + Math.cos(i * pi / 5) * radius * r, y + radius * h, z + Math.sin(i * pi / 5) * radius * r,
  ]
  for (let i = 0; i < 10; i++) {
    const shade = i % 2 ? ivory : colour
    const a = at(i, 1, 1.301), b = at(i + 1, 1, 1.301)
    k.panel(shade, tip, b, a)
    k.panel(shade, a, b, tip)
    const hem = at(i + 0.5, 0.98, 1.152)
    k.panel(shade, a, b, hem)
    k.panel(shade, hem, b, a)
  }
  k.bead(brass, tip, [0.068 * radius, 0.119 * radius, 0.068 * radius])
}

function person(k: Kit, x: number, y: number, z: number, shirt: string, hat: string, skin: string, wave = false) {
  for (const s of [-1, 1]) {
    k.line('#283959', [x + s * 0.023, y + 0.008, z], [x + s * 0.015, y + 0.088, z], 0.018)
    k.line(skin, [x + s * 0.033, y + 0.14, z], [x + s * 0.087, y + (wave && s === 1 ? 0.214 : 0.083), z + 0.008], 0.014)
  }
  k.bead(shirt, [x, y + 0.117, z], [0.059, 0.078, 0.048])
  k.bead(skin, [x, y + 0.202, z], [0.061, 0.062, 0.062])
  for (const s of [-1, 1]) k.bead(dark, [x + s * 0.023, y + 0.21, z + 0.052], [0.006, 0.012, 0.009])
  k.barrel(hat, [x, y + 0.253, z], 0.082, 0.084, 0.014, 12)
  k.barrel(hat, [x, y + 0.276, z], 0.044, 0.061, 0.044, 10)
}

function lighthouse(parent: Object3D) {
  const k = new Kit()
  k.barrel('#b47553', [0, -0.212, 0], 0.656, 0.782, 0.463, 17)
  k.barrel('#f4d18e', [0, 0.036, 0], 0.636, 0.682, 0.084, 17)
  for (let i = 0; i < 17; i++) {
    const x = Math.sin(i * 2.67), z = Math.cos(i * 2.67), r = 0.088 * (i % 3 + 1)
    k.bead(['#836358', '#b88062', '#d2a183'][i % 3], [x * 0.689, -0.209, z * 0.714], [r, r * 1.21, r * 0.838])
  }
  scrub(k, -0.429, 0.112, -0.09, 0.184)
  scrub(k, 0.003, 0.094, 0.391, 0.16)
  k.barrel(wood, [0, 0.128, 0], 0.335, 0.352, 0.1, 16)
  for (let i = 0; i < 5; i++) {
    const base = 0.274 - i * 0.026
    k.barrel(i % 2 ? crimson : ivory, [0, 0.266 + i * 0.19, 0], base - 0.026, base, 0.19, 18)
    k.bead(dark, [base * 0.51, 0.277 + 0.19 * i, base * 0.77], [0.032, 0.054, 0.035])
  }
  k.barrel(edge, [0, 1.132, 0], 0.262, 0.234, 0.059, 16)
  k.barrel('#ffde69', [0, 1.262, 0], 0.149, 0.152, 0.237, 12)
  for (let j = 0; j < 8; j++) {
    const x = Math.sin(j * pi / 4), z = Math.cos(j * pi / 4)
    k.barrel(dark, [x * 0.149, 1.277, z * 0.149], 0.012, 0.012, 0.241, 6)
    k.barrel(dark, [x * 0.249, 1.197, z * 0.249], 0.009, 0.009, 0.127, 6)
  }
  k.ring(dark, [0, 1.261, 0], 0.25, 0.008, [pi/2, 0, 0])
  k.barrel(crimson, [0, 1.457, 0], 0.016, 0.222, 0.174, 14)
  k.bead(brass, [0, 1.566, 0], [0.038, 0.047, 0.038])
  k.block('#ffde89', [0.272, 0.23, -0.19], [0.371, 0.326, 0.447], 0.013)
  k.block(crimson, [0.302, 0.418, -0.19], [0.419, 0.102, 0.502], 0.031, [0, 0, -0.13])
  k.block(lagoon, [0.341, 0.217, 0.045], [0.096, 0.213, 0.032])
  const base = k.mesh('Lighthouse', parent, [2.47, 0, -4.575])
  base.scale.setScalar(0.843)
}

function pontoon(parent: Object3D) {
  const bathhouse = new Kit()
  jetty(bathhouse, -0.165, 1.277, 2.71)
  bath(bathhouse, -0.784, '#f05937')
  bath(bathhouse, 0, '#1793a3')
  bath(bathhouse, 0.774, '#edd141')
  lifebuoy(bathhouse, [-0.181, 0.213, 1.084])
  bathhouse.block('#ffecd0', [0.325, -0.161, 0.4], [0.32, 0.011, 0.24])
  for (let j = -2; j <= 2; j++) bathhouse.block(lagoon, [0.32 + j * 0.06, -0.15, 0.4], [0.023, 0.008, 0.236])
  person(bathhouse, 0.34, -0.161, 1.017, crimson, ivory, '#d88251', true)
  bathhouse.mesh('Bathing huts', parent, [-3.519, 0, 0.251])
  const jettyKit = new Kit()
  jetty(jettyKit, -0.151, 0.799, 2.059)
  lifebuoy(jettyKit, [0.119, -0.195, 1.04], 0.104)
  person(jettyKit, -0.188, -0.136, -0.737, lagoon, brass, '#ad5b36')
  person(jettyKit, -0.034, -0.136, -0.708, crimson, ivory, '#ffb57d')
  for (const s of [-1, 1]) {
    jettyKit.line(ivory, [s * 0.233, -0.123, 0.988], [s * 0.233, -0.638, 0.988], 0.023)
    jettyKit.ring(ivory, [s * 0.233, -0.123, 0.919], 0.071, 0.016, [0, pi / 2, 0], pi)
  }
  for (let i = 0; i < 3; i++) jettyKit.line('#834324', [-0.246, -0.19 - i * 0.12, 0.99], [0.246, -0.19 - i * 0.12, 0.99], 0.02)
  jettyKit.mesh('Dive ladder', parent, [3.488, 0, -0.971])
  const shore = new Kit()
  shore.oval('#ffe1a3', [0, -0.504, 0], [1.341, 0.441, 0.849])
  shore.oval('#ba714e', [0, -0.5, 0], [1.18, 0.373, 0.795])
  tree(shore, -0.445, -0.144, -0.115, 1.336, -1)
  tree(shore, -0.298, -0.104, -0.189, 0.897, 1)
  scrub(shore, -0.54, -0.075, -0.032, 0.183)
  scrub(shore, -0.818, -0.157, -0.032, 0.116)
  scrub(shore, -0.185, -0.082, -0.294, 0.17)
  umbrellas(shore, 0.45, -0.112, -0.113, 0.343, crimson)
  for (let i = -2; i < 3; i++) {
    const tint = i % 2 ? '#40c5ca' : ivory
    shore.block(tint, [0.224 + 0.051 * i, -0.01, 0.18], [0.052, 0.033, 0.38], 0.009)
    shore.block(tint, [0.224 + 0.051 * i, 0.061, -0.069], [0.052, 0.033, 0.206], 0, [0.942, 0, 0])
  }
  lifebuoy(shore, [0.397, -0.081, 0.411], 0.104, -0.242)
  shore.mesh('Sandy spit', parent, [-1.881, 0, 3.914])
  const far = new Kit()
  far.oval('#ffdc94', [0, -0.463, 0], [1.682, 0.574, 1.123])
  tree(far, -0.401, 0.086, 0, 1.08, -1)
  tree(far, 0.235, 0.093, -0.35, 1.44, 1)
  scrub(far, 0.643, 0.019, 0.11, 0.333)
  scrub(far, -0.622, 0.076, 0.18, 0.226)
  umbrellas(far, -0.12, 0.11, 0.445, 0.286, lagoon)
  far.mesh('Reef', parent, [-5.47, 0, -2.175])
}

function boat(parent: Group, index: number, colour: string) {
  const k = new Kit()
  const trim = '#764431'
  k.bead(colour, [0, 0.033, 0], [0.216, 0.153, 0.484])
  k.bead(ivory, [0, 0.101, 0], [0.221, 0.107, 0.499])
  k.bead(wood, [0, 0.139, 0], [0.19, 0.085, 0.433])
  k.bead(trim, [0, 0.174, 0], [0.143, 0.067, 0.342])
  if (index % 2) {
    k.line(trim, [0, 0.172, -0.091], [0, 1.14, -0.091], 0.017)
    for (const s of [-1, 1]) {
      const colour2 = s < 0 ? colour : ivory
      const top: XYZ = [0, 1.019, -0.074 + 0.038 * s]
      const side: XYZ = [0, 0.346, -0.053 + 0.044 * s]
      const end: XYZ = [0.119, 0.302, -0.047 + (s > 0 ? 0.474 : -0.348)]
      const bulge: XYZ = [0.149, 0.562, -0.05 + s * 0.198]
      k.panel(colour2, top, side, bulge).panel(colour2, top, bulge, side)
      k.panel(colour2, side, end, bulge).panel(colour2, end, side, bulge)
    }
    k.panel(crimson, [0, 1.117, -0.102], [0.089, 1.047, 0.066], [0, 1.017, -0.102])
    k.panel(crimson, [0, 1.017, -0.102], [0.089, 1.047, 0.066], [0, 1.117, -0.102])
  } else {
    k.block(ivory, [0, 0.238, 0.101], [0.275, 0.202, 0.382], 0.041)
    k.block(dark, [0, 0.321, 0.101], [0.283, 0.092, 0.357], 0.015)
    k.block(colour, [0, 0.383, 0.101], [0.315, 0.048, 0.399], 0.021)
    k.barrel(edge, [0, 0.444, 0.025], 0.04, 0.058, 0.176, 12)
    k.barrel(brass, [0, 0.526, 0.025], 0.047, 0.051, 0.037, 12)
    lifebuoy(k, [0.195, 0.151, 0.049], 0.071, pi / 2)
  }
  const boat = k.mesh('Launch' + index, parent)
  const wake = new Kit()
  for (let i = 0; i < 4; i++) {
    const a = i * 0.112 + 0.401
    for (const s of [-1, 1]) wake.bead('#c2fdf2', [s * a * 0.55, 0.007, -a], [0.022, 0.009, 0.09], [0, -s * 0.32, 0])
  }
  const ripples = wake.mesh('Wake', parent)
  ripples.castShadow = false
  return (t: number, x: number, z: number, a: number) => {
    boat.position.set(x, tide + 0.022 * Math.sin(t * 2.318 + index), z)
    boat.rotation.set(0.039 * Math.sin(t * 1.516), a, 0.066 * Math.sin(t * 1.263 + index), 'YXZ')
    ripples.position.set(x, tide, z)
    ripples.rotation.y = a
  }
}

function gulls(parent: Group) {
  const flock = group('Gulls', parent)
  const birds = [0,1,2].map((i) => {
    const b = group('Gull', flock, [0.226*i, 0.045*i, 0.416*i])
    const body = new Kit()
    body.bead(ivory, [0, 0, 0], [0.053, 0.04, 0.096])
    body.bead(brass, [0, 0.025, 0.085], [0.027, 0.019, 0.055])
    body.mesh('Beak', b)
    return [-1,1].map((s) => {
      const wing = new Kit()
      wing.bead('#fff7e2', [s * 0.104, 0.043, 0], [0.136, 0.028, 0.061], [0,0,s * 0.28])
      wing.bead('#3a5a72', [s * 0.245, 0.035, -0.024], [0.092, 0.023, 0.035], [0,0,-0.43*s])
      return wing.mesh('Wing', b)
    })
  })
  return (t: number) => {
    const orbit = t * 0.138
    flock.position.set(6.14 * Math.cos(orbit), 0.831 + 0.112 * Math.sin(t * 0.529), 5.86 * Math.sin(orbit))
    flock.rotation.y = -orbit
    birds.forEach(([a,b], i) => {
      a.rotation.z = Math.sin(t * 5 + i) * 0.538
      b.rotation.z = -a.rotation.z
    })
  }
}

export function harbourProps(parent: Group) {
  lighthouse(parent)
  pontoon(parent)
  const ferry = boat(parent, 0, crimson)
  const yacht = boat(parent, 1, lagoon)
  const tug = boat(parent, 2, '#1d7194')
  const sloop = boat(parent, 3, '#f27142')
  const fly = gulls(parent)
  const strollers = [0, 1].map((i) => {
    const k = new Kit()
    person(k, 0, 0, 0, i ? crimson : lagoon, i ? brass : ivory, i ? '#f79773' : '#c06447', !!i)
    return k.mesh('Strolling', parent)
  })
  return (seconds: number) => {
    const t = seconds
    ferry(t, 4.568 + 0.23 * Math.sin(0.13 * t), 0.6 + Math.sin(0.144 * t) * 3.171, 0.093 + 1.48 * (1 - Math.tanh(5 * Math.cos(t * 0.144))))
    yacht(t, -3.755 + 0.19 * Math.sin(0.151 * t), 2.612 + Math.sin(t * 0.081 + 0.648) * 0.412, 0.34 + 0.152 * Math.sin(t * 0.173))
    tug(t, -0.67 + 1.578 * Math.cos(t * 0.249), -3.812 - 0.284 * Math.sin(t * 0.249), -1.27 + t * 0.249)
    sloop(t, 3.298 + 0.423 * Math.cos(t * 0.123), 3.477 + 0.334 * Math.sin(t * 0.289), -0.34 - t * 0.112)
    fly(t)
    strollers.forEach((p, i) => {
      const a = i * 0.82 + t * 0.468
      p.position.set(-3.166 - 0.123 * i, -0.156 + Math.abs(Math.sin(t * 6 + i)) * 0.019, 0.099 + 0.68 * Math.sin(a))
      p.rotation.y = (1 - Math.tanh(9 * Math.cos(a))) * 1.571
      p.rotation.z = Math.sin(t * 6 + i) * 0.087
    })
  }
}
