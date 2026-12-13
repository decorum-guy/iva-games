import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { View } from './table'
export { T }
export type V = [number, number, number]
type Root = T.Object3D
export type Surface = string | number | T.Material
export interface SetDesign {
  focus: V
  eye: V
  span: number
  width: number
  drift?: number
  // Optional close-up on a resolved move. The UI never waits for it.
  shot?: (age: number, view: View) => { focus: V; direction: V; width: number; span: number; mix: number } | undefined
  update: (view: View | undefined, l: 0 | 1) => void
  tick: (t: number, age: number, view?: View) => void
}
export type Build = (scene: T.Scene, master: T.Group) => SetDesign
export const pi = Math.PI
export const seatColors = [
  '#ffc262',
  '#70e1db',
  '#fa8176',
  '#a3b8ff',
  '#bde361',
  '#eb9dff',
  '#f497c0',
  '#f4e7bb',
]
export function rng(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export const clamp = (n: number) => Math.max(0, Math.min(1, n))
export const ease = (n: number) => {
  const a = clamp(n)
  return a * a * (3 - 2 * a)
}
export const snap = (n: number) => 1 - Math.exp(-7 * Math.max(0, n)) * Math.cos(10 * Math.max(0, n))
export function put<A extends Root>(o: A, p: Root, x = 0, y = 0, z = 0) {
  o.position.set(x, y, z)
  p.add(o)
  return o
}
export const group = (p: Root, x = 0, y = 0, z = 0) => put(new T.Group(), p, x, y, z)
export function finish(col: Surface, rough = 0.68, metalness = 0) {
  return col instanceof T.Material
    ? col
    : new T.MeshStandardMaterial({ color: col, roughness: rough, metalness })
}
export const brass = (color = '#e4a95c') => finish(color, 0.27, 0.68)
export function lit(color: T.ColorRepresentation, power = 1) {
  return new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), toneMapped: false })
}
export const mesh = (p: Root, c: Surface, g: T.BufferGeometry, x: number, y: number, z: number) => {
  const m = put(new T.Mesh(g, finish(c)), p, x, y, z)
  m.castShadow = m.receiveShadow = !(m.material instanceof T.MeshBasicMaterial)
  return m
}
export function box(
  p: Root,
  c: Surface,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0,
) {
  return mesh(
    p,
    c,
    r ? new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2, h / 2, d / 2)) : new T.BoxGeometry(w, h, d),
    x,
    y,
    z,
  )
}
export function ball(
  p: Root,
  c: Surface,
  x: number,
  y: number,
  z: number,
  w: number,
  h = w,
  d = w,
  seg = 20,
) {
  const o = mesh(p, c, new T.SphereGeometry(1, seg, Math.ceil(seg * 0.65)), x, y, z)
  o.scale.set(w, h, d)
  return o
}
export function cone(
  p: Root,
  c: Surface,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  top = r,
  seg = 24,
) {
  return mesh(p, c, new T.CylinderGeometry(top, r, h, seg), x, y, z)
}
export function ring(
  p: Root,
  c: Surface,
  x: number,
  y: number,
  z: number,
  r: number,
  t = 0.035,
  arc = pi * 2,
  n = 36,
) {
  return mesh(p, c, new T.TorusGeometry(r, t, 7, n, arc), x, y, z)
}
export function turned(
  p: Root,
  c: Surface,
  x: number,
  y: number,
  z: number,
  profile: [number, number][],
  seg = 28,
) {
  return mesh(
    p,
    c,
    new T.LatheGeometry(
      profile.map(([r, y]) => new T.Vector2(r, y)),
      seg,
    ),
    x,
    y,
    z,
  )
}
export function rod(p: Root, c: Surface, a: V, b: V, r: number, tip = r, sides = 10) {
  const av = new T.Vector3(...a),
    bv = new T.Vector3(...b),
    mid = av.clone().lerp(bv, 0.5)
  const o = cone(p, c, mid.x, mid.y, mid.z, r, av.distanceTo(bv), tip, sides)
  o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), bv.sub(av).normalize())
  return o
}
export function curve(p: Root, c: Surface, points: V[], r: number, seg = 20) {
  return mesh(
    p,
    c,
    new T.TubeGeometry(new T.CatmullRomCurve3(points.map((q) => new T.Vector3(...q))), seg, r, 7),
    0,
    0,
    0,
  )
}
export function plate(p: Root, c: Surface, x: number, y: number, z: number, w: number, h: number) {
  const o = mesh(p, c, new T.PlaneGeometry(w, h), x, y, z)
  o.castShadow = false
  return o
}
export function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const a = document.createElement('canvas')
  a.width = w
  a.height = h
  draw(a.getContext('2d')!)
  const t = new T.CanvasTexture(a)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
export function print(
  p: Root,
  text: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  color = '#ffe0a6',
  bg = '',
  face = 'sans-serif',
  style = '800',
) {
  const height = 128,
    width = Math.max(128, Math.round((height * w) / h))
  const tex = canvas(width, height, (g) => {
    if (bg) {
      g.fillStyle = bg
      g.fillRect(0, 0, width, height)
    }
    g.fillStyle = color
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = style + ' ' + Math.round(height * 0.77) + 'px ' + face
    g.fillText(text, width / 2, height * 0.54, width * 0.96)
  })
  return plate(
    p,
    new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }),
    x,
    y,
    z,
    w,
    h,
  )
}
const soft = () =>
  canvas(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    for (const [a, b] of [
      [0, 1],
      [0.22, 0.64],
      [0.55, 0.22],
      [1, 0],
    ])
      g.addColorStop(a, 'rgba(255,255,255,' + b + ')')
    c.fillStyle = g
    c.fillRect(0, 0, 64, 64)
  })
