import {
  BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Group, Mesh, MeshStandardMaterial, Object3D,
  Vector3,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { Kit } from './kit'
import plushURL from '../../media/plush.glb?url'
import { arc, clamp, contacts, ramp, thump, type Pose } from './motion'

const up = new Vector3(0, 1, 0)
const right = new Vector3(1, 0, 0)
const localZ = new Vector3(0, 0, 1)
const vec = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)

// Bind both ends of a continuous, shaded tube in a common space. Knees,
// elbows and strap bends follow their own intermediate control point. Only
// the centres and normals change. Nothing is re-meshed on a frame.
function bend(parent: Object3D, size: number, colour: string, limb: boolean) {
  const count = limb ? 12 : 7
  const radii = limb ? [0.42, 0.86, 1, 1, 1.02, 0.94, 0.83, 0.64, 0.4] : Array(12).fill(1)
  const length = radii.length
  const positions = new BufferAttribute(new Float32Array(count * length * 3), 3).setUsage(DynamicDrawUsage)
  const normals = new BufferAttribute(new Float32Array(count * length * 3), 3).setUsage(DynamicDrawUsage)
  const colourAttr = new BufferAttribute(new Float32Array(count * length * 3), 3)
  const geometry = new BufferGeometry()
  const faces: number[] = []
  const tint = new Color(colour)
  for (let j = 0; j < length; j++) for (let i = 0; i < count; i++) {
    const k = j * count + i, m = j * count + (i + 1) % count
    const dye = tint.clone().multiplyScalar(0.61 + 0.39 * arc(j / (length - 1)))
    colourAttr.setXYZ(k, dye.r, dye.g, dye.b)
    if (j) faces.push(k - count, m - count, k, k, m - count, m)
  }
  geometry.setIndex(faces)
  geometry.setAttribute('position', positions)
  geometry.setAttribute('normal', normals)
  geometry.setAttribute('color', colourAttr)
  const sleeve = new Mesh(geometry, new MeshStandardMaterial({ roughness: 0.81, vertexColors: true }))
  sleeve.name = limb ? 'Soft joint' : 'Camera strap'
  sleeve.frustumCulled = false
  sleeve.receiveShadow = sleeve.castShadow = true
  parent.add(sleeve)
  const axis = vec(), x = vec(), z = vec(), norm = vec(), p = vec(), end = vec()
  return (a: Vector3, b: Vector3, c: Vector3) => {
    x.copy(Math.abs(end.subVectors(b, a).normalize().dot(right)) < 0.9 ? right : up)
    for (let j = 0; j < length; j++) {
      const t = j / (length - 1), r = radii[j] * size
      p.copy(a).multiplyScalar((1 - t) ** 2).addScaledVector(b, (1 - t) * 2 * t).addScaledVector(c, t * t)
      axis.subVectors(b, a).multiplyScalar(1 - t).addScaledVector(end.subVectors(c, b), t).normalize()
      z.crossVectors(x, axis).normalize()
      x.crossVectors(axis, z).normalize()
      for (let i = 0; i < count; i++) {
        const f = i * 2 * Math.PI / count
        norm.copy(x).multiplyScalar(Math.sin(f)).addScaledVector(z, Math.cos(f))
        const k = j * count + i
        normals.setXYZ(k, norm.x, norm.y, norm.z)
        positions.setXYZ(k, p.x + norm.x * r, p.y + norm.y * r, p.z + norm.z * r)
      }
    }
    positions.needsUpdate = normals.needsUpdate = true
  }
}

const wave = (t: number, lag: number, period: number, falloff: number) =>
  contacts.reduce((s, at) => s + thump(t - at - lag, falloff, period), 0)

let source: Promise<Group> | null = null
export function loadPlush() {
  if (!source) {
    source = new GLTFLoader().loadAsync(plushURL).then(({ scene }) => {
      scene.traverse((part) => {
        if (part instanceof Mesh) {
          part.castShadow = part.receiveShadow = true
          const m = part.material
          // The glaze is for the eyes, camera and case only.
          if (m.name === 'Peach mohair') {
            m.sheenColor?.set('#ffb87d')
            m.sheenRoughness = 0.88
          }
        }
      })
      return scene
    }).catch((e) => { source = null; throw e })
  }
  return source
}

