import { scenery } from './scenery'
import * as T from 'three'
import { clamp } from './runtime'

const palette = [0x25d4ce, 0xff5856, 0xffbe26, 0xcd80ff]
export const seatColor = (seat: number) => palette[(seat - 1) & 3]
export const material = (color: number, metalness = 0, roughness = 0.78) =>
  new T.MeshStandardMaterial({ color, metalness, roughness, flatShading: true })

export function mesh(p: T.Object3D, geometry: T.BufferGeometry, paint: T.Material, x = 0, y = 0, z = 0) {
  const shape = new T.Mesh(geometry, paint)
  shape.position.set(x, y, z)
  shape.castShadow = true
  shape.receiveShadow = true
  p.add(shape)
  return shape
}
export const box = (p: T.Object3D, paint: T.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0) =>
  mesh(p, new T.BoxGeometry(w, h, d), paint, x, y, z)
export function group(p: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  p.add(g)
  return g
}
export function orb(p: T.Object3D, paint: T.Material, r: number, x = 0, y = 0, z = 0) {
  return mesh(p, new T.SphereGeometry(r, 12, 8), paint, x, y, z)
}
export function ring(p: T.Object3D, paint: T.Material, r: number, thickness: number, x = 0, y = 0, z = 0) {
  return mesh(p, new T.TorusGeometry(r, thickness, 8, 32), paint, x, y, z)
}
const up = new T.Vector3(0, 1, 0)
const direction = new T.Vector3()
export function rod(p: T.Object3D, paint: T.Material, radius: number) {
  return mesh(p, new T.CylinderGeometry(radius, radius, 1, 8), paint)
}
export function join(shape: T.Object3D, a: T.Vector3, b: T.Vector3) {
  direction.subVectors(b, a)
  shape.position.copy(a).lerp(b, 0.5)
  shape.scale.y = direction.length()
  if (shape.scale.y > 0) shape.quaternion.setFromUnitVectors(up, direction.normalize())
}

export function batch(parent: T.Object3D, geometry: T.BufferGeometry, paint: T.Material, poses: readonly T.Object3D[]) {
  const items = new T.InstancedMesh(geometry, paint, poses.length)
  poses.forEach((pose, i) => { pose.updateMatrix(); items.setMatrixAt(i, pose.matrix) })
  items.castShadow = true
  items.receiveShadow = true
  parent.add(items)
  return items
}
export function poseAt(x: number, y: number, z: number, yaw = 0) {
  const pose = new T.Object3D()
  pose.position.set(x, y, z)
  pose.rotation.y = yaw
  return pose
}

type Camera = {
  eye: [number, number, number]; target: [number, number, number]
  width: number; height: number; sky: number; ground?: number
}
export function stage(host: HTMLElement, camera: Camera) {
  const scene = new T.Scene()
  scenery(host, camera.sky === 0x15172e ? 'moon-heist' : camera.sky === 0x422d2c ? 'dragon-by-the-yard' : 'catapult-cats')
  const lens = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 100)
  lens.position.set(...camera.eye)
  lens.lookAt(...camera.target)
  let renderer: T.WebGLRenderer | null = null
  try { renderer = new T.WebGLRenderer({ antialias: true, alpha: true }) } catch { /* The controls also work without a GPU. */ }
  if (renderer) {
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFShadowMap
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.24
    renderer.domElement.setAttribute('aria-hidden', 'true')
    host.append(renderer.domElement)
  }
  const hemi = new T.HemisphereLight(0xfff5e6, camera.ground ?? 0xc3b7e7, 1.69)
  const lamp = new T.DirectionalLight(0xffebcc, 2.13)
  lamp.position.set(-4, 7, 5)
  lamp.target.position.set(...camera.target)
  lamp.castShadow = true
  Object.assign(lamp.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, far: 42 })
  lamp.shadow.mapSize.set(1024, 1024)
  lamp.shadow.normalBias = 0.055
  const rim = new T.DirectionalLight(0xbde9ff, 3)
  rim.position.set(4, 3, -4)
  scene.add(hemi, lamp, lamp.target, rim)
  function resize() {
    const { width, height } = host.getBoundingClientRect()
    if (!width || !height) return
    const aspect = width / height
    const half = Math.max(camera.width / aspect, camera.height) / 2
    lens.left = -half * aspect; lens.right = half * aspect
    lens.top = half; lens.bottom = -half
    lens.updateProjectionMatrix()
    renderer?.setPixelRatio(clamp(window.devicePixelRatio || 1, 1, 2))
    renderer?.setSize(width, height, false)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  resize()
  return {
    scene,
    available: renderer !== null,
    render() { renderer?.render(scene, lens) },
    dispose() {
      observer.disconnect()
      const geometries = new Set<T.BufferGeometry>()
      const materials = new Set<T.Material>()
      scene.traverse(object => {
        if (object instanceof T.InstancedMesh) object.dispose()
        if (object instanceof T.Mesh) {
          geometries.add(object.geometry)
          for (const paint of Array.isArray(object.material) ? object.material : [object.material]) materials.add(paint)
        }
      })
      geometries.forEach(item => item.dispose())
      materials.forEach(item => item.dispose())
      lamp.shadow.dispose()
      renderer?.dispose()
      renderer?.forceContextLoss()
      renderer?.domElement.remove()
    }
  }
}
