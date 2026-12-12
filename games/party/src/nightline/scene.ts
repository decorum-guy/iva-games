import { T, ball, bake, box, clean, cone, group, lights, lit, mesh, put, ring, rng, rod } from '../atelier'
import { positions, edges, lines } from './data'
import type { RailView } from './rules'
const angle = 0.8
const warm = '#ffe1a0',
  roof = ['#237285', '#9c3840', '#24538a', '#613965', '#38806e']
const stone = ['#f6d79e', '#e4a599', '#ffddbf', '#c5ceda', '#ecc19c']
const dial = Math.PI * 2
function island(p: T.Group, id: number, season: number) {
  const random = rng(43 + id * 71),
    cap = roof[id % 5]
  const ground = ['#4b9670', '#53875b', '#b46d3b', '#b9dee0'][season]
  const tree = ['#278574', '#216b57', '#d96238', '#cde6ec'][season]
  const rock = ['#21465f', '#203856', '#493c63', '#3c5f81'][season]
  const tilt = random() * dial
  const coast = group(p)
  coast.rotation.y = tilt
  cone(coast, rock, 0, -0.34, 0, 1.52, 0.62, 1.33, 10)
  cone(coast, '#cdc3a0', 0, -0.069, 0, 1.39, 0.11, 1.35, 10)
  cone(coast, ground, 0, -0.012, 0, 1.35, 0.105, 1.3, 10)
  for (let n = 0; n < 11; n++) {
    const a = (dial * (n + random() * 0.32)) / 11,
      c = Math.cos(a),
      s = Math.sin(a)
    const size = 0.13 + random() * 0.27
    cone(coast, rock, c * 1.35, -0.46, s * 1.35, size, 0.46 + random() * 0.34, size * 0.78, 5)
    if (n % 3 !== 2) {
      const x = c * 1.08,
        z = s * 1.08,
        h = 0.28 + random() * 0.56
      cone(coast, '#433948', x, 0.138, z, 0.048, 0.215, 0.043, 5)
      cone(coast, tree, x, 0.11 + h * 0.42, z, 0.17 + h * 0.13, h * 0.8, 0.02, 6)
      cone(coast, n % 2 ? '#64b780' : tree, x, 0.14 + h * 0.81, z, h * 0.23 + 0.065, h * 0.57, 0.008, 6)
    }
  }
  const house = (x: number, z: number, r: number, h: number, style: number) => {
    const o = group(p, x, 0, z)
    o.rotation.y = 0.23 - random() * 0.55
    box(o, stone[(id + style) % 5], 0, h * 0.5 + 0.03, 0, 2 * r, h, r * 1.9)
    box(o, '#835139', 0, 0.12, 0, 2.1 * r, 0.12, 2 * r)
    for (let floor = 0.29; floor < h - 0.08; floor += 0.29) {
      for (const side of [-1, 1]) {
        box(o, '#673c34', side * r * 0.52, floor, r * 0.96, r * 0.49, 0.184, 0.023)
        box(o, warm, side * r * 0.52, floor, r, r * 0.31, 0.142, 0.03)
        box(o, warm, side * r * 1.012, floor, 0, 0.033, 0.125, r * 0.59)
      }
    }
    if (style === 1) {
      cone(o, cap, 0, h + 0.25, 0, r * 1.62, 0.49, 0.038, 4).rotation.y = Math.PI / 4
      cone(o, '#ffd989', 0, h + 0.53, 0, 0.054, 0.21, 0.023, 6)
    } else {
      box(o, cap, 0, h + 0.089, 0, 2.3 * r, 0.17, 2.24 * r)
      if (style === 2) {
        ball(o, cap, 0, h + 0.176, 0, r * 1.08, r * 1.12, r * 1.08, 11)
        cone(o, '#faca73', 0, h + 0.38 + r, 0, 0.057, 0.45, 0.008, 6)
      } else box(o, '#662f31', r * 0.6, h + 0.26, 0, 0.092, 0.29, 0.12)
    }
  }
  if (id === 0 || id === 6 || id === 16) {
    for (let j = 0; j < 4; j++)
      cone(
        p,
        j % 2 ? '#fff5d0' : '#b73539',
        0,
        0.23 + j * 0.369,
        -0.32,
        0.41 - j * 0.039,
        0.37,
        0.37 - j * 0.039,
        9,
      )
    cone(p, '#1b3450', 0, 1.535, -0.32, 0.443, 0.12, 0.438, 10)
    cone(p, warm, 0, 1.748, -0.32, 0.28, 0.37, 0.28, 10)
    cone(p, cap, 0, 2.066, -0.32, 0.451, 0.32, 0, 10)
  } else if (id === 9) {
    for (const x of [-0.6, 0, 0.6]) house(x, -0.45, 0.29, x ? 1.32 : 1.88, 2)
    house(0, 0.15, 0.41, 1.22, 1)
  } else if (id === 7 || id === 15 || id === 3) {
    house(0, -0.22, 0.467, 0.69, 0)
    for (const x of [-0.58, 0.58]) for (const z of [-0.59, 0.08]) house(x, z, 0.212, 1 + random() * 0.52, 1)
  } else {
    house(-0.05, -0.4, 0.379, 0.74 + random() * 0.84, id % 3)
    house(0.55, 0.14, 0.275, 0.48 + random() * 0.48, (id + 1) % 3)
    house(-0.58, 0.07, 0.29, 0.5 + random() * 0.22, 1)
  }
  box(p, '#b07554', 0, 0.071, 0.86, 1.115, 0.1, 0.79)
  for (const x of [-0.5, 0.5]) {
    box(p, '#603834', x, 0.18, 1.15, 0.071, 0.36, 0.076)
    box(p, warm, x, 0.389, 1.15, 0.105, 0.115, 0.1)
  }
}
function ocean(s: T.Scene, season: number) {
  const uniforms = {
    time: { value: 0 },
    ink: { value: new T.Color(['#062946', '#072e43', '#261d3f', '#102d54'][season]) },
    lagoon: { value: new T.Color(['#187e89', '#146e80', '#82495a', '#327094'][season]) },
  }
  const shader = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
 varying vec2 coord;
 void main(){coord=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
 varying vec2 coord;
 uniform float time;
 uniform vec3 ink,lagoon;
 void main(){
  vec2 p=coord*vec2(1.,2.);
  float a=sin(p.x*.62+cos(p.y*.38+time*.22)), b=sin(p.y*.54+time*.36);
  float caustic=.45+.21*a+.12*b;
  float wave=.5+.5*sin(p.y*6.+a*4.+sin(p.x*3.1+time*.91)+time*1.4);
  vec3 colour=mix(ink,lagoon,caustic*.53)+vec3(.012,.065,.09)*pow(wave,17.)*max(a+b,0.);
  gl_FragColor=vec4(colour,1.);
  #include <colorspace_fragment>
 }`,
  })
  const plane = mesh(s, shader, new T.PlaneGeometry(90, 90), 0, -0.645, 0)
  plane.rotation.x = -Math.PI * 0.5
  plane.castShadow = false
  return uniforms.time
}
function train(parent: T.Object3D, color: string) {
  const t = group(parent)
  box(t, '#071323', 0, 0.134, 0, 1.24, 0.148, 0.49)
  box(t, color, 0.43, 0.393, 0, 0.46, 0.54, 0.532)
  box(t, warm, 0.43, 0.486, 0, 0.28, 0.189, 0.55)
  box(t, '#1e2b3c', 0.43, 0.702, 0, 0.567, 0.091, 0.61)
  rod(t, color, [-0.594, 0.39, 0], [0.22, 0.39, 0], 0.219, 0.219, 12)
  cone(t, '#151931', -0.38, 0.69, 0, 0.074, 0.34, 0.118, 9)
  box(t, warm, -0.613, 0.404, 0, 0.09, 0.158, 0.185)
  for (const x of [-0.46, 0, 0.46]) rod(t, '#c34c2d', [x, 0.136, -0.265], [x, 0.136, 0.265], 0.14, 0.14, 9)
  bake(t)
  return t
}
export function cartography(node: HTMLCanvasElement, season: number) {
  const gl = new T.WebGLRenderer({
    canvas: node,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  const s = new T.Scene(),
    camera = new T.OrthographicCamera(-12, 12, 10, -10, 0.1, 120)
  camera.position.set(0, 40 * angle, 40 * Math.sqrt(1 - angle ** 2))
  camera.lookAt(0, 0, 0)
  gl.shadowMap.enabled = true
  gl.shadowMap.type = T.PCFShadowMap
  gl.shadowMap.autoUpdate = false
  lights(s, '#a8e1ff', '#9291ad', 1.62, '#ffdea6', [-9, 15, 3], 2.42, 19)
  put(new T.DirectionalLight('#aeeeff', 1.45), s, 3, 6, -6)
  const clock = ocean(s, season)
  const body = group(s),
    rails = group(s),
    preview = group(s)
  const trains = lines.map((color) => train(s, color))
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  let dx = 5,
    dz = 5,
    board = '',
    selected = '',
    last = -100,
    t0 = 0,
    tag = '',
    handle = 0,
    quiet = false,
    active = false
  const loc = (i: number) => new T.Vector3(positions[i].x * dx, 0, positions[i].y * dz)
  const segment = (root: T.Group, a: number, b: number) => {
    const v = loc(a),
      w = loc(b),
      bar = group(root, (v.x + w.x) * 0.5, 0, (v.z + w.z) * 0.5)
    bar.rotation.y = Math.atan2(v.z - w.z, w.x - v.x)
    return { bar, length: v.distanceTo(w) }
  }
  const resize = () => {
    const w = node.clientWidth,
      h = node.clientHeight
    if (!w || !h) return
    gl.setPixelRatio(Math.min(3, devicePixelRatio, Math.sqrt(2950000 / (w * h))))
    gl.setSize(w, h, false)
    const scale = Math.min(w / 24, h / 18)
    camera.left = -w / scale / 2
    camera.right = -camera.left
    camera.top = h / scale / 2
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    dx = (0.2 * w) / scale
    dz = (0.192 * h) / scale / angle
    clean(body)
    positions.forEach((_, i) => {
      const a = group(body)
      a.position.copy(loc(i))
      island(a, i, season)
    })
    bake(body)
    board = ''
    selected = ''
    gl.shadowMap.needsUpdate = true
    if (state) update(state, path, step)
  }
  let state: RailView | undefined,
    path: number[] = [],
    step = 0
  const update = (d: RailView, way: number[], v: number) => {
    state = d
    path = way
    step = v
    const layout = [...d.owner, ...d.stations, ...d.fast].join(',')
    if (layout !== board) {
      clean(rails)
      for (const [k, { a, b }] of edges.entries()) {
        const owner = d.owner[k],
          { bar, length } = segment(rails, a, b)
        if (owner < 0) {
          for (let j = -2; j <= 2; j++)
            box(bar, '#6291aa', (j * (length - 2.55)) / 5, -0.287, 0, 0.118, 0.043, 0.041)
          continue
        }
        box(bar, '#1b2f3c', 0, -0.083, 0, length - 2.28, 0.25, 0.489)
        for (const sign of [-1, 1]) {
          box(bar, lines[owner], 0, 0.124, 0.144 * sign, length - 1.42, 0.09, 0.068)
          box(bar, '#d7c6a9', sign * (length / 2 - 1.43), -0.33, 0, 0.226, 0.59, 0.56)
        }
        for (let j = -4; j <= 4; j++)
          box(bar, d.fast[k] ? '#ffdab2' : '#846657', (j * (length - 2.1)) / 9, 0.066, 0, 0.105, 0.071, 0.437)
      }
      d.stations.forEach((owner, j) => {
        if (owner < 0) return
        const root = group(rails)
        root.position.copy(loc(j))
        cone(root, '#ffe7be', 0.727, 0.914, 0.374, 0.043, 1.84, 0.041, 6)
        box(root, lines[owner], 1.085, 1.61, 0.374, 0.72, 0.413, 0.073)
        ring(root, lines[owner], 0, 0.071, 0, 1.384, 0.078).rotation.x = -Math.PI * 0.5
      })
      bake(rails)
      board = layout
      gl.shadowMap.needsUpdate = true
    }
    const id = way.join(',') + '-' + d.today.city
    if (selected !== id) {
      clean(preview)
      const glow = lit('#ffffa9'),
        target = loc(d.today.city)
      ring(preview, lit('#ffbd4a'), target.x, 0.01, target.z, 1.58, 0.038).rotation.x = Math.PI * 0.5
      for (let j = 0; j < way.length; j++) {
        const q = loc(way[j])
        ring(preview, glow, q.x, 0.16, q.z, 1.54, 0.065).rotation.x = Math.PI * 0.5
        if (j) {
          const { bar, length } = segment(preview, way[j - 1], way[j])
          box(bar, glow, 0, 0.23, 0, length - 2.94, 0.088, 0.145)
        }
      }
      selected = id
    }
    const movement = d.runs.join('|') + '-' + step
    if (movement !== tag) {
      tag = movement
      t0 = performance.now()
    }
    quiet = false
    active = true
  }
  const observer = new ResizeObserver(resize)
  observer.observe(node)
  resize()
  function frame(time: number) {
    handle = requestAnimationFrame(frame)
    if (!active || !state || document.hidden || gl.getContext().isContextLost() || quiet || time - last < 32)
      return
    last = time
    const t = still.matches ? 10 : (time - t0) * 0.001
    clock.value = still.matches ? 0 : time / 1000
    trains.forEach((train, j) => {
      const r = state!.runs[j]
      train.visible = !!r?.length
      if (!train.visible) return
      const f = Math.min(1, Math.max(0, (t - 0.15 * j) / (0.95 + 0.62 * r.length))),
        travel = 0.25 + (r.length - 1.5) * (f * f * (3 - 2 * f))
      const k = Math.floor(travel),
        a = loc(r[k]),
        b = loc(r[k + 1])
      train.position.copy(a).lerp(b, travel - k)
      train.position.y = 0.18
      train.rotation.y = Math.atan2(b.z - a.z, a.x - b.x)
      train.translateZ((j - 1.5) * 0.084)
    })
    gl.render(s, camera)
    node.dataset.ready = 'true'
    quiet = still.matches
  }
  frame(performance.now())
  return {
    update,
    close() {
      cancelAnimationFrame(handle)
      observer.disconnect()
      clean(s)
      gl.dispose()
      delete node.dataset.ready
    },
  }
}