function bind(model: Group) {
  function bone(name: string) {
    const pivot = model.getObjectByName(name)
    if (!pivot) throw new Error('Missing Plush pivot: ' + name)
    return pivot
  }
  const body = bone('Body')
  const face = bone('Face')
  const tail = bone('Tail')
  const hat = bone('Panama')
  const jaw = bone('Smile')
  const photo = bone('CameraRig')
  const bag = bone('Weekend')
  const sides = [-1, 1].map((s) => {
    const paired = (n: string) => bone(n + (s === -1 ? 'L' : 'R'))
    const shut = new Kit()
    for (let k = -4; k < 4; k++) {
      const curve = (i: number): [number, number, number] =>
        [0.163 * s + i * 0.023, 0.269 - 0.0016 * i * i, 0.369 - 0.0061 * s * i - i * i * 0.00065]
      shut.line('#521e2b', curve(k), curve(k+1), 0.014)
    }
    const lid = shut.mesh('Eyelid', face)
    return {
      s, lid, foot: paired('Paw'), hand: paired('Mitts'), ear: paired('Ear'), cheek: paired('Cheek'),
      brow: paired('Brow'), eye: paired('Lids'), pupil: paired('Pupil'), sleeve: paired('Sleeve'),
      shin: bend(model, 0.156, '#ff9d59', true), forearm: bend(body, 0.101, '#ff9354', true),
      strap: bend(body, 0.022, '#663342', false),
    }
  })
  return (p: Pose, idle: number, reduced: boolean) => {
    const time = reduced ? -1 : p.time
    const clock = reduced ? 0 : idle
    const walking = ramp(time, 0, 360) * (1 - ramp(time, 6900, 7510))
    const lag = p.inertia
    const t = time - contacts[2]
    const breath = Math.sin(clock * 0.00293)
    const wind = wave(time, 47, 86, 280)
    const hatAir = wave(time, 54, 91, 220)
    const bounce = wave(time, 120, 71, 218)
    const strap = wave(time, 14, 63, 227)
    const reach = p.gaze
    const blocked = ramp(t, 880, 1160) * (1 - ramp(t, 1360, 1550))
    const snap = p.flash
    const fling = arc((t - 1355) / 421)
    const twitch = reduced ? 0 : (1 - walking) * arc(((clock + 1800) % 4810 - 720) / 710)
    const blink = Math.max(arc(((clock + 635) % 3971 - 2276) / 164), 0.96 * clamp(p.hit * 1.51), snap)
    const weight = p.compression
    body.position.set(p.centre.x, p.centre.y, p.centre.z)
    body.scale.set(1 + weight * 0.47, 1 - weight + breath * 0.008, 1 + weight * 0.5)
    body.rotation.set(p.pitch - 0.046, p.yaw, p.roll - 0.02 * reach, 'YXZ')
    tail.rotation.set(-0.1 + wind * 0.56 + p.lift * 0.38, 0.24 * breath - p.roll * 2, 0)
    face.position.set(0, 1.055 + 0.013 * breath - wind * 0.04, 0.029)
    face.rotation.set(
      -0.164 + 0.079 * wind + p.lift * 0.204 + Math.max(p.centre.y - 0.16, 0) * walking * 0.33 - reach * 0.12 + snap * 0.069,
      (1 - walking) * (0.21 + 0.131 * breath) - twitch * 0.38 + p.headTurn + p.roll * 0.66 + reach * 0.147,
      -p.roll * 1.23 - 0.07 * breath + 0.08 * reach - blocked * 0.203, 'YXZ',
    )
    jaw.scale.set(1 + snap * 0.28, 1 - 0.4 * p.lift + p.hit * 0.56 + 0.5 * blocked, 1)
    hat.position.y = 0.5 + 0.158 * Math.max(0, hatAir) - 0.015 * bounce + 0.032 * fling
    hat.rotation.set(0.05 + bounce * 0.21, 0.14 - p.roll * 0.7 - lag * 0.26, -0.18 + p.roll * 1.13 + hatAir * 0.17)
    const brace = ramp(p.centre.y, 0.139, 0.61) * walking * (1 - reach)
    photo.position.set(p.roll * 0.5 - lag * 0.175 + brace * 0.054, 0.656 - 0.054 * strap + 0.579 * reach + brace * 0.07, 0.524 + 0.12 * reach + p.lift * 0.03)
    photo.rotation.set(-0.085 - 0.327 * strap - 0.048 * reach, p.roll * 0.56 - lag * 0.342 + 0.12 * reach, lag * 0.173 + p.roll * 1.34 + 0.082 * blocked)
    const swing = 0.13 * lag + 0.11 * Math.sin(time * 0.004) * (p.beat - p.lift)
    bag.position.set(0.583 + 0.06 * p.lift, 0.42 + 0.164 * p.lift + 0.063 * p.beat + 0.079 * bounce, 0.156 + swing - 0.071 * bounce)
    bag.rotation.set(-0.29 * p.lift + 0.26 * bounce + swing, -0.28 + 0.24 * wind - lag * 0.21, 0.094 * (bounce + p.beat))
    // Plant the underside of the case on the same paving after the paw,
    // allowing a short rebound without clipping the ground.
    body.updateMatrix()
    bag.updateMatrix()
    let lowest = Infinity
    for (const x of [-0.154, 0.154]) for (const z of [-0.078, 0.078]) {
      lowest = Math.min(lowest, vec(x, -0.366, z).applyMatrix4(bag.matrix).applyMatrix4(body.matrix).y)
    }
    const paving = Math.max(0.034, p.centre.y * (1 - walking + ramp(t, 1180, 1470) * walking))
    bag.position.y += (Math.max(paving - lowest, 0) + (paving - Math.max(lowest, paving)) * (1 - walking + ramp(t, 1280, 1830) * walking)) / body.scale.y
    photo.updateMatrix()
    bag.updateMatrix()

    for (const [i, rig] of sides.entries()) {
      const { s, shin, forearm, strap, foot, hand, ear, brow, eye, pupil, cheek, sleeve } = rig
      cheek.position.y = 0.045 - 0.038 * wind + 0.021 * bounce
      cheek.rotation.z = s * (0.117 * bounce - 0.06 * p.lift)
      brow.position.y = 0.413 + p.lift * 0.04 - 0.023 * p.hit + 0.016 * s * (twitch + blocked)
      brow.rotation.z = s * (0.16 * p.lift - 0.16 * p.hit) - twitch * 0.14 - 0.31 * blocked
      rig.lid.visible = blink > 0.526
      eye.visible = !rig.lid.visible
      eye.scale.y = 1 - blink * 0.812
      pupil.position.x = -s * 0.014 + 0.016 * breath + 0.035 * p.headTurn - 0.025 * (twitch + blocked)
      pupil.position.y = 0.002 - p.lift * 0.031 + 0.022 * blocked
      const long = s === -1
      const flap = long ? blocked * 0.879 - fling * 0.303 : 0
      ear.rotation.set(
        -0.07 - 0.447 * bounce - 0.15 * p.lift - flap * 0.434,
        -s * (flap + 0.16 * twitch) - lag * 0.573, -lag * 0.23 + s * (p.lift * 0.27 - 0.23 * wind + 0.17 * bounce + 0.048 * breath - flap * 0.154),
        'YXZ',
      )
      ear.scale.y = 1 + (long ? blocked * 0.33 : 0)
      ear.position.z = -0.008 + (long ? 0.215 * blocked : 0)
      if (s > 0) {
        hand.position.copy(vec(0, 0.041, 0.002).applyMatrix4(bag.matrix))
        hand.rotation.set(0.13 - swing, -0.29, -0.078)
      } else {
        const grip = vec(-0.219, -0.01, -0.024).applyMatrix4(photo.matrix)
        hand.position.set(-0.569 - 0.131 * p.lift, 0.545 + 0.27 * p.lift + wind * 0.056, 0.249 - 0.154 * p.beat)
        hand.position.lerp(grip, reach)
        hand.rotation.set(-0.36 - 0.55 * reach, 0.37 * reach, -0.22 * (1 - reach) - reach * 1.51)
      }
      const elbow = vec(s * (0.56 + 0.071 * p.lift), 0.676 + 0.155 * reach, 0.183 + 0.135 * reach)
      sleeve.rotation.x = -0.42 * p.lift - reach * 0.632
      sleeve.rotation.z = s * (0.144 * p.lift + 0.064 * p.hit)
      forearm(sleeve.position, elbow, hand.position)
      strap(vec(s * 0.352, 1.014, 0.214), vec(s * 0.264 - lag * 0.128, 0.827 - 0.124 * reach, 0.396 + 0.173 * reach), vec(s * 0.208, 0.072, 0).applyMatrix4(photo.matrix))
      const anchor = p.feet[i]
      foot.position.set(anchor.x, anchor.y + 0.154 * Math.abs(Math.sin(anchor.pitch)), anchor.z)
      foot.rotation.set(anchor.pitch, anchor.yaw, 0, 'YXZ')
      const pressure = 1.13 - 0.296 * clamp(anchor.load) - 0.19 * clamp(p.hit) * anchor.contact
      foot.scale.set(1 + (1 - pressure) * 0.46, pressure, 1 + (1 - pressure) * 0.315)
      foot.updateMatrix()
      const hip = vec(s * 0.175, 0.391, 0.006).applyAxisAngle(up, p.pelvis - p.yaw).applyMatrix4(body.matrix)
      const heel = vec(0, 0.122, -0.063).applyMatrix4(foot.matrix)
      const knee = hip.clone().lerp(heel, 0.55)
      const lean = 0.246 * anchor.air + 0.117 * anchor.load + 0.21 * ramp(hip.y - heel.y, 0.284, 0.781)
      knee.addScaledVector(localZ.clone().applyQuaternion(foot.quaternion), lean)
      knee.addScaledVector(right.clone().applyQuaternion(foot.quaternion), s * 0.078)
      shin(hip, knee, heel)
    }
  }
}

export function animatePlush(parent: Group, onReady: (loaded: boolean) => void) {
  let animate: ReturnType<typeof bind> | null = null
  let alive = true
  loadPlush().then((scene) => {
    if (!alive) return
    const model = scene.clone(true)
    parent.add(model)
    animate = bind(model)
    onReady(true)
  }).catch((e) => {
    console.warn('Plush', e)
    if (alive) onReady(false)
  })
  return {
    pose(p: Pose, now: number, reduced: boolean) { animate?.(p, now, reduced) },
    dispose() { alive = false },
  }
}
