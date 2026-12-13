import { T, bake, box, group, rod, ball, lit, halo, ease, ring, shade } from '../atelier'
import { goodsColor } from './data'
import type { Crossing } from './timetable'

const iron = '#16314b',
  ochre = '#d18440',
  brass = '#ffc66a',
  cream = '#fff2ca'
const up = new T.Vector3(0, 1, 0)
const side = new T.Vector3(0, 0, 1)
const mapEye = new T.Vector3(0, 0.8, 0.6)
const centre = new T.Vector3()

/** One shared wharf on the far side of the player's last occupied bridge.
 * It only exists in the non-interactive travel shot. No second simulation. */
export function arrival(scene: T.Scene, camera: T.OrthographicCamera) {
  const port = group(scene)
  port.visible = false
  const sill = group(port)
  box(sill, iron, 1.77, 0.063, 0, 1.92, 0.21, 0.71)
  for (let k = 0; k < 18; k++)
    box(sill, k % 3 ? '#995340' : '#bc7545', 0.86 + k * 0.108, 0.185, 0, 0.099, 0.064, 0.75)
  for (const x of [1, 1.79, 2.56]) {
    for (const z of [-0.29, 0.29]) {
      box(sill, iron, x, -0.28, z, 0.093, 0.9, 0.093)
      box(sill, ochre, x, -0.19, z, 0.11, 0.073, 0.11)
    }
  }
  for (const z of [-0.36, 0.36]) {
    box(sill, cream, 1.78, 0.222, z, 1.94, 0.012, 0.041)
    for (const x of [1.01, 2.56]) {
      box(sill, iron, x, 0.67, z * 0.61, 0.059, 0.91, 0.062)
      rod(sill, brass, [x, 0.64, z * 0.61], [x, 1.074, -z], 0.023)
    }
    const roof = box(sill, '#145264', 1.78, 1.15, z * 0.69, 1.98, 0.075, 0.56)
    roof.rotation.x = z * 0.82
    box(sill, brass, 1.78, 1.064, z * 1.39, 2.02, 0.06, 0.053)
    for (let k = 0; k < 9; k++)
      box(sill, '#387889', 0.9 + 0.223 * k, 1.195, z * 0.69, 0.03, 0.04, 0.56).rotation.x = z * 0.82
  }
  box(sill, brass, 1.78, 1.273, 0, 2.07, 0.071, 0.09)
  for (const x of [1.31, 1.56, 1.8]) {
    box(sill, '#77371e', x, 0.32, 0.03, 0.23, 0.2, 0.28)
    for (const d of [-0.076, 0.076]) box(sill, brass, x + d, 0.32, 0.03, 0.03, 0.22, 0.29)
  }
  // The stationmaster signals from the sheltered end of the pier.
  const guard = group(sill, 2.32, 0.218, 0)
  for (const x of [-0.048, 0.048]) box(guard, iron, x, 0.09, 0, 0.072, 0.18, 0.092)
  box(guard, '#82283b', 0, 0.244, 0, 0.18, 0.21, 0.144, 0.03)
  ball(guard, '#f2ac75', 0, 0.396, 0, 0.099, 0.107, 0.094, 10)
  box(guard, iron, 0, 0.487, 0, 0.218, 0.076, 0.208, 0.02)
  box(guard, brass, 0, 0.465, 0, 0.221, 0.022, 0.212)
  bake(sill)
  const paddle = group(port, 2.23, 0.51, 0)
  rod(paddle, cream, [0, 0, 0], [-0.13, 0.185, 0], 0.021)
  rod(paddle, '#db363c', [-0.13, 0.185, -0.036], [-0.13, 0.185, 0.036], 0.082)
  const lamps = [1.15, 1.76, 2.44].map((x) => {
    ball(port, lit(cream), x, 0.933, 0, 0.052, 0.083, 0.052, 8)
    return halo(port, x, 0.933, 0, 0.98, '#ffc251', 0.6)
  })
  const clock = group(port, 0.85, 1.08, 0)
  rod(clock, iron, [0, 0, -0.055], [0, 0, 0.055], 0.197, 0.197, 32)
  for (const z of [-1, 1]) {
    ring(clock, brass, 0, 0, 0.06 * z, 0.182, 0.014)
    rod(clock, lit(cream), [0, 0, 0.059 * z], [0, 0, 0.065 * z], 0.163, 0.163, 24)
    box(clock, iron, 0, 0.054, 0.072 * z, 0.021, 0.134, 0.012)
    box(clock, iron, -0.044, 0.02, 0.072 * z, 0.108, 0.023, 0.012).rotation.z = -0.45
  }
  bake(clock)
  // Freight lift. Gold posts are fixed in the pier, not attached to the train.
  const parcel = group(port)
  const label = lit('#ffffff')
  box(parcel, '#6d341f', 0, 0, 0, 0.235, 0.21, 0.23, 0.016)
  box(parcel, label, 0, 0.013, 0, 0.238, 0.12, 0.235)
  for (const x of [-0.077, 0.077]) box(parcel, brass, x, 0, 0, 0.029, 0.221, 0.245)
  const rope = box(port, iron, 0, 0, 0, 0.013, 1, 0.013)
  const cantilever = group(port, 2.85, 0.215, 0)
  box(cantilever, iron, 0, 0.78, 0, 0.062, 1.56, 0.058)
  box(cantilever, brass, 0, 1.55, 0, 0.103, 0.071, 1.69)
  box(cantilever, iron, 0, -0.071, 0, 0.64, 0.14, 0.72)
  rod(cantilever, ochre, [0, 0.82, 0], [0, 1.54, 0.6], 0.04)
  rod(cantilever, ochre, [0, 0.82, 0], [0, 1.54, -0.6], 0.04)
  const shadeMesh = shade(port, 2.85, 0.222, 0, 0.32, 0.32, 0.8)
  const sparkle = halo(port, 2.85, 1.38, 0, 1.25, '#ffc560', 0.62)
  port.traverse((part) => {
    part.castShadow = false
  })
  const focus = new T.Vector3(),
    eye = new T.Vector3(),
    lateral = new T.Vector3()
  const steam = Array.from({ length: 6 }, (_, i) => {
    const puff = ball(
      port,
      new T.MeshBasicMaterial({ transparent: true, opacity: 0.38, color: '#d4f4ff', depthWrite: false }),
      0,
      0,
      0,
      0.08,
      0.08,
      0.08,
      8,
    )
    puff.castShadow = false
    return { puff, phase: i / 6 }
  })
  return (
    leg: Crossing | undefined,
    t: number,
    train: T.Group,
    destination: T.Vector3,
    cargo: number,
    allow: boolean,
  ) => {
    const left = leg ? leg.end - t : 0
    const weight =
      leg && allow && !leg.clear && train.visible
        ? ease((t - leg.start) / 0.53) * ease((left + 1.23) / 0.67)
        : 0
    const close = weight > 0.001
    port.visible = close
    if (!close) {
      if (camera.zoom !== 1) {
        camera.zoom = 1
        camera.position.copy(mapEye).multiplyScalar(40)
        camera.lookAt(centre)
        camera.updateProjectionMatrix()
      }
      return false
    }
    // Local -X is the locomotive nose. Look across the line, always
    // choosing the smaller orbit from the overview rather than flipping it.
    const facing = Math.cos(train.rotation.y) >= 0 ? 1 : -1
    lateral.copy(side).applyQuaternion(train.quaternion).multiplyScalar(facing)
    const forward = new T.Vector3(-1, 0, 0).applyQuaternion(train.quaternion)
    const stop = ease((0.31 - left) / 0.58)
    port.position.copy(destination).addScaledVector(lateral, -0.81)
    port.quaternion.copy(train.quaternion)
    const tLift = ease((0.48 - left) / 0.32) - ease((-0.22 - left) / 0.39)
    const off = ease((0.16 - left) / 0.38) * facing * 0.93
    label.color.set(goodsColor[cargo] ?? cream)
    cantilever.position.z = 0.26 * facing
    const height = 0.34 + tLift * 1.03
    parcel.position.set(2.85, height, off)
    rope.position.set(2.85, (height + 0.105 + 1.76) * 0.5, off)
    rope.scale.y = 1.76 - (height + 0.105)
    shadeMesh.position.z = off
    sparkle.material.opacity = 0.62 * Math.sin(Math.PI * stop)
    paddle.rotation.z = 0.92 * (1 - stop) + Math.sin(stop * Math.PI * 2) * 0.34
    lamps.forEach((lamp, j) => {
      lamp.material.opacity = 0.1 + 0.75 * ease((0.8 - left - j * 0.08) / 0.21)
    })
    steam.forEach(({ puff, phase }) => {
      const life = (0.26 - left - phase * 0.24) / 0.76
      puff.visible = life >= 0 && life < 1
      puff.position.set(1.6 + phase * 0.91, 0.21 + life * life * 0.52, (1.13 + life * 0.49) * facing)
      puff.scale.setScalar(0.05 + 0.18 * Math.max(0, life))
      puff.material.opacity = 0.47 * (1 - life)
    })
    const span = camera.right - camera.left
    const maxZoom = Math.min(span / 6.2, (camera.top - camera.bottom) / 3.45)
    camera.zoom = 1 + (maxZoom - 1) * weight
    focus
      .copy(train.position)
      .addScaledVector(forward, 0.33 + stop * 0.42)
      .addScaledVector(up, 0.42)
    focus.multiplyScalar((1 - 1 / camera.zoom) / (1 - 1 / maxZoom))
    eye
      .copy(lateral)
      .addScaledVector(forward, 0.41 - stop * 0.29)
      .addScaledVector(up, 0.58 + stop * 0.06)
    eye
      .normalize()
      .lerp(mapEye, 1 - weight)
      .normalize()
    camera.position.copy(focus).addScaledVector(eye, 40)
    camera.lookAt(focus)
    camera.updateProjectionMatrix()
    return true
  }
}
