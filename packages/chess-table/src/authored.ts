import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { BoardArt, SurfacePalette } from './theme'

const cache = new Map<string, Promise<T.Group | null>>()
const officers = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king']

export function authoredSet(url: string) {
  let asset = cache.get(url)
  if (!asset) {
    asset = new GLTFLoader().loadAsync(url).then(({scene}) => {
      scene.updateMatrixWorld(true)
      if (![...officers.slice(1),'cabinet'].every(name => scene.getObjectByName(name))) throw Error('Incomplete chess set')
      return scene
    }).catch(() => null)
    cache.set(url, asset)
  }
  return asset
}

/** A new 3D selection can retry once the failed board has committed the 2D fallback. */
export function discardFailedAuthoredSet(url: string) { cache.delete(url) }

function makeModel(asset: T.Group, name: string, finish: SurfacePalette<string>, art: BoardArt) {
  const piece = new T.Group()
  asset.getObjectByName(name)!.traverse(part => {
    if (!(part instanceof T.Mesh)) return
    const role = Object.hasOwn(finish,part.material.name) ? part.material.name : 'body'
    const geometry = part.geometry.clone().applyMatrix4(part.matrixWorld)
    const material = new T.MeshStandardMaterial({ color: finish[role], roughness: art.roughness[role],
      metalness: role === 'metal' ? art.metalness : role === 'accent' ? .12 : .055 })
    const mesh = new T.Mesh(geometry,material)
    mesh.castShadow = mesh.receiveShadow = true
    piece.add(mesh)
  })
  return piece
}

export const authoredPiece = (asset: T.Group,kind: number,white: boolean,art: BoardArt) =>
  makeModel(asset,officers[kind],white ? art.white : art.black,art)
export const authoredCabinet = (asset: T.Group,art: BoardArt) => makeModel(asset,'cabinet',art.cabinet,art)
