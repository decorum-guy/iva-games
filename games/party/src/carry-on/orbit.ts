import {
  T,
  canvas,
  rng,
  pi,
  mesh,
  group,
  lit,
  halo,
  motes,
  ball,
  ring,
  box,
  cone,
  rod,
  bake,
  brass,
  print,
} from '../atelier'
// Seeded spherical terrain. Sample a periodic grid in longitude to hide the seam.
const random = rng(90)
const pixels = Float32Array.from({ length: 65536 }, () => random())
function noise(x: number, y: number, n: number) {
  const ax = Math.floor(x),
    ay = Math.floor(y),
    f = x - ax,
    q = y - ay,
    u = f * f * (3 - 2 * f),
    v = q * q * (3 - 2 * q)
  const get = (i: number, j: number) => pixels[(((ay + j) & 255) << 8) + (((ax + i) % n) & 255)]
  return (1 - v) * ((1 - u) * get(0, 0) + u * get(1, 0)) + v * ((1 - u) * get(0, 1) + u * get(1, 1))
}
function texture() {
  const w = 1024,
    h = 512
  return canvas(w, h, (g) => {
    const bytes = g.createImageData(w, h)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const u = x / w,
          v = y / h
        let value = 0,
          cloud = 0
        for (let k = 0; k < 7; k++) {
          const n = 7 << k
          value += (noise(u * n, (v * n) / 2 + 266, n) - 0.5) * 0.57 ** k
          cloud +=
            (noise(u * n * 2, v * n * 0.96 + 211 + Math.cos(u * 6 * pi + v * 11) * n * 0.03, n * 2) - 0.5) *
            0.662 ** k
        }
        const cover = Math.min(1, Math.max(0, (cloud - 0.145) * 2.45)),
          snow = Math.min(1, Math.max(0, (Math.abs(v - 0.5) - 0.38) * 12 + value))
        const c =
          value < 0.012
            ? [9, 39 + value * 44, 90 + value * 59]
            : value < 0.033
              ? [34, 131, 152]
              : value < 0.38
                ? [65 + value * 146, 116 + value * 82, 87 + value * 56]
                : [151, 130, 94]
        const i = (y * w + x) * 4
        for (let j = 0; j < 3; j++) bytes.data[i + j] = c[j] + (245 - c[j]) * Math.max(snow, cover)
        bytes.data[i + 3] = 255
      }
    g.putImageData(bytes, 0, 0)
  })
}
export function skyport(s: T.Scene) {
  s.background = new T.Color('#040b21')
  const stars = group(s, 0, 4, -35)
  for (const j of [1, 2, 3]) motes(stars, [91, 54, 10], 1300 / j, '#d7efff', j * 0.18, 546 * j).position.z = j
  const rock = group(s, 4.1, -16.3, -24)
  const surface = mesh(
    rock,
    new T.MeshPhongMaterial({
      map: texture(),
      color: 0x86abd4,
      shininess: 4,
      emissive: '#082351',
      emissiveIntensity: 0.57,
    }),
    new T.SphereGeometry(20.3, 96, 60),
    0,
    0,
    0,
  )
  surface.rotation.z = -0.42
  const rim = mesh(
    rock,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
 varying vec3 vNormal; varying vec3 viewDir;
 void main(){vec4 v=modelViewMatrix*vec4(position,1.);vNormal=normalMatrix*normal;viewDir=-v.xyz;gl_Position=projectionMatrix*v;}`,
      fragmentShader: `
 varying vec3 vNormal;varying vec3 viewDir;
 void main(){float n=max(0.,dot(normalize(vNormal),normalize(viewDir)));float edge=pow(1.-n,5.);gl_FragColor=vec4(.17,.58,1.,edge*1.9);}`,
    }),
    new T.SphereGeometry(20.53, 88, 52),
    0,
    0,
    0,
  )
  rim.renderOrder = 2
  const sun = group(s, -6.57, 5.29, -19)
  ball(sun, lit('#ffffde'), 0, 0, 0, 0.49)
  halo(sun, 0, 0, 0.1, 8, '#ffb052', 0.53)
  halo(sun, 0, 0, 0.45, 2.9, '#feecaa', 1)
  const station = group(s, -6.7, 4.85, -13.7)
  const alloy = brass('#8f9daa')
  for (const i of [-1, 1]) {
    const hoop = ring(station, alloy, 0, 0, i * 0.7, 2.9, 0.213)
    hoop.scale.x = 0.57
    const lamps = ring(station, lit('#b6ffff'), 0, 0, i * 0.7, 2.8, 0.025)
    lamps.scale.x = 0.57
    for (let j = 0; j < 6; j++) {
      const t = (j * pi) / 3
      rod(station, alloy, [0, 0, i * 0.7], [1.61 * Math.sin(t), 2.88 * Math.cos(t), i * 0.7], 0.07)
    }
  }
  box(station, '#4e5564', 0, 0, 0, 0.9, 0.76, 4.6, 0.15)
  for (let k = 0; k < 5; k++)
    box(station, k === 2 ? '#e56f0b' : '#303b4f', 0, 0, k * 0.46 - 1, 1.16, 1.04, 0.36, 0.065)
  bake(station)
  station.rotation.z = 0.33
  station.rotation.y = 0.56
  const shuttle = group(s, 6, 6, -14)
  const pearl = '#e6e9e9',
    orange = '#d65613'
  box(shuttle, pearl, 0, 0, 0, 4.7, 1.25, 1.45, 0.54)
  box(shuttle, orange, -0.51, 0, 0, 1.3, 1.29, 1.51, 0.19)
  box(shuttle, '#194165', 1.45, 0.15, 0.41, 1.21, 0.56, 0.58, 0.21)
  box(shuttle, pearl, -1.47, 0.74, 0, 1.1, 1.29, 0.17, 0.08).rotation.z = 0.34
  box(shuttle, orange, -0.77, 0, 0, 1.19, 0.165, 4.41, 0.072).rotation.y = 0.22
  for (const sign of [-1, 1]) {
    cone(shuttle, alloy, -2, -0.18, 0.55 * sign, 0.44, 1.07).rotation.z = pi / 2
    halo(shuttle, -2.8, -0.18, 0.55 * sign, 2.52, '#63e1ff', 0.82)
  }
  print(shuttle, '07', -0.65, 0.01, 0.77, 0.71, 0.46)
  bake(shuttle)
  return (t: number) => {
    surface.rotation.y = t * 0.013 + 3.1
    stars.rotation.z = t * 0.002
    station.rotation.z = 0.32 + t * 0.065
    shuttle.position.x = 5.64 + Math.sin(t * 0.21) * 1.86
    shuttle.position.y = 6.1 + 0.36 * Math.sin(t * 0.84)
    shuttle.rotation.z = 0.17 + 0.05 * Math.sin(t * 0.5)
    shuttle.rotation.y = -0.91
  }
}
