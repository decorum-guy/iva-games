import * as T from 'three';

export type Point = [number, number, number];
export type Ring = [number, number, number, number, number?];
type Hue = number;
export const TAU = Math.PI * 2;
export const v = (p: Point) => new T.Vector3(...p);
export const point = (p: T.Vector3) => p.toArray() as Point;
export const between = (a: Point, b: Point, f: number) => point(v(a).lerp(v(b), f));
export function random(seed: number) {
  return () => {
    seed = Math.imul(1664525, seed) + 1013904223 | 0;
    return (seed >>> 0) / 4294967296;
  };
}

const cube = new T.BoxGeometry();
const orb = new T.SphereGeometry(1, 16, 10);
const rock = new T.DodecahedronGeometry(1);
const tuft = new T.IcosahedronGeometry(1);

// Batch the stationary parts of each sculpture into a single indexed mesh.
// Each vertex carries a pigment and an unlit fraction for paper and gold leaf.
export class Sculpture {
  pos: number[] = [];
  norm: number[] = [];
  ink: number[] = [];
  index: number[] = [];
  private vertex(p: T.Vector3, normal: T.Vector3, c: Hue, glow: number) {
    this.pos.push(p.x, p.y, p.z);
    this.norm.push(normal.x, normal.y, normal.z);
    this.ink.push((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255, glow);
  }
  triangle(a: Point, b: Point, c: Point, color: Hue, glow = 0) {
    const n = v(b).sub(v(a)).cross(v(c).sub(v(a))).normalize();
    const i = this.pos.length / 3;
    this.index.push(i,i+1,i+2);
    for(const p of [a,b,c]) this.vertex(v(p),n,color,glow);
  }
  quad(a: Point,b: Point,c: Point,d: Point, color: Hue, glow = 0) {
    this.triangle(a,b,c,color,glow);
    this.triangle(a,c,d,color,glow);
  }
  private add(g: T.BufferGeometry, p: Point, scale: Point, color: Hue, glow: number, angles: Point) {
    const rotation = new T.Quaternion().setFromEuler(new T.Euler(...angles));
    const s = v(scale), center = v(p);
    const {position,normal} = g.attributes;
    const a = new T.Vector3(), b = new T.Vector3();
    const offset = this.pos.length / 3;
    for(let i=0;i<position.count;i++){
      a.fromBufferAttribute(position,i).multiply(s).applyQuaternion(rotation).add(center);
      b.fromBufferAttribute(normal,i).divide(s).applyQuaternion(rotation).normalize();
      this.vertex(a,b,color,glow);
    }
    if (g.index) for(const i of g.index.array) this.index.push(offset+i);
    else for(let i=0;i<position.count;i++) this.index.push(offset+i);
  }
  box(p: Point, size: Point, color: Hue, glow=0, angles: Point=[0,0,0]) {
    this.add(cube,p,size,color,glow,angles);
  }
  oval(p: Point, size: Point, color: Hue, glow=0, angles: Point=[0,0,0]) {
    this.add(orb,p,size,color,glow,angles);
  }
  lump(p: Point, size: Point, color: Hue, glow=0, yaw=0, simple=false) {
    this.add(simple ? tuft : rock,p,size,color,glow,[.11,yaw,.12*Math.sin(yaw*4)]);
  }
  // Loft elliptical sections perpendicular to the local path tangent.
  sweep(rows: Ring[], colors: Hue | Hue[], sides=8, glow=0, cap=true) {
    let cross = new T.Vector3(1,0,0);
    const start = this.pos.length / 3;
    const pts = rows.map(([x,y,z]) => new T.Vector3(x,y,z));
    for(let k=0;k<rows.length;k++){
      const center = pts[k];
      const axis = pts[Math.min(k+1,rows.length-1)].clone().sub(pts[Math.max(k-1,0)]).normalize();
      if(Math.abs(axis.dot(cross)) > .99) cross.set(0,0,1);
      const up = axis.clone().cross(cross).normalize();
      cross = up.clone().cross(axis).normalize();
      const [, , , rx, ry=rx] = rows[k];
      const color = typeof colors === 'number' ? colors : colors[Math.min(k,colors.length-1)];
      for(let j=0;j<sides;j++){
        const a = j*TAU/sides;
        const normal = cross.clone().multiplyScalar(Math.cos(a)/rx).addScaledVector(up,Math.sin(a)/ry).normalize();
        const p = center.clone().addScaledVector(cross, rx*Math.cos(a)).addScaledVector(up,ry*Math.sin(a));
        this.vertex(p,normal,color,glow);
        const i = start+k*sides+j, next = start+k*sides+(j+1)%sides;
        if(k>0) this.index.push(i-sides,next-sides,i,i,next-sides,next);
        if(cap && (k===0 || k===rows.length-1) && j>0 && j<sides-1) {
          this.index.push(i-j,k===0?next:i,k===0?i:next);
        }
      }
    }
  }
  rod(a: Point, b: Point, r: number, color: Hue, end=r, glow=0, sides=8) {
    this.sweep([[...a,r],[...b,end]],color,sides,glow);
  }
  geo() {
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(this.norm,3));
    g.setAttribute('ink',new T.Float32BufferAttribute(this.ink,4));
    g.setIndex(this.index);
    return g;
  }
}

