import {
  Color, DirectionalLight, Group, HemisphereLight, Material, Mesh, PCFShadowMap,
  Scene, WebGLRenderer, type BufferGeometry, type Object3D,
} from 'three'
import { cameraRig, frameCamera, layout, project, type Frame, type Lens, type Layout } from './camera'
import { harbourClock } from './tide'
import { contacts, point, pose, arc, mix, ramp } from './motion'
import { animatePlush } from './puppet'
import { hotelParts, resort } from './resort'
import { booth, fair, shore } from './shore'
import { makeWeight } from './weight'
import { cutaway } from './sightline'
import { exposure } from './cues'
import { harbour } from './bay'
import { harbourProps } from './pier'
import { seaFront } from './front'
import { day, site, type City, type Offer } from '../core/city'

export type Snapshot = {
  city: City
  path: number[]
  offers: Offer[]
  time: number
  reduced: boolean
  lens: Lens
  night?: boolean
  lookout?: boolean
}

function disposeTree(node: Object3D) {
  const geo = new Set<BufferGeometry>(), mats = new Set<Material>()
  node.traverse((part) => {
    if (part instanceof Mesh) {
      geo.add(part.geometry)
      if (Array.isArray(part.material)) part.material.forEach((m) => mats.add(m))
      else mats.add(part.material)
    }
  })
  mats.forEach((m) => m.dispose())
  geo.forEach((g) => g.dispose())
  node.clear()
}

// Three uploads geometry only when a mesh is first drawn. Some of the
// puppets are behind closed windows for the entire planning phase. Send
// their actual, shared geometry with zero projected area on the first
// frame of the set. This uses the same camera, lights and shader variants
// without moving a single piece, drawing pixels or adding a render pass.
function prepareCast(scene: Scene) {
  const submitted = new WeakSet<BufferGeometry>()
  const wings = new Group()
  wings.name = 'Backstage'
  function collect(node: Object3D, hidden = false) {
    hidden ||= !node.visible
    if (node instanceof Mesh && !submitted.has(node.geometry)) {
      submitted.add(node.geometry)
      if (hidden) {
        const part = new Mesh(node.geometry,node.material)
        part.scale.setScalar(0)
        part.frustumCulled = false
        part.receiveShadow = node.receiveShadow
        wings.add(part)
      }
    }
    for (const child of node.children) collect(child,hidden)
  }
  return {
    add() {
      collect(scene)
      if (wings.children.length) scene.add(wings)
    },
    remove() {
      if (wings.parent) {
        wings.removeFromParent()
        wings.clear()
      }
    },
  }
}

