import { Group, Mesh, type Object3D, type Vector3 } from 'three'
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
