import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type Finish = 'glaze' | 'reverse' | 'gold' | 'enamel' | 'incision'
export type Point = [number, number, number]
// A section specifies height, centre in X/Z and its two radii.
export type Section = [number, number, number, number, number]

function shell(vertices: number[], faces: number[]) {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  return geometry
}

export function porcelain(sections: Section[], sides = 28, power = 1, subdivision = 3) {
  const vertices: number[] = [], faces: number[] = []
  const last = sections.length - 1
  const curved = (a: number, b: number, c: number, d: number, t: number) =>
    b + (c - a + ((2 * a - 5 * b + 4 * c - d) + (-a + 3 * b - 3 * c + d) * t) * t) * t / 2
  for (let ring = 0; ring <= last * subdivision; ring++) {
    const i = Math.min(last - 1, Math.floor(ring / subdivision)), t = ring / subdivision - i
    const [y,x,z,rx,rz] = sections[i].map((b,j) => subdivision === 1 ? b + t * (sections[i+1][j] - b)
      : curved(sections[Math.max(0,i-1)][j], b, sections[i+1][j], sections[Math.min(last,i+2)][j], t))
    for (let n = 0; n < sides; n++) {
      const a = n * Math.PI * 2 / sides
      const component = (v: number) => Math.sign(v) * Math.abs(v) ** power
      vertices.push(x + Math.max(.001,rx) * component(Math.cos(a)), y, z + Math.max(.001,rz) * component(Math.sin(a)))
      if (ring) {
        const p = (ring-1)*sides+n, q = (ring-1)*sides+(n+1)%sides
        faces.push(p,p+sides,q, q,p+sides,q+sides)
      }
    }
  }
  const top = last * subdivision * sides
  for (let n=1; n<sides-1; n++) faces.push(0,n,n+1, top,top+n+1,top+n)
  return shell(vertices,faces)
}

export function cord(points: Point[], radius: number, sides = 7) {
  const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
  return new T.TubeGeometry(curve, Math.max(12,points.length*4),radius,sides)
}

export function oval(x:number,y:number,z:number, rx:number,ry:number,rz:number) {
  return new T.SphereGeometry(1,20,14).scale(rx,ry,rz).translate(x,y,z)
}

// The crown is a closed section drawn along a curved or broken arc.
export function band(point: (t:number) => Point[], count: number) {
  const vertices: number[] = [], faces: number[] = []
  const size = point(0).length
  for (let i=0; i<=count; i++) {
    for (const p of point(i/count)) vertices.push(...p)
    if (!i) continue
    for (let j=0; j<size; j++) {
      const a=(i-1)*size+j, b=(i-1)*size+(j+1)%size
      faces.push(a,b,a+size, b,b+size,a+size)
    }
  }
  for (let j=1; j<size-1; j++) faces.push(0,j+1,j, count*size,count*size+j,count*size+j+1)
  return shell(vertices,faces)
}

export class Kiln {
  private surfaces = new Map<Finish,T.BufferGeometry[]>()
  private pose = new T.Matrix4()

  add(finish:Finish, geometry:T.BufferGeometry) {
    geometry.applyMatrix4(this.pose)
    const pieces = this.surfaces.get(finish) ?? []
    if (!this.surfaces.has(finish)) this.surfaces.set(finish,pieces)
    geometry.deleteAttribute('uv')
    pieces.push(geometry)
  }

  mount(origin:Point, angle:number, scale:number, build:()=>void) {
    const previous=this.pose
    const transform = new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(scale,scale,scale))
    transform.setPosition(...origin)
    this.pose=previous.clone().multiply(transform)
    build()
    this.pose=previous
  }

  fire(white:boolean, body:string) {
    const colors = {
      glaze:body, reverse:white?'#deada4':'#965b80', gold:white?'#cc9851':'#e4bc79',
      enamel:white?'#609e9a':'#a2bec8', incision:white?'#77565e':'#3e2544',
    }
    const group=new T.Group()
    for (const [finish,parts] of this.surfaces) {
      const material=new T.MeshStandardMaterial({color:colors[finish], roughness:finish==='gold'?.28:.3,
        metalness:finish==='gold'?.44:.04})
      const merged=mergeGeometries(parts)
      const mesh=new T.Mesh(merged,material)
      mesh.castShadow=mesh.receiveShadow=true
      group.add(mesh)
      for (const part of parts) part.dispose()
    }
    return group
  }
}
