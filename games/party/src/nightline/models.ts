import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { T, group, put, canvas } from '../atelier'
import { lines } from './data'

export const landmarks = new Map([
  [2, 'Gramophone'],
  [8, 'Porcelain'],
  [9, 'Midnight'],
  [11, 'Compass'],
  [12, 'GrandHotel'],
  [14, 'Mirage'],
  [15, 'Geode'],
  [16, 'HarbourLight'],
  [17, 'Planetarium'],
  [18, 'Frost'],
])
const url = new URL('./models/nightline.glb', import.meta.url).href

// The Blender scene is laid out like a workbench. Use the local mesh origins,
// never the preview translations. All trim is packed into one colour attribute.
export async function rollingStock() {
  const { scene } = await new GLTFLoader().loadAsync(url)
  const masters = new Map<string, T.BufferGeometry>()
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.5,
    metalness: 0.12,
  })
  for (const name of ['Swift', 'Rod', 'Axle', 'Platform', 'Viaduct', ...landmarks.values()]) {
    const o = scene.getObjectByName(name)
    if (!(o instanceof T.Mesh) || !o.geometry.getAttribute('color')) throw Error('Missing model: ' + name)
    // Keep an inexpensive shared normal for vertex operations (shadow bias).
    // Lighting on the enamel uses the triangle normal, as in the Blender source.
    if (!o.geometry.getAttribute('normal')) o.geometry.computeVertexNormals()
    masters.set(name, o.geometry)
  }
  return (parent: T.Object3D, name: string, owner = -1) => {
    const key = name + owner
    if (!masters.has(key)) {
      const base = masters.get(name)!
      const geometry = owner < 0 ? base : base.clone()
      if (owner >= 0) {
        const c = new T.Color(lines[owner])
        const attr = geometry.getAttribute('color')
        for (let j = 0; j < attr.count; j++)
          if (attr.getX(j) > 0.99 && attr.getY(j) < 0.01 && attr.getZ(j) > 0.99) attr.setXYZ(j, c.r, c.g, c.b)
      }
      masters.set(key, geometry)
    }
    const model = put(new T.Mesh(masters.get(key), material), parent, 0, 0, 0)
    model.castShadow = model.receiveShadow = true
    return model
  }
}
export type Kit = Awaited<ReturnType<typeof rollingStock>>

export function locomotive(parent: T.Object3D, kit: Kit, owner: number) {
  const root = group(parent)
  kit(root, 'Swift', owner)
  const axles = [-0.446, 0, 0.446].map((x) => {
    const axle = kit(root, 'Axle')
    axle.position.set(x, 0.174, 0)
    return axle
  })
  const link = kit(root, 'Rod')
  root.traverse((o) => {
    o.castShadow = false
  })
  const smoke = canvas(48, 48, (g) => {
    const gradient = g.createRadialGradient(24, 24, 1, 24, 24, 24)
    gradient.addColorStop(0, '#fff8e6')
    gradient.addColorStop(0.52, '#d7efffbd')
    gradient.addColorStop(1, '#b4d7ff00')
    g.fillStyle = gradient
    g.fillRect(0, 0, 48, 48)
  })
  const puffs = Array.from({ length: 5 }, () =>
    put(
      new T.Sprite(
        new T.SpriteMaterial({
          map: smoke,
          depthWrite: false,
          transparent: true,
        }),
      ),
      root,
      0,
      0,
      0,
    ),
  )
  const lamp = put(
    new T.Sprite(
      new T.SpriteMaterial({
        map: smoke,
        depthWrite: false,
        color: '#ffca65',
        blending: T.AdditiveBlending,
      }),
    ),
    root,
    -0.82,
    0.575,
    0,
  )
  lamp.scale.setScalar(0.52)
  return {
    root,
    animate(distance: number, elapsed: number, running: boolean) {
      // Wheel radius and axle positions match the railhead in art/nightline.py.
      const turn = distance / 0.174
      for (const axle of axles) axle.rotation.z = turn
      link.position.set(-Math.sin(turn) * 0.083, 0.174 + Math.cos(turn) * 0.083, 0)
      puffs.forEach((p, k) => {
        const f = (elapsed * 1.35 + k / puffs.length) % 1
        p.visible = running && elapsed * 1.35 >= f
        p.material.opacity = 0.76 * (1 - f)
        p.position.set(-0.462 + f * f * 1.38, 1.08 + f * 0.79, 0.062 * Math.sin(k * 2.7 + f))
        p.scale.setScalar(0.27 + f * 0.58)
      })
    },
  }
}
