import { EqualDepth, Mesh, MeshStandardMaterial, Group, type Object3D } from 'three'
import { x, y } from '../core/board'
import type { Hotel } from '../core/city'
import { contacts, ramp } from './motion'

// Projection of the southeast promenade onto the fixed island lens. A
// neighbouring penthouse can completely cover a concertina behind it.
// A low eave can hide another single-storey sign after it folds, but
// stays clear of the taller D2 facade in the original postcard.
export function obstruction(h: Hotel, target: number, low = false) {
  const dx = x(h.tile) - x(target), dy = y(h.tile) - y(target)
  if (dx === 1 && dy === 1) return h.floors === 2 ? 0.9 : low ? 0.76 : 0
  if (dx === 0 && dy === 1) return h.floors === 2 ? 0.87 : 0.69
  if (dx === 1 && dy === 0) return h.floors === 2 ? 0.83 : 0.47
  return 0
}

export function sightline(h: Hotel, hotels: Hotel[], path: number[], time: number) {
  if (time < 0 || path.length !== 3) return 0
  let dim = 0
  for (let i=0; i<3; i++) {
    const t = time - contacts[i]
    if (t <= -650 || t >= 1370) continue
    const target = hotels.find((a) => a.tile === path[i])
    if (!target) continue
    const amount = obstruction(h,path[i],target.floors === 1)
    if (!amount) continue
    dim = Math.max(dim, amount * ramp(t,-650,-170) * (1-ramp(t,875,1370)))
  }
  // An approaching target must always be solid by the time the paw hits it.
  const own = path.indexOf(h.tile)
  if (own !== -1) {
    const t = time - contacts[own]
    dim *= 1-ramp(t,-695,-302)+ramp(t,1000,1470)
  }
  return dim
}

// First write just the closest surface of the blocking models to depth,
// *after* opaque geometry. Only that surface contributes translucent colour.
// This keeps windows, back walls and dozens of overlapping details from
// adding up to an opaque mass. The hotel never moves or loses its shadow.
export function cutaway() {
  const mask = new MeshStandardMaterial({ vertexColors:true, transparent:true, colorWrite:false, depthWrite:true })
  const paints = Array.from({length:12}, () => new MeshStandardMaterial({
    vertexColors:true, transparent:true, roughness:0.74, depthWrite:false, depthFunc:EqualDepth,
  }))
  const wings = new Group()
  const records: { h: Hotel; set: (f:number) => void }[] = []
  function attach(root: Object3D, h: Hotel) {
    const actors: Mesh[] = []
    root.traverse((node) => { if (node instanceof Mesh) actors.push(node) })
    const paint = paints[h.id]
    if (!wings.children.length && actors.length) {
      // Warm the same transparent shader on the set's first frame.
      for (const material of [mask,paint]) {
        const sample = new Mesh(actors[0].geometry,material)
        sample.scale.setScalar(0)
        sample.frustumCulled = false
        sample.receiveShadow = true
        wings.add(sample)
      }
    }
    const surfaces = actors.map((solid) => {
      const colour = solid.material
      const pane = new Mesh(solid.geometry,paint)
      pane.visible = false
      pane.receiveShadow = solid.receiveShadow
      pane.renderOrder = 42
      solid.add(pane)
      return { solid, pane, colour }
    })
    let last = 0
    records.push({h, set(value) {
      if (value === last) return
      paint.opacity = 1 - value
      if (!!last !== !!value) for (const {solid, pane, colour} of surfaces) {
        solid.material = value ? mask : colour
        solid.renderOrder = value ? 41 : 0
        pane.visible = !!value
      }
      last = value
    }})
  }
  return {
    attach, wings,
    reset() { records.length = 0 },
    draw(hotels: Hotel[], path: number[], time: number) {
      for (const v of records) v.set(sightline(v.h,hotels,path,time))
    },
    dispose() {
      records.length = 0
      wings.clear()
      mask.dispose()
      for (const paint of paints) paint.dispose()
    },
  }
}