export function createStage(canvas: HTMLCanvasElement, marks: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
  const gl = renderer.getContext()
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  const software = ext ? /swiftshader|llvmpipe|software/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : false
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const scene = new Scene()
  const preparation = prepareCast(scene)
  let newCast = true
  scene.background = new Color('#4eb8be')
  const rig = cameraRig()
  const sun = new DirectionalLight('#fff2d6', 2.29)
  sun.position.set(-4.3, 7.4, 3.2)
  Object.assign(sun.shadow.camera, { left: -4.7, right: 4.7, bottom: -4.7, top: 4.7, near: 0.3, far: 18 })
  sun.shadow.mapSize.setScalar(software ? 1024 : 2048)
  sun.shadow.normalBias = 0.009
  sun.shadow.bias = -0.00028
  sun.shadow.radius = 3
  sun.castShadow = true
  const sky = new HemisphereLight('#e4faff', '#ffc5b4', 1.63)
  const rim = new DirectionalLight('#d9fdff', 1.28)
  rim.position.set(3.2, 1.2, -4.1)
  scene.add(sun, sun.target, sky, rim)
  const shoreGroup = new Group(), block = new Group(), cast = new Group()
  scene.add(shoreGroup, block, cast)
  const sea = harbour(shoreGroup, software)
  shore(shoreGroup)
  const coast = harbourProps(shoreGroup)
  const front = seaFront(shoreGroup)
  const contact = makeWeight(shoreGroup)
  const tick = harbourClock()
  let invalidate = true
  let last: Snapshot | null = null
  let loop = 0, idleFrame = 0
  canvas.dataset.plush = 'loading'
  const puppet = animatePlush(cast, (ok) => {
    newCast = true
    canvas.dataset.plush = ok ? 'ready' : 'error'
    if (last) draw(last)
  })
  const animate = (stamp: number) => {
    loop = 0
    if (!last || last.reduced || last.time >= 0 || software) return
    if (stamp - idleFrame >= 1000 / 24) {
      idleFrame = stamp
      draw(last)
    } else loop = requestAnimationFrame(animate)
  }
  const stalls = Array.from({ length: 4 }, (_, i) => booth(scene, i))
  const festival = fair(scene)
  const glass = cutaway()
  const shelf = new Group()
  const copy = hotelParts(shelf)
  let hotels: ReturnType<typeof resort>[] = []
  let signature = '', sunset = false, evening = 0, from = 0, changeAt = -500
  const twilight = [
    [sun, new Color('#fff2d6'), new Color('#ffb36b'), 2.29, 1.73],
    [sky, new Color('#e4faff'), new Color('#a8afff'), 1.63, 1.09],
    [rim, new Color('#d9fdff'), new Color('#ffa884'), 1.28, 1.86],
  ] as const
  let frame: Frame = { w: 1, h: 1, box: { left: 0, top: 0, width: 1, height: 1 } }
  let frames = 0
  let markers: Layout | null = null
  let markerKey = ''
  function resize(next: Frame) {
    frame = next
    const { w, h } = frame
    const density = Math.min(window.devicePixelRatio || 1, Math.sqrt((software ? 1_100_000 : 5_000_000) / (w * h)))
    if (renderer.getPixelRatio() !== density) renderer.setPixelRatio(density)
    if (canvas.width !== Math.floor(w*density) || canvas.height !== Math.floor(h*density) || !frames) renderer.setSize(w,h,false)
    markerKey = ''
    invalidate = true
  }
  function draw(s: Snapshot) {
    const { city, time, lens, reduced } = s
    last = s
    if (!loop && !reduced && time < 0 && !software) loop = requestAnimationFrame(animate)
    const path = time < 0 ? [] : s.path
    const dusk = !!s.night
    const now = performance.now()
    const clock = tick(now,time,reduced)
    if (sunset !== dusk || reduced || software) {
      changeAt = !frames || reduced || software ? now - 370 : now
      sunset = dusk
      from = evening
    }
    const blend = mix(from, Number(dusk), reduced || software || !frames ? 1 : ramp(now, changeAt, changeAt+370))
    if (evening !== blend) {
      evening = blend
      for (const [light, daylight, warm, high, low] of twilight) {
        light.color.lerpColors(daylight,warm,blend)
        light.intensity = mix(high,low,blend)
      }
      sun.position.set(mix(-4.3,-6.8,blend),mix(7.4,4.2,blend),3.2)
      invalidate = true
    }
    const nights = Math.max(0, day(city) - Number(dusk))
    const next = JSON.stringify(city.hotels) + nights
    if (signature !== next) {
      block.clear()
      glass.reset()
      hotels = city.hotels.map((h) => resort(block, h, nights, copy, glass.attach))
      newCast = true
      signature = next
    }
    const body = pose(city, path, time, reduced)
    cast.visible = !s.lookout || time >= 0
    puppet.pose(body, clock, reduced)
    sea.draw(clock, evening, newCast || invalidate || (time >= 0 && !reduced) || markerKey !== lens)
    coast(clock / 1000)
    front(s,clock / 1000)
    invalidate = false
    for (const resort of hotels) resort(path, time, reduced, dusk)
    const festivalSquare = site(city)
    festival.visible = festivalSquare >= 0
    if (festival.visible) {
      const centre = point(festivalSquare)
      festival.position.set(centre.x, 0, centre.z)
    }
    for (const [i, stall] of stalls.entries()) {
      const bid = s.offers.find((b) => b.owner === i)
      stall.visible = !!bid
      if (bid) {
        const { x, z } = point(bid.tile)
        const peers = s.offers.filter((b) => b.tile === bid.tile)
        const j = peers.indexOf(bid)
        const corner = city.hotels.some((h) => h.tile === bid.tile) ? 0.396 : 0.274
        const hit = path.indexOf(bid.tile)
        const click = hit < 0 || reduced ? 0 : arc((time - contacts[hit]) / 310)
        stall.position.set(x + (j === 1 ? -corner : corner), 0.035, z + (j === 2 ? -corner : corner))
        stall.scale.set(1 + click * 0.14, 1 - click * 0.09, 1 + click * 0.14)
        stall.rotation.z = 0.129 * click
      }
    }
    const camera = frameCamera(rig, frame, lens, body, time, reduced)
    contact.apply(s, body, cast)
    glass.draw(city.hotels,path,lens === 'island' ? time : -1)
    if (newCast) {
      scene.add(glass.wings)
      preparation.add()
    }
    renderer.render(scene, camera)
    if (newCast) {
      preparation.remove()
      glass.wings.removeFromParent()
      newCast = false
    }
    if (time >= 0) exposure(marks, (t, y, x, z) => project(camera, frame, t, y, x, z), s)
    frames++
    if (time < 0 && markerKey !== lens) {
      markers = layout(camera, frame)
      markerKey = lens
    }
    if (import.meta.env.DEV) {
      canvas.dataset.frames = String(frames)
      canvas.dataset.triangles = String(renderer.info.render.triangles)
      canvas.dataset.draws = String(renderer.info.render.calls)
    }
    return markers
  }
  return {
    resize, draw, software,
    dispose() {
      cancelAnimationFrame(loop)
      last = null
      contact.dispose()
      puppet.dispose()
      sea.dispose()
      glass.dispose()
      block.clear()
      disposeTree(shelf)
      disposeTree(scene)
      sun.shadow.dispose()
      renderer.dispose()
      canvas.width = canvas.height = 1
    },
  }
}
