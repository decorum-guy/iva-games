import { T, ball, bake, box, clean, cone, group, lights, lit, mesh, put, ring, rng, rod } from '../atelier'
import { positions, edges, lines } from './data'
import type { RailView } from './rules'
import { releaseOnExit, softwareGL } from './rendering'
import { landmarks, locomotive, rollingStock, type Kit } from './models'
import { timetable } from './timetable'
import { arrival } from './arrival'
const angle = 0.8
const warm = '#ffe1a0',
  roof = ['#237285', '#9c3840', '#24538a', '#613965', '#38806e']
const stone = ['#f6d79e', '#e4a599', '#ffddbf', '#c5ceda', '#ecc19c']
const dial = Math.PI * 2
function island(p: T.Group, id: number, season: number, kit?: Kit) {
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
    if (n % 3 !== 2 && !(c > 0.32 && s > -0.08)) {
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
  const landmark = landmarks.get(id)
  if (landmark && kit) {
    const place = kit(p, landmark)
    place.position.set(0, 0.04, -0.18)
    place.rotation.y = id === 8 ? -0.19 : 0.08
    if (id === 18) place.scale.setScalar(0.85)
  } else if (id === 1 || id === 12) {
    for (const x of [-0.54, 0.54]) house(x, -0.11, 0.29, id === 12 ? 1.13 : 0.77, 1)
    house(0, -0.27, 0.376, 1.56, 1)
    rod(p, '#203952', [0, 1.31, 0.14], [0, 1.31, 0.175], 0.287, 0.287, 24)
    ring(p, warm, 0, 1.31, 0.191, 0.238, 0.035)
    rod(p, warm, [0, 1.31, 0.205], [0, 1.508, 0.205], 0.022)
    rod(p, warm, [0, 1.31, 0.205], [0.137, 1.31, 0.205], 0.022)
  } else if (id === 3) {
    const sail = group(p, -0.04, 0, 0)
    sail.rotation.y = 0.35
    box(sail, '#754533', 0, 0.36, 0, 1.68, 0.46, 0.621, 0.13)
    for (const x of [-0.386, 0.364]) {
      cone(sail, '#482630', x, 1.097, 0, 0.041, 1.94, 0.04, 6)
      for (let q = 0; q < 2; q++) {
        const y = 0.986 + q * 0.572
        box(
          sail,
          q === 1 ? '#fff5dc' : '#ffe6b4',
          x,
          y,
          0.11,
          0.73 - q * 0.18,
          0.528,
          0.208,
          0.064,
        ).rotation.x = 0.12
        box(sail, cap, x, y, 0.223, 0.118, 0.472, 0.018)
      }
      box(sail, '#d63738', x + 0.149, 1.961, 0.018, 0.333, 0.164, 0.065)
    }
  } else if (id === 4 || id === 15) {
    for (let n = 0; n < 6; n++) {
      const o = group(p, 0.6 * Math.cos(n * 1.1), 0.124, 0.56 * Math.sin(n * 1.1))
      const h = 1.1 + random() * 0.91
      o.rotation.z = 0.51 * o.position.x
      cone(o, id === 15 ? '#63afd6' : '#567b87', 0, h * 0.39, 0, 0.328, h * 0.76, 0.301, 5)
      cone(o, id === 15 ? '#b8f5fb' : '#f4f3ea', 0, h * 0.88, 0, 0.312, h * 0.33, 0, 5)
    }
    house(0.3, 0.503, 0.261, 0.62, 1)
  } else if (id === 5) {
    for (const z of [-0.22, 0.19]) {
      ring(p, '#f4904e', 0, 1.08, z, 0.874, 0.047)
      for (let j = 0; j < 6; j++) box(p, warm, 0, 1.08, z, 0.042, 1.74, 0.043).rotation.z = (j * Math.PI) / 6
      for (const x of [-0.66, 0.66]) rod(p, '#b53542', [x, 0.052, z], [0, 1.08, z], 0.085)
    }
    for (let k = 0; k < 12; k++) {
      const x = 0.84 * Math.cos((k * dial) / 12),
        y = 1.07 + 0.84 * Math.sin((k * dial) / 12)
      box(p, roof[k % 5], x, y, 0, 0.25, 0.27, 0.54, 0.04)
      box(p, warm, x, y + 0.02, 0.285, 0.178, 0.14, 0.026)
    }
    ball(p, warm, 0, 1.08, 0.24, 0.188)
  } else if (id === 6) {
    cone(p, '#ffe0ae', 0, 0.762, -0.14, 0.504, 1.44, 0.289, 9)
    cone(p, '#ab4531', 0, 1.67, -0.14, 0.432, 0.59, 0, 9)
    for (let j = 0; j < 4; j++) {
      const vane = group(p, 0, 1.33, 0.327)
      vane.rotation.z = Math.PI * 0.5 * j + 0.536
      box(vane, '#fdb462', 0, 0.521, 0, 0.082, 1.033, 0.061)
      box(vane, '#fff5cf', 0.101, 0.696, 0, 0.24, 0.64, 0.068)
    }
    ball(p, cap, 0, 1.33, 0.393, 0.123)
    house(0.65, 0.1, 0.264, 0.51, 1)
  } else if (id === 8 || id === 14) {
    for (let j = 0; j < 3; j++) {
      const radius = 0.56 - j * 0.09,
        y = 0.336 + j * 0.529
      box(p, '#d67b48', 0, y, 0, radius * 1.86, 0.494, radius * 1.86)
      box(p, warm, 0, y + 0.024, radius * 0.949, radius * 1.68, 0.189, 0.081)
      cone(p, cap, 0, y + 0.339, 0, radius * 1.89, 0.44, radius * 0.656, 4).rotation.y = Math.PI / 4
    }
    cone(p, warm, 0, 2.053, 0, 0.114, 0.407, 0, 7)
  } else if (id === 10) {
    for (const x of [-0.682, 0.682]) house(x, -0.1, 0.263, 1.149, 1)
    const arch = ring(p, '#f7cf8e', 0, 0.56, -0.1, 0.721, 0.184, Math.PI)
    arch.scale.z = 1.84
    box(p, '#664e44', 0, 0.187, -0.1, 1.217, 0.234, 0.518)
  } else if (id === 17 || id === 2) {
    cone(p, '#f4d0a2', 0, 0.462, -0.16, 0.807, 0.877, 0.805, 16)
    ball(p, id === 17 ? '#3899b7' : '#9d6899', 0, 0.89, -0.16, 0.84, 0.859, 0.84, 18)
    for (const a of [-0.7, 0, 0.7]) {
      const arc = ring(p, '#f7c162', 0, 0.883, -0.16, 0.859, 0.043, Math.PI)
      arc.rotation.y = a
    }
    rod(p, '#203046', [-0.191, 1.4, -0.14], [0.687, 2.053, -0.325], 0.14, 0.22)
    rod(p, warm, [0.631, 2.005, -0.322], [0.706, 2.076, -0.333], 0.258)
    house(0.654, 0.392, 0.239, 0.55, 1)
  } else if (id === 0 || id === 16) {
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
  } else if (id === 7) {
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
function ocean(s: T.Scene) {
  const uniforms = {
    time: { value: 0 },
    ink: { value: new T.Color() },
    lagoon: { value: new T.Color() },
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
  float wave=.5+.5*sin(p.y*6.+a*4.+sin(p.x*3.1+time*.91)+time*1.4+sin(p.x*.9+p.y*1.2+time*.41));
  float glimmer=smoothstep(.15,.83,cos(p.x*1.21+sin(p.y*1.3))*sin(p.x*6.341+time*.47));
  vec3 colour=mix(ink,lagoon,caustic*.53)+vec3(.024,.12,.17)*pow(wave,23.)*max(a+b,.12)*(.16+glimmer)
  +vec3(.26,.64,.87)*pow(wave,41.)*pow(glimmer,3.)*max(sin(p.y*3.44+p.x*1.42+time*1.41),0.)*.63;
  gl_FragColor=vec4(colour,1.);
  #include <colorspace_fragment>
 }`,
  })
  const plane = mesh(s, shader, new T.PlaneGeometry(90, 90), 0, -0.645, 0)
  plane.rotation.x = -Math.PI * 0.5
  plane.castShadow = false
  return uniforms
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
  // Only islands and bridges belong in the static shadow map.
  t.traverse((part) => {
    part.castShadow = false
  })
  return t
}
export function cartography(node: HTMLCanvasElement, mine: number) {
  const gl = new T.WebGLRenderer({
    canvas: node,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  const software = softwareGL(gl.getContext())
  const s = new T.Scene(),
    camera = new T.OrthographicCamera(-12, 12, 10, -10, 0.1, 120)
  camera.position.set(0, 40 * angle, 40 * Math.sqrt(1 - angle ** 2))
  camera.lookAt(0, 0, 0)
  gl.shadowMap.enabled = true
  gl.shadowMap.type = T.PCFShadowMap
  gl.shadowMap.autoUpdate = false
  lights(s, '#bde6ff', '#9291ad', 1.76, '#ffe2b7', [-9, 15, 6], 2.65, 19)
  put(new T.DirectionalLight('#aeeeff', 1.45), s, 3, 6, -6)
  const water = ocean(s)
  const approach = arrival(s, camera)
  let season = -1
  const body = group(s),
    rails = group(s),
    preview = group(s)
  const fleet = group(s)
  let kit: Kit | undefined,
    closed = false
  let trains: ReturnType<typeof locomotive>[] = lines.map((color) => ({
    root: train(fleet, color),
    animate: () => {},
  }))
  let crossings: ReturnType<typeof timetable> = []
  let finish = 0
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
  // Keep the high-detail islands on the GPU across turns and toolbar resizes.
  const isles = positions.map(() => group(body))
  const buildIsland = (id: number) => {
    const land = isles[id]
    clean(land)
    island(land, id, season, kit)
    bake(land)
  }
  const resize = () => {
    const w = node.clientWidth,
      h = node.clientHeight
    if (!w || !h) return
    gl.setDrawingBufferSize(
      w,
      h,
      Math.min(3, devicePixelRatio, Math.sqrt((software ? 560000 : 2950000) / (w * h))),
    )
    const scale = Math.min(w / 24, h / 18)
    camera.left = -w / scale / 2
    camera.right = -camera.left
    camera.top = h / scale / 2
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    dx = (0.2 * w) / scale
    dz = (0.192 * h) / scale / angle
    isles.forEach((a, i) => a.position.copy(loc(i)))
    board = ''
    selected = ''
    gl.shadowMap.needsUpdate = true
    if (state) {
      update(state, path, step)
      // Resizing clears the WebGL buffer. Repaint before this frame is presented,
      // even when the animation is rate limited or motion is disabled.
      paint(performance.now(), true)
    }
  }
  let state: RailView | undefined,
    path: number[] = [],
    step = 0
  const update = (d: RailView, way: number[], v: number) => {
    state = d
    path = way
    step = v
    // Reuse the renderer, rolling stock and GL resources across all seasons and rematches.
    if (season !== d.season) {
      season = d.season
      water.ink.value.set(['#062946', '#072e43', '#261d3f', '#102d54'][season])
      water.lagoon.value.set(['#187e89', '#146e80', '#82495a', '#327094'][season])
      isles.forEach((_, id) => buildIsland(id))
      board = ''
    }
    const layout = [...d.owner, ...d.stations, ...d.fast].join(',')
    const dirty = layout !== board
    if (dirty) {
      clean(rails)
      for (const [k, { a, b }] of edges.entries()) {
        const owner = d.owner[k],
          { bar, length } = segment(rails, a, b)
        if (owner < 0) {
          for (let j = -2; j <= 2; j++)
            box(bar, '#6291aa', (j * (length - 2.55)) / 5, -0.287, 0, 0.118, 0.043, 0.041)
          continue
        }
        if (kit) {
          kit(bar, 'Viaduct', owner).scale.x = length - 2.12
          if (d.fast[k]) {
            for (const sign of [-1, 1]) {
              box(bar, '#ffeeaa', 0, 0.127, 0.363 * sign, length - 2.37, 0.078, 0.073)
              box(bar, '#ffe9a8', sign * (length / 2 - 1.42), 0.173, 0, 0.112, 0.066, 0.734)
            }
          }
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
        if (kit) {
          const gate = kit(root, 'Platform', owner)
          gate.position.set(0.785, 0.062, 0.395)
          gate.rotation.y = -0.34
          gate.scale.setScalar(0.79)
        }
        cone(root, '#ffe7be', 0.727, 0.914, 0.374, 0.043, 1.84, 0.041, 6)
        box(root, lines[owner], 1.085, 1.61, 0.374, 0.72, 0.413, 0.073)
        box(root, '#fff3c9', 1.085, 1.611, 0.418, 0.217, 0.21, 0.038).rotation.z = Math.PI / 4
        ring(root, lines[owner], 0, 0.071, 0, 1.384, 0.078).rotation.x = -Math.PI * 0.5
      })
      bake(rails)
      board = layout
      gl.shadowMap.needsUpdate = true
    }
    const arrival = d.runs.some((run) => run.length > 1)
    const id = way.join(',') + '-' + d.today.city + '-' + arrival
    const changed = selected !== id
    if (changed) {
      clean(preview)
      const glow = lit(arrival ? '#ffde81' : '#fffbe6'),
        target = loc(d.today.city)
      ring(preview, lit('#ffbd4a'), target.x, 0.01, target.z, 1.58, 0.038).rotation.x = Math.PI * 0.5
      for (let j = 0; j < way.length; j++) {
        const q = loc(way[j])
        ring(preview, glow, q.x, 0.16, q.z, 1.54, 0.065).rotation.x = Math.PI * 0.5
        if (j) {
          const { bar, length } = segment(preview, way[j - 1], way[j])
          // Light the sleepers down the centre. Both coloured rails still show who earned the toll.
          if (arrival) {
            const n = Math.max(2, Math.floor((length - 2.85) / 0.34))
            for (let k = 0; k < n; k++)
              box(bar, glow, ((k + 0.5) / n - 0.5) * (length - 2.85), 0.17, 0, 0.17, 0.028, 0.115)
          } else {
            // The local x axis always points from the departure to the destination.
            // Keep the livery visible either side, with a white arrow across the sleepers.
            const shadow = lit('#102231')
            // In portrait, the departure label hangs over the upper half of a diagonal.
            const px =
              node.clientWidth < 540
                ? Math.sign(positions[way[j]].y - positions[way[j - 1]].y) * 0.105 * length
                : 0
            box(bar, glow, 0, 0.218, 0, length - 2.94, 0.048, 0.093)
            for (const sign of [-1, 1]) {
              box(bar, shadow, px - 0.035, 0.251, sign * 0.146, 0.616, 0.036, 0.233).rotation.y = sign * 0.72
              box(bar, glow, px - 0.035, 0.281, sign * 0.146, 0.505, 0.036, 0.142).rotation.y = sign * 0.72
            }
          }
        }
      }
      selected = id
    }
    const movement = d.runs.join('|') + '-' + step
    if (!dirty && !changed && movement === tag) return
    if (movement !== tag) {
      tag = movement
      node.removeAttribute('data-landed')
      crossings = timetable(d.runs)
      finish = Math.max(0, ...crossings.flatMap((row) => row.map((leg) => leg.end)))
      t0 = performance.now()
    }
    quiet = false
    active = true
    if (still.matches) paint(performance.now(), true)
    schedule()
  }
  // Paint immediately on a cold cache. On asset failure keep the procedural set.
  void rollingStock()
    .then((parts) => {
      if (closed) return
      kit = parts
      if (season >= 0) for (const id of landmarks.keys()) buildIsland(id)
      clean(fleet)
      trains = lines.map((_, i) => locomotive(fleet, parts, i))
      node.dataset.stock = 'swift'
      board = ''
      if (state) update(state, path, step)
    })
    .catch(() => {
      if (!closed) node.dataset.stock = 'basic'
    })
  // The draw also changes markers used by the train and station labels.
  // Wait until layout settles before touching the back buffer on WebKit.
  let resizeFrame = 0
  const observer = new ResizeObserver(() => {
    if (closed || resizeFrame) return
    resizeFrame = requestAnimationFrame(() => {
      resizeFrame = 0
      if (!closed) resize()
    })
  })
  observer.observe(node)
  resize()
  function schedule() {
    if (!closed && active && !quiet && !handle && !document.hidden && !gl.getContext().isContextLost())
      handle = requestAnimationFrame(frame)
  }
  function frame(time: number) {
    handle = 0
    paint(time)
    schedule()
  }
  function paint(time: number, resized = false) {
    if (
      !active ||
      !state ||
      document.hidden ||
      gl.getContext().isContextLost() ||
      quiet ||
      (!resized && time - last < (software ? 72 : time - t0 > 1000 * finish + 1320 ? 82 : 22))
    )
      return
    last = time
    const t = still.matches ? finish : Math.max(0, time - t0) * 0.001
    water.time.value = still.matches ? 0 : time / 1000
    trains.forEach(({ root, animate }, j) => {
      const row = crossings[j]
      const leg = row?.find((x) => t >= x.start && (t < x.end || !x.clear))
      root.visible = !!leg
      if (!leg) return
      const u = T.MathUtils.smoothstep(t, leg.start, leg.end)
      const size = Math.min(
        leg === row[0] && leg.start < 0.4 ? 1 : T.MathUtils.smoothstep(t - leg.start, 0, 0.14),
        leg.clear ? T.MathUtils.smoothstep(leg.end - t, 0, 0.14) : 1,
      )
      const a = loc(leg.from),
        b = loc(leg.to)
      const length = a.distanceTo(b)
      const inset = 1.03 + 0.76 * size
      const distance = (length - 2 * inset) * u
      root.position.copy(a).lerp(b, (inset + distance) / length)
      root.position.y = 0.176
      root.rotation.y = Math.atan2(b.z - a.z, a.x - b.x)
      root.scale.setScalar(size)
      animate(distance, t - leg.start, !still.matches && t < leg.end)
    })
    const lastLeg = crossings[mine]?.at(-1)
    const tracking = approach(
      lastLeg,
      t,
      (trains[mine] ?? trains[0]).root,
      loc(lastLeg?.to ?? 0),
      state.product[lastLeg?.to ?? 0],
      !still.matches,
    )
    node.toggleAttribute('data-platform',tracking)
    // Hide projected annotations, never the rails themselves in a flyby.
    preview.visible = !tracking
    gl.render(s, camera)
    if (!node.dataset.ready) node.dataset.ready = 'true'
    if (node.dataset.drawn !== String(step)) node.dataset.drawn = String(step)
    node.toggleAttribute('data-moving', t < finish)
    node.toggleAttribute('data-landed', !!lastLeg && t >= lastLeg.end)
    quiet = still.matches || (software && t >= finish + (lastLeg ? 1.24 : 0))
  }
  const refresh = () => {
    if (handle) cancelAnimationFrame(handle)
    handle = 0
    quiet = false
    // Restore the latest board even when a hidden tab skipped every frame.
    if (!document.hidden) paint(performance.now(), true)
    schedule()
  }
  still.addEventListener('change', refresh)
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('pageshow', refresh)
  return {
    update,
    close: releaseOnExit(node, gl.getContext(), () => {
      closed = true
      delete node.dataset.stock
      cancelAnimationFrame(handle)
      cancelAnimationFrame(resizeFrame)
      observer.disconnect()
      still.removeEventListener('change', refresh)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('pageshow', refresh)
      node.removeAttribute('data-moving')
      node.removeAttribute('data-landed')
      node.removeAttribute('data-platform')
      delete node.dataset.drawn
      clean(s)
      gl.dispose()
      delete node.dataset.ready
    }),
  }
}
