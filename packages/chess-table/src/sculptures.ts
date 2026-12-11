import { Color, Group, InstancedMesh, Mesh, NotEqualStencilFunc, ReplaceStencilOp, ShaderMaterial,
  type Material, type Object3D, type Vector2, type Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const kinds = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king']
type SculptureSet = Map<number, Group>
const library = new Map<string, Promise<SculptureSet | null>>()
const failures = new Set<string>()

/** The factory's origin is the centre of its sole; the whole board handles a view flip. */
export function placeCustomSculpture(node: Object3D, centre: Vector3, white: boolean, ghost: boolean) {
  node.position.copy(centre)
  node.rotation.set(0, white ? 0 : Math.PI, 0)
  node.scale.setScalar(ghost ? .82 : 1)
}

const silhouette = 1

export function sculptureStencilMaterial(original: Material) {
  const mask = original.clone()
  mask.stencilWrite = true
  mask.stencilRef = silhouette
  mask.stencilZPass = ReplaceStencilOp
  return mask
}

export function sculptureOutlineMaterial(color: string, clipWidth: Vector2) {
  return new ShaderMaterial({
    // The stroke occludes translucent board markers at the same depth as the piece.
    depthWrite: true,
    stencilWrite: true,
    stencilRef: silhouette,
    stencilFunc: NotEqualStencilFunc,
    uniforms: { ink: { value: new Color(color) }, clipWidth: { value: clipWidth } },
    vertexShader: `
      uniform vec2 clipWidth;
      void main() {
        float angle = float(gl_InstanceID) * .7853981634;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.xy += vec2(cos(angle), sin(angle)) * clipWidth * gl_Position.w;
      }
    `,
    fragmentShader: `
      uniform vec3 ink;
      void main() {
        gl_FragColor = vec4(ink, 1.0);
        #include <colorspace_fragment>
      }
    `,
  })
}

/** Offset eight copies in screen space, keeping the stroke outside the solid figure's mask. */
export function addSculptureOutline(figure: Object3D, material: ShaderMaterial, mask: (original: Material) => Material) {
  for (const part of [...figure.children]) {
    if (!(part instanceof Mesh)) continue
    part.material = Array.isArray(part.material) ? part.material.map(mask) : mask(part.material)
    const edge = new InstancedMesh(part.geometry, material, 8)
    edge.position.copy(part.position)
    edge.quaternion.copy(part.quaternion)
    edge.scale.copy(part.scale)
    edge.renderOrder = 1
    edge.raycast = () => {}
    figure.add(edge)
  }
}

export function disposeSculptureOutline(figure: Object3D) {
  for (const part of figure.children) if (part instanceof InstancedMesh) part.dispose()
}

async function readSculptures(url: string): Promise<SculptureSet> {
  const { scene } = await new GLTFLoader().loadAsync(url)
  scene.updateMatrixWorld(true)
  const set: SculptureSet = new Map()
  for (const [index, kind] of kinds.entries()) {
    for (const side of ['w', 'b']) {
      const group = new Group()
      scene.getObjectByName(side + '_' + kind)?.traverse(part => {
        if (!(part instanceof Mesh)) return
        const mesh = new Mesh(part.geometry, part.material)
        mesh.applyMatrix4(part.matrixWorld)
        mesh.castShadow = mesh.receiveShadow = true
        group.add(mesh)
      })
      if (!group.children.length) throw Error('Missing sculpture ' + side + '_' + kind)
      set.set((index + 1) * (side === 'w' ? 1 : -1), group)
    }
  }
  return set
}

/** One load per immutable GLB URL. Boards clone the objects and share the meshes and finishes. */
export function loadSculptures(url: string) {
  let loading = library.get(url)
  if (!loading) {
    loading = readSculptures(url).catch(() => {
      failures.add(url)
      return null
    })
    library.set(url, loading)
  }
  return loading
}

/** Called once the board has committed the 2D fallback, so the next 3D selection can retry. */
export function discardFailedSculptures(url: string) {
  if (failures.delete(url)) library.delete(url)
}
