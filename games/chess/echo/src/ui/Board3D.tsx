import { useEffect, useRef } from 'react'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { file, rank } from '../core/position.ts'

const pieces = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king']
const world = (s: number) => new T.Vector3(file(s) - 3.5, 0.015, 3.5 - rank(s))
function boardTexture(flipped: boolean, anisotropy: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 2304
  canvas.height = 2304
  const ctx = canvas.getContext('2d')!,
    rim = 56,
    tile = 130
  ctx.scale(2, 2)
  ctx.fillStyle = '#49372b'
  ctx.fillRect(0, 0, 1152, 1152)
  for (let n = 0; n < 128; n++) {
    const y = (n * 89) % 1152
    ctx.strokeStyle = n % 3 ? '#644a353b' : '#342b2466'
    ctx.lineWidth = 1 + (n % 2)
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.bezierCurveTo(340, y - 7, 768, y + 5, 1152, y + 2)
    ctx.stroke()
  }
  for (let row = 0; row < 8; row++)
    for (let col = 0; col < 8; col++) {
      const x = rim + col * tile,
        y = rim + row * tile
      ctx.fillStyle = (row + col) % 2 ? '#748c79' : '#d0c8ac'
      ctx.fillRect(x, y, tile, tile)
      ctx.strokeStyle = (row + col) % 2 ? '#6b827433' : '#aa9d7e45'
      ctx.lineWidth = 1
      for (let n = 0; n < 6; n++) {
        const z = (n * 31 + col * 13 + row * 17) % tile
        ctx.beginPath()
        ctx.moveTo(x, y + z)
        ctx.bezierCurveTo(x + 45, y + z - 2, x + 91, y + z + 3, x + tile, y + z)
        ctx.stroke()
      }
    }
  ctx.strokeStyle = '#c19a61'
  ctx.lineWidth = 3
  ctx.strokeRect(rim - 4, rim - 4, 8 * tile + 8, 8 * tile + 8)
  ctx.font = '25px Georgia'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ede2b8'
  for (let i = 0; i < 8; i++) {
    const text = String.fromCharCode(97 + i),
      number = String(8 - i),
      p = rim + tile * (i + 0.5)
    function label(x: number, y: number, t: string) {
      ctx.save()
      ctx.translate(x, y)
      if (flipped) ctx.rotate(Math.PI)
      ctx.fillText(t, 0, 0)
      ctx.restore()
    }
    label(p, rim / 2, text)
    label(p, 1152 - rim / 2, text)
    label(rim / 2, p, number)
    label(1152 - rim / 2, p, number)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = anisotropy
  return map
}
export interface BoardProps {
  board: number[]
  flipped: boolean
  angle: 0 | 1 | 2
  selected: number | null
  targets: number[]
  trail: number[]
  check: number
  hint: number | null
  focus: number | null
  last: [number, number] | null
  mode: string
  onPick: (s: number) => void
  onFail: () => void
}
export default function Board3D(props: BoardProps) {
  const mount = useRef<HTMLDivElement>(null),
    live = useRef(props),
    update = useRef<() => void>(() => {})
  live.current = props
  useEffect(() => {
    const host = mount.current
    if (!host) return
    let renderer: T.WebGLRenderer
    try {
      renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    } catch {
      live.current.onFail()
      return
    }
    let closed = false,
      animation = 0
    const gl = renderer.getContext()
    const viewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array
    const sideLimit = Math.min(
      4096,
      gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number,
      viewport[0],
      viewport[1],
    )
    const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
    let paintedWidth = 0,
      paintedHeight = 0,
      paintedRatio = 0,
      paintedDisplay = 0
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFShadowMap
    renderer.outputColorSpace = T.SRGBColorSpace
    renderer.setClearColor(0, 0)
    host.append(renderer.domElement)
    const scene = new T.Scene(),
      group = new T.Group()
    scene.add(group)
    const camera = new T.OrthographicCamera(-5, 5, 5, -5, 0.1, 60)
    camera.position.set(0, 12, 7)
    camera.lookAt(0, 0.15, 0)
    scene.add(new T.HemisphereLight(0xfff8ea, 0x92aaa0, 1.42))
    const sun = new T.DirectionalLight('#fff2df', 2.4)
    sun.position.set(-4, 8, 4)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.radius = 2
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 0.1, far: 22 })
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.normalBias = 0.014
    sun.shadow.bias = -0.00015
    scene.add(sun)
    const rim = new T.DirectionalLight('#cee0e6', 1.0)
    rim.position.set(4, 4, -5)
    scene.add(rim)
    const shell = new T.MeshStandardMaterial({ color: '#3e4437', roughness: 0.43 }),
      trim = new T.MeshStandardMaterial({ color: '#ad834a', metalness: 0.43, roughness: 0.42 })
    for (const [w, h, y, mat] of [
      [8.9, 0.26, -0.175, shell],
      [8.85, 0.042, -0.059, trim],
      [8.84, 0.045, -0.024, shell],
    ] as const) {
      const base = new T.Mesh(new RoundedBoxGeometry(w, h, w, 3, 0.042), mat)
      base.position.y = y
      base.receiveShadow = true
      group.add(base)
    }
    const faceMat = new T.MeshStandardMaterial({ map: boardTexture(false, anisotropy), roughness: 0.81 })
    const face = new T.Mesh(new T.PlaneGeometry((8 * 1152) / 1040, (8 * 1152) / 1040), faceMat)
    face.rotation.x = -Math.PI / 2
    face.receiveShadow = true
    group.add(face)
    const people = new T.Group(),
      marks = new T.Group()
    group.add(people, marks)
    const colors = [
      new T.MeshStandardMaterial({ color: '#35463f', roughness: 0.36, metalness: 0.11 }),
      new T.MeshStandardMaterial({ color: '#ded2b4', roughness: 0.35, metalness: 0.08 }),
    ]
    const groove = new T.MeshStandardMaterial({ color: '#66533d', roughness: 0.63 })
    const gold = new T.MeshStandardMaterial({ color: '#d2a35f', metalness: 0.48, roughness: 0.34 })
    const pool = new Map<string, T.Object3D>(),
      sources = new Map<number, T.Object3D>(),
      owned = new Set<T.BufferGeometry>()
    const ringGeo = new T.RingGeometry(0.34, 0.405, 48),
      dotGeo = new T.CircleGeometry(0.128, 30),
      squareGeo = new T.PlaneGeometry(0.96, 0.96)
    const inks = new Map<string, T.MeshBasicMaterial>()
    function mark(at: number, geo: T.BufferGeometry, color: string, opacity: number) {
      const key = color + opacity
      if (!inks.has(key))
        inks.set(
          key,
          new T.MeshBasicMaterial({
            color,
            transparent: true,
            opacity,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -1,
          }),
        )
      const m = new T.Mesh(geo, inks.get(key))
      m.rotation.x = -Math.PI / 2
      m.position.copy(world(at))
      marks.add(m)
    }
    let previousFlip: boolean | undefined,
      previousBoard: number[] | null = null
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    function draw() {
      if (closed) return
      const p = live.current,
        w = host!.clientWidth,
        h = host!.clientHeight
      if (w < 2 || h < 2) return
      const inclination = [0, 2.4, -3.2][p.angle] ?? 0
      camera.position.set(0, 12, 7 + inclination)
      camera.lookAt(0, 0.15, 0)
      const aspect = w / h,
        half = Math.max(4.76 / aspect, p.angle === 2 ? 4.56 : 4.16)
      // Extra samples preserve fine rims at 1× and 2×. Keep larger canvases within the GPU's budget.
      paintedDisplay = window.devicePixelRatio || 1
      const density = Math.min(
        Math.max(2, paintedDisplay * 1.5),
        4,
        Math.sqrt(8388608 / (w * h)),
        sideLimit / w,
        sideLimit / h,
      )
      if (w !== paintedWidth || h !== paintedHeight || density !== paintedRatio) {
        renderer.setDrawingBufferSize(w, h, density)
        paintedWidth = w
        paintedHeight = h
        paintedRatio = density
      }
      camera.left = -half * aspect
      camera.right = half * aspect
      camera.top = half
      camera.bottom = -half
      camera.updateProjectionMatrix()
      if (previousFlip !== p.flipped) {
        previousFlip = p.flipped
        group.rotation.y = p.flipped ? Math.PI : 0
        faceMat.map?.dispose()
        faceMat.map = boardTexture(p.flipped, anisotropy)
      }
      marks.clear()
      for (const at of p.trail) mark(at, squareGeo, '#dfad62', 0.44)
      if (p.check >= 0) mark(p.check, squareGeo, '#b52e31', 0.7)
      if (p.selected !== null) mark(p.selected, squareGeo, '#f1bb53', 0.76)
      if (p.hint !== null) mark(p.hint, ringGeo, '#a85e19', 0.96)
      if (p.focus !== null) mark(p.focus, ringGeo, '#3e5bba', 0.9)
      for (const to of p.targets)
        mark(to, p.board[to] ? ringGeo : dotGeo, p.board[to] ? '#8f421f' : '#244337', 0.96)
      people.clear()
      for (let at = 0; at < 64; at++) {
        const v = p.board[at],
          src = sources.get(Math.abs(v))
        if (!v || !src) continue
        const key = v + ':' + at
        let model = pool.get(key)
        if (!model) {
          model = src.clone(true)
          model.traverse((o) => {
            if (o instanceof T.Mesh) {
              o.material =
                o.material.name === 'brass'
                  ? gold
                  : o.material.name === 'groove'
                    ? groove
                    : colors[v > 0 ? 1 : 0]
              o.castShadow = true
              o.receiveShadow = true
            }
          })
          pool.set(key, model)
        }
        model.position.copy(world(at))
        model.scale.setScalar(0.91)
        model.rotation.y = v > 0 ? -0.2 : Math.PI - 0.2
        model.userData.square = at
        people.add(model)
      }
      cancelAnimationFrame(animation)
      const to = p.last?.[1],
        from = p.last?.[0],
        moving = to !== undefined ? people.children.find((o) => o.userData.square === to) : undefined
      if (
        !reduced &&
        previousBoard &&
        previousBoard !== p.board &&
        moving &&
        from !== undefined &&
        to !== undefined &&
        from !== to
      ) {
        const t0 = performance.now(),
          a = world(from),
          b = world(to)
        function animate(now: number) {
          if (closed) return
          const t = Math.min(1, (now - t0) / 200)
          moving!.position.lerpVectors(a, b, t * (2 - t))
          moving!.position.y += Math.sin(t * Math.PI) * 0.07
          renderer.render(scene, camera)
          if (t < 1) animation = requestAnimationFrame(animate)
        }
        animation = requestAnimationFrame(animate)
      } else renderer.render(scene, camera)
      previousBoard = p.board
    }
    update.current = draw
    const obs = new ResizeObserver(draw)
    if ('devicePixelContentBoxSize' in ResizeObserverEntry.prototype) obs.observe(host, { box: 'device-pixel-content-box' })
    else obs.observe(host)
    const densityQuery = () => window.matchMedia('(resolution: ' + window.devicePixelRatio + 'dppx)')
    let display = densityQuery()
    function displayChanged() {
      display.removeEventListener('change', displayChanged)
      display = densityQuery()
      display.addEventListener('change', displayChanged)
      draw()
    }
    display.addEventListener('change', displayChanged)
    // Some browser/monitor combinations change DPR without resizing the CSS viewport or dispatching a media query.
    const checkDisplay = () => {
      if (!document.hidden && paintedDisplay !== window.devicePixelRatio) draw()
    }
    const displayTimer = window.setInterval(checkDisplay, 750)
    window.addEventListener('resize', checkDisplay)
    const loader = new GLTFLoader()
    void Promise.all(
      pieces.slice(1).map(async (type, i) => {
        const gltf = await loader.loadAsync('/assets/echo/' + type + '.glb')
        gltf.scene.traverse((o) => {
          if (o instanceof T.Mesh) {
            if (closed) {
              o.geometry.dispose()
              return
            }
            owned.add(o.geometry)
            const m = o.material
            if (!Array.isArray(m)) m.dispose()
          }
        })
        if (!closed) sources.set(i + 1, gltf.scene)
      }),
    )
      .then(() => {
        if (!closed) {
          host!.dataset.ready = 'true'
          draw()
        }
      })
      .catch(() => {
        if (!closed) live.current.onFail()
      })
    const ray = new T.Raycaster(),
      mouse = new T.Vector2()
    function pick(e: PointerEvent) {
      const b = renderer.domElement.getBoundingClientRect()
      mouse.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2)
      ray.setFromCamera(mouse, camera)
      const hits = ray.intersectObjects([people, face], true)
      for (const hit of hits) {
        let o: T.Object3D | null = hit.object
        while (o && o !== people && o !== group) {
          if (Number.isInteger(o.userData.square)) {
            live.current.onPick(o.userData.square)
            return
          }
          o = o.parent
        }
        if (hit.object === face) {
          const local = group.worldToLocal(hit.point.clone()),
            x = Math.floor(local.x + 4),
            y = Math.floor(4 - local.z)
          if (x >= 0 && x < 8 && y >= 0 && y < 8) live.current.onPick(y * 8 + x)
          return
        }
      }
    }
    renderer.domElement.addEventListener('pointerup', pick)
    const lost = () => live.current.onFail()
    renderer.domElement.addEventListener('webglcontextlost', lost)
    draw()
    return () => {
      closed = true
      cancelAnimationFrame(animation)
      obs.disconnect()
      window.clearInterval(displayTimer)
      window.removeEventListener('resize', checkDisplay)
      display.removeEventListener('change', displayChanged)
      renderer.domElement.removeEventListener('pointerup', pick)
      renderer.domElement.removeEventListener('webglcontextlost', lost)
      update.current = () => {}
      faceMat.map?.dispose()
      scene.traverse((o) => {
        if (o instanceof T.Mesh) owned.add(o.geometry)
      })
      for (const g of owned) g.dispose()
      for (const g of [ringGeo, dotGeo, squareGeo]) g.dispose()
      for (const m of [...colors, gold, groove, shell, trim, faceMat, ...inks.values()]) m.dispose()
      sun.shadow.map?.dispose()
      renderer.dispose()
      renderer.domElement.remove()
      pool.clear()
    }
  }, [])
  useEffect(() => {
    update.current()
  }, [props])
  return <div ref={mount} className="echo-three" data-testid="board-3d" />
}