export function halo(p: Root, x: number, y: number, z: number, w: number, c: string, power = 0.5) {
  const t = new T.SpriteMaterial({
    map: soft(),
    color: c,
    transparent: true,
    opacity: power,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  const s = put(new T.Sprite(t), p, x, y, z)
  s.scale.set(w, w, 1)
  return s
}
export function shade(p: Root, x: number, y: number, z: number, w: number, d: number, a = 0.75) {
  const q = plate(
    p,
    new T.MeshBasicMaterial({
      color: '#190e13',
      transparent: true,
      depthWrite: false,
      opacity: a,
      map: soft(),
    }),
    x,
    y,
    z,
    w,
    d,
  )
  q.rotation.x = -pi / 2
  return q
}
export function point(p: Root, c: string, x: number, y: number, z: number, power: number, dist = 12) {
  return put(new T.PointLight(c, power, dist, 2), p, x, y, z)
}
export function lights(
  s: T.Scene,
  sky: string,
  bottom: string,
  amb: number,
  sun: string,
  dir: V,
  brightness: number,
  size = 10,
) {
  s.add(new T.HemisphereLight(sky, bottom, amb))
  const key = put(new T.DirectionalLight(sun, brightness), s, ...dir)
  key.castShadow = true
  key.shadow.mapSize.set(1536, 1536)
  Object.assign(key.shadow.camera, { left: -size, right: size, bottom: -size, top: size, near: 0.1, far: 90 })
  key.shadow.bias = -0.00022
  key.shadow.normalBias = 0.018
  key.shadow.radius = 2
  return key
}
export function sky(s: T.Scene, top: string, base: string) {
  s.background = canvas(8, 512, (g) => {
    const a = g.createLinearGradient(0, 0, 0, 512)
    a.addColorStop(0, top)
    a.addColorStop(1, base)
    g.fillStyle = a
    g.fillRect(0, 0, 8, 512)
  })
}
export function motes(p: Root, bounds: V, n: number, c: string, size = 0.032, seed = 30) {
  const random = rng(seed),
    positions = []
  for (let i = 0; i < n; i++)
    positions.push((random() - 0.5) * bounds[0], (random() - 0.5) * bounds[1], (random() - 0.5) * bounds[2])
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  return put(
    new T.Points(
      g,
      new T.PointsMaterial({
        color: c,
        size,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        blending: T.AdditiveBlending,
        map: soft(),
      }),
    ),
    p,
  )
}
// Collapse motionless parts in their parent’s coordinates. Moving joints stay independent.
export function bake(root: Root) {
  root.updateWorldMatrix(true, true)
  const inv = root.matrixWorld.clone().invert()
  const buckets = new Map<
    string,
    { material: T.MeshStandardMaterial; list: T.BufferGeometry[]; source: T.Mesh[] }
  >()
  root.traverse((o) => {
    if (!(o instanceof T.Mesh) || o instanceof T.InstancedMesh || o.children.length) return
    const m = o.material
    if (
      !(m instanceof T.MeshStandardMaterial) ||
      m.map ||
      m.normalMap ||
      m.transparent ||
      m.vertexColors ||
      m.emissive.getHex() !== 0
    )
      return
    const key = [m.roughness, m.metalness, m.flatShading, m.side, o.castShadow, o.receiveShadow].join('/')
    let b = buckets.get(key)
    if (!b) {
      b = { material: m.clone(), list: [], source: [] }
      b.material.vertexColors = true
      b.material.color.setScalar(1)
      buckets.set(key, b)
    }
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    g.applyMatrix4(inv.clone().multiply(o.matrixWorld))
    for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a)
    const count = g.attributes.position.count,
      colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) m.color.toArray(colors, 3 * i)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    b.list.push(g)
    b.source.push(o)
  })
  for (const b of buckets.values()) {
    if (!b.list.length) continue
    if (b.list.length === 1) {
      b.material.dispose()
      b.list[0].dispose()
      continue
    }
    const merged = mergeGeometries(b.list)
    const object = mesh(root, b.material, merged, 0, 0, 0)
    object.castShadow = b.source[0].castShadow
    object.receiveShadow = b.source[0].receiveShadow
    b.source.forEach((o) => {
      o.removeFromParent()
      o.geometry.dispose()
    })
    b.list.forEach((g) => g.dispose())
  }
  return root
}
export function clean(root: Root) {
  const materials = new Set<T.Material>()
  root.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Sprite) {
      if (!(o instanceof T.Sprite)) o.geometry.dispose()
      if (o instanceof T.InstancedMesh) o.dispose()
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m)
    } else if (o instanceof T.DirectionalLight) o.shadow.dispose()
  })
  materials.forEach((m) => {
    for (const t of Object.values(m)) if (t instanceof T.Texture) t.dispose()
    m.dispose()
  })
  root.clear()
}
