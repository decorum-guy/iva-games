import {
  DataTexture, Group, LinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3,
} from 'three'
import { point, deck, ground, clamp, type Pose } from './motion'
import type { Snapshot } from './stage'

// Local contact shading under soft soles, luggage and kiosks. The long
// directional shadow is independent of the short occlusion at the surface.
export function makeWeight(parent: Group) {
  const size = 64
  const pixels = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const x = (2 * (i % size) + 1) / size - 1
    const y = (2 * Math.floor(i / size) + 1) / size - 1
    pixels.set([255, 255, 255, Math.round(255 * clamp(1 - x*x - y*y) ** 2)], i*4)
  }
  const shade = new DataTexture(pixels, size, size)
  shade.minFilter = shade.magFilter = LinearFilter
  shade.needsUpdate = true
  const square = new PlaneGeometry(1,1)
  const blobs = Array.from({ length: 20 }, () => {
    const ink = new MeshBasicMaterial({ color: '#551b2b', map: shade, depthWrite: false, transparent: true })
    const blob = new Mesh(square, ink)
    blob.name = 'Occlusion'
    blob.rotation.x = -Math.PI / 2
    parent.add(blob)
    return blob
  })
  const suitcase = new Vector3()
  return {
    apply(snapshot: Snapshot, hero: Pose, cast: Group) {
      let n = 0
      function put(x: number, y: number, z: number, width: number, depth: number, opacity: number) {
        if (opacity <= 0.001) return
        const mesh = blobs[n++]
        mesh.visible = true
        mesh.position.set(x, y, z)
        mesh.scale.set(width, depth, 1)
        mesh.material.opacity = opacity
      }
      const { city, time, reduced } = snapshot
      const path = time < 0 ? [] : snapshot.path
      const surface = (x: number, z: number, y: number) => {
        if (x*x + z*z < 0.146) return 0.074
        const i = Math.round(x), j = Math.round(z)
        if (Math.max(Math.abs(x - i), Math.abs(z - j)) < 0.359) {
          const h = ground(city, path, time, (j+2)*5 + i+2, reduced)
          if (h > deck && h < y + 0.047) return h + 0.013
        }
        return deck + 0.006
      }
      for (const hotel of city.hotels) {
        const { x, z } = point(hotel.tile)
        put(x, 0.039, z, 1.29, 1.26, 0.387)
      }
      for (const offer of snapshot.offers) {
        const { x, z } = point(offer.tile)
        const rank = snapshot.offers.filter((v) => v.tile === offer.tile).indexOf(offer)
        const d = city.hotels.some((h) => h.tile === offer.tile) ? 0.396 : 0.274
        put(x + (rank === 1 ? -d : d), 0.038, z + (rank === 2 ? -d : d), 0.489, 0.411, 0.41)
      }
      const {x,y,z} = hero.centre
      if (!cast.visible) {
        for (; n < blobs.length; n++) blobs[n].visible = false
        return
      }
      put(x, surface(x,z,y), z, 1.24, 1.16, 0.285)
      for (const foot of hero.feet) {
        const h = surface(foot.x, foot.z, foot.y)
        const lift = clamp((foot.y - h) / 0.481)
        put(foot.x, h + 0.001, foot.z, 0.67 + lift*0.17, 0.683, 0.51 * (1 - 0.82 * lift))
      }
      const bag = cast.getObjectByName('Weekend')
      if (bag) {
        bag.localToWorld(suitcase.set(0, -0.34, 0))
        const h = surface(suitcase.x, suitcase.z, suitcase.y)
        put(suitcase.x, h, suitcase.z, 0.55, 0.438, 0.355 * (1 - clamp((suitcase.y - h) / 0.5)))
      }
      for (; n < blobs.length; n++) blobs[n].visible = false
    },
    dispose() { shade.dispose() },
  }
}
