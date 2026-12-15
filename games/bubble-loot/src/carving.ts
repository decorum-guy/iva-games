/** Solid parts for the timber, rope, brass and curios made in the game engine.
 * Assemble once per moving piece, preserving the bevel normals of each material. */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry,
  DynamicDrawUsage, Euler, Float32BufferAttribute, Mesh, SphereGeometry, TorusGeometry,
  TubeGeometry, Vector2, Vector3, Quaternion, LatheGeometry, type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export type XYZ=[number,number,number];
export type Ink=string | [string,number,number];
export const brass:Ink=['#d28a3a',.35,.67], leaf:Ink=['#ffcc6e',.28,.6];
export const enamel:Ink=['#fff2cd',.34,.04], ink:Ink=['#122b3e',.51,.23];
export const copper:Ink=['#a34a29',.4,.51], coral:Ink=['#ff6037',.36,.1];
export const glow:Ink=['#ffe39a',.4,-.79], mint:Ink=['#5affdf',.28,-.38];
export const tau=Math.PI*2;
export const matOf = (m:Ink) => typeof m === 'string' ? [m,.59,.03] as [string,number,number] : m;
const rgb=new Color();

/** A continuous gridded surface. U along the width, V from foot to crown. */
export function fabric(columns:number,rows:number,at:(u:number,v:number)=>XYZ) {
  const points=[],index=[];
  for(let y=0;y<=rows;y++) for(let x=0;x<=columns;x++){
    points.push(...at(x/columns,y/rows));
    if(x&&y) {
      const i=y*(columns+1)+x, a=i-columns-2;
      index.push(a,a+1,i,a,i,i-1);
    }
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(points,3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export type CastData={
  p:Float32Array; n:Float32Array; c:Float32Array; f:Float32Array;
  idx:Uint16Array|Uint32Array;
};

/** Workers can build the heavy geometry before a vote ends. The same ordered
 * parts bind their hinges on the renderer, without running a second tessellation. */
export class Pattern {
  private pieces:Carving[]=[];
  private cache?:CastData[];
  constructor(cache?:CastData[]){this.cache=cache;}
  part() {
    const piece=new Carving(this,this.cache?.[this.pieces.length]);
    this.pieces.push(piece);
    return piece;
  }
  finish(){return this.pieces.map(p=>p.freeze());}
}

export class Carving {
  private p:number[]=[];
  private n:number[]=[];
  private c:number[]=[];
  private f:number[]=[];
  private idx:number[]=[];
  private pattern?:Pattern;
  readonly baked?:CastData;
  constructor(pattern?:Pattern,baked?:CastData) { this.pattern=pattern;this.baked=baked; }
  part():Carving { return this.pattern?.part()??new Carving(); }
  add(g:BufferGeometry, paint:Ink, at:XYZ, turn?:XYZ) {
    if(this.baked){g.dispose();return this;}
    if (turn) g.applyQuaternion(rot.setFromEuler(angle.set(...turn)));
    g.translate(...at);
    const pos=g.getAttribute('position'), norm=g.getAttribute('normal');
    const off=this.p.length/3, index=g.getIndex();
    const [hex,rough,metal]=matOf(paint);
    rgb.set(hex);
    for(let i=0;i<pos.count;i++) {
      this.p.push(pos.getX(i),pos.getY(i),pos.getZ(i));
      this.n.push(norm.getX(i),norm.getY(i),norm.getZ(i));
      this.c.push(rgb.r,rgb.g,rgb.b);
      this.f.push(rough,metal);
    }
    const count=index?.count ?? pos.count;
    for(let i=0;i<count;i++) this.idx.push(off+(index ? index.getX(i) : i));
    g.dispose();
    return this;
  }
  box(m:Ink, p:XYZ, size:XYZ, r=0, turn?:XYZ) {
    if(this.baked)return this;
    return this.add(r>0 ? new RoundedBoxGeometry(...size,1,r) : new BoxGeometry(...size),m,p,turn);
  }
  ball(m:Ink,p:XYZ,size:number|XYZ,turn?:XYZ,n=12) {
    if(this.baked)return this;
    return this.add(new SphereGeometry(typeof size==='number'?size:1,n,Math.round(n*.6))
      .scale(...(typeof size==='number' ? [1,1,1] as XYZ : size)),m,p,turn);
  }
  rod(m:Ink,p:XYZ,r:number,h:number,turn?:XYZ,base=r,n=16) {
    if(this.baked)return this;
    return this.add(new CylinderGeometry(r,base,h,n),m,p,turn);
  }
  ring(m:Ink,p:XYZ,r:number,t:number,turn?:XYZ,n=24,arc=tau) {
    if(this.baked)return this;
    return this.add(new TorusGeometry(r,t,7,n,arc),m,p,turn);
  }
  pipe(m:Ink,points:XYZ[],r:number,n=7,k=12,loop=false) {
    if(this.baked)return this;
    const path=new CatmullRomCurve3(points.map(p=>new Vector3(...p)),loop);
    return this.add(new TubeGeometry(path,k,r,n,loop),m,[0,0,0]);
  }
  lathe(m:Ink,p:XYZ,outline:[number,number][],n=16,turn?:XYZ) {
    if(this.baked)return this;
    return this.add(new LatheGeometry(outline.map(([y,r])=>new Vector2(r,y)),n),m,p,turn);
  }
  freeze():CastData {
    if(this.baked)return this.baked;
    const Packed=this.p.length/3>65534?Uint32Array:Uint16Array;
    const data={p:new Float32Array(this.p),n:new Float32Array(this.n),c:new Float32Array(this.c),
      f:new Float32Array(this.f),idx:new Packed(this.idx)};
    this.p=[];this.n=[];this.c=[];this.f=[];this.idx=[];
    return data;
  }
  geometry() {
    const g=new BufferGeometry();
    const data=this.freeze();
    g.setAttribute('position',new BufferAttribute(data.p,3));
    g.setAttribute('normal',new BufferAttribute(data.n,3));
    g.setAttribute('color',new BufferAttribute(data.c,3));
    g.setAttribute('uv',new BufferAttribute(data.f,2));
    g.setIndex(new BufferAttribute(data.idx,1));
    return g;
  }
  build(mat:Material) { return new Mesh(this.geometry(),mat); }
}
const angle=new Euler(),rot=new Quaternion();

/** Deforms a proper tubular cord around a quadratic spine. Its ends are actual
 * attachment coordinates in the same frame, even when the load turns over. */
export class Cord {
  readonly mesh:Mesh;
  private pos:BufferAttribute;
  private norm:BufferAttribute;
  private sides=6;
  private steps:number;
  private radius:number;
  private g:BufferGeometry;
  private across=new Vector3();
  private back=new Vector3();
  private along=new Vector3();
  constructor(material:Material, color:Ink, r:number, steps=10) {
    const [hex,rough,metal]=matOf(color), c=new Color(hex);
    this.steps=steps; this.radius=r;
    const g=new BufferGeometry();
    const n=this.sides*(steps+1);
    this.pos=new BufferAttribute(new Float32Array(n*3),3).setUsage(DynamicDrawUsage);
    this.norm=new BufferAttribute(new Float32Array(n*3),3).setUsage(DynamicDrawUsage);
    const colors=[],finish=[],index=[];
    for (let i=0;i<n;i++) {
      colors.push(c.r,c.g,c.b); finish.push(rough,metal);
      if (i<this.sides) continue;
      const j=i%this.sides===this.sides-1 ? i+1-this.sides : i+1;
      index.push(i-this.sides,i,j,j,j-this.sides,i-this.sides);
    }
    g.setIndex(index);
    g.setAttribute('position',this.pos); g.setAttribute('normal',this.norm);
    g.setAttribute('color',new Float32BufferAttribute(colors,3));
    g.setAttribute('uv',new Float32BufferAttribute(finish,2));
    this.g=g;
    this.mesh=new Mesh(g,material);this.mesh.frustumCulled=false;
  }
  span(a:Vector3,b:Vector3,bend:Vector3) {
    const d=this.along,u=this.across,v=this.back;
    for(let i=0;i<=this.steps;i++) {
      const t=i/this.steps,s=1-t,q=2*s*t;
      d.set(s*(bend.x-a.x)+t*(b.x-bend.x), s*(bend.y-a.y)+t*(b.y-bend.y), s*(bend.z-a.z)+t*(b.z-bend.z)).normalize();
      if(i===0 || Math.abs(d.dot(u))>.97) u.set(0,Math.abs(d.z)>.9?1:0,Math.abs(d.z)>.9?0:1);
      u.addScaledVector(d,-d.dot(u)).normalize();
      v.crossVectors(u,d);
      const x=s*s*a.x+q*bend.x+t*t*b.x, y=s*s*a.y+q*bend.y+t*t*b.y, z=s*s*a.z+q*bend.z+t*t*b.z;
      for(let j=0;j<this.sides;j++) {
        const c=Math.cos(j*tau/this.sides), k=Math.sin(j*tau/this.sides);
        const nx=u.x*c+v.x*k,ny=u.y*c+v.y*k,nz=u.z*c+v.z*k;
        const id=i*this.sides+j;
        this.norm.setXYZ(id,nx,ny,nz);
        this.pos.setXYZ(id,x+this.radius*nx,y+this.radius*ny,z+this.radius*nz);
      }
    }
    this.pos.needsUpdate=this.norm.needsUpdate=true;
  }
  close() {this.g.dispose();}
}
