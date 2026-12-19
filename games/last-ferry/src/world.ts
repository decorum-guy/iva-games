import * as T from 'three'
import {angle,at,city,HALF,offset,tunnel,type Sample} from './roads'

export function world(scene:T.Scene){
 let seed=1979
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const cube=new T.BoxGeometry(),leaf=new T.DodecahedronGeometry(1,0)
 const batches=new Map<string,{g:T.BufferGeometry,glow:boolean,items:[T.Matrix4,number][]}>()
 const dummy=new T.Object3D()
 function put(g:T.BufferGeometry,c:number,p:T.Vector3,w:number,h:number,d:number,glow=false){
 const id=[g.id,glow,Math.floor(p.x/185),Math.floor(p.z/185)].join()
 let batch=batches.get(id)
 if(!batch)batches.set(id,batch={g,glow,items:[]})
 dummy.position.copy(p);dummy.scale.set(w,h,d);dummy.updateMatrix()
 batch.items.push([dummy.matrix.clone(),c])
 }
 function block(p:Sample,x:number,y:number,w:number,h:number,d:number,c:number,tilt=0,glow=false,grade=0,g:T.BufferGeometry=cube){
 const v=offset(p,0,x)
 dummy.rotation.set(grade,-p.a,tilt,'YXZ')
 put(g,c,new T.Vector3(v.x,v.y+y,-v.z),w,h,d,glow)
 }
 function tree(p:Sample,x:number){
 const h=5+rand()*4
 block(p,x,h/2-1,.44,h+2,.48,0x503731,.11*Math.sign(x))
 for(let i=0;i<11;i++){
 const a=i*2.4
 block(p,x+Math.cos(a)*2.8-Math.sign(x)*2,h+rand()*2.4,2.1+rand(),1+rand(),2.65,[0x15332e,0x26462d,0x727e3b,0x334b20][i%4],rand()*.4,false,rand()*.3,leaf)
 }
 }
 const hills=new T.Group()
 for(let layer=0;layer<3;layer++){
 const verts:number[]=[],idx:number[]=[]
 for(let i=0;i<=580;i++){
 const phi=i/580*Math.PI*2,r=590+layer*180
 const x=Math.cos(phi)*r,z=Math.sin(phi)*r
 const y=28+layer*54+(21+layer*17)*Math.sin(phi*8+layer*3)+17*Math.cos(21*phi+layer)+rand()*12
 verts.push(x,-180,z,x,y,z)
 const j=i*2
 if(i)idx.push(j-2,j-1,j,j-1,j+1,j)
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(idx)
 hills.add(new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,color:[0x685c72,0x946d78,0xba8582][layer]})))
 }
 scene.add(hills)
 const steel=0x364352, gold=0xffb531
 for(const [id,r] of Object.entries(city.roads)){
 const urban=['AB','GA','FG','HG'].includes(id)
 const wild=['CD','DE','EJ','CJ'].includes(id)
 for(let s=2,i=0;s<r.length;s+=4,i++){
 const p=at(r,s),grade=Math.atan((at(r,s+2).y-at(r,s-2).y)/4)
 const curve=angle(at(r,s+15).a-at(r,s-15).a)
 const covered=tunnel(p)>.02
 block(p,0,-.54,16.6,1.04,4.52,0x6e6867,0,false,grade)
 if(i%5===0)block(p,0,-p.y/2-1,5,p.y+1,2.6,0x877973)
 if(covered){
 block(p,0,7.3,18,1,4.6,0x56535b,0,false,grade)
 for(const k of [-1,1])block(p,4*k,6.77,.4,.08,3.4,0xffe8af,0,true,grade)
 }
 for(const k of [-1,1]){
 const x=k*HALF
 // Leave both mouths of a junction unobstructed.
 const clear=(d:number)=>{
 const v=offset(p,0,d*k)
 for(const n of [-1,0,1]){
 const a=city.nearest(offset(v,n*2))
 if(a.hit&&a.hit.id!==id&&a.error<HALF+2)return false
 }
 return true
 }
 if(!clear(8.5))continue
 block(p,x,.33,.32,.69,4.22,0x8f8984,0,false,grade)
 block(p,x,.72,.39,.089,4.26,steel,0,false,grade)
 block(p,x,.81,.16,.12,.32,i%3?0xf9ebc3:gold,0,true)
 if(covered){
 block(p,x+k*.6,3.1,1.04,8,4.45,0x73675d,0,false,grade)
 block(p,x,1.55,.15,.16,4.15,0xff9734,0,true,grade)
 continue
 }
 if(Math.abs(curve)>.093&&Math.sign(curve)===-k&&i%3===0){
 block(p,x,1.54,1.26,1.21,.11,0x14202c)
 for(const side of [-1,1])for(const sign of [-1,1]){
 const u=offset(p,side*.069) as Sample
 block(u,x,1.54+sign*.204,.681,.169,.034,gold,k*sign*.73,true)
 }
 }
 if(i%8===0&&clear(11)){
 block(p,x+.38*k,4,.14,8,.14,steel)
 block(p,x-k*1.16,7.97,3.22,.13,.2,steel)
 block(p,x-k*2.3,7.87,1.08,.11,.29,0xffe7ba,0,true)
 }
 if(k===1||wild||id==='GA'&&k===-1){
 if(!clear(14)||!clear(23))continue
 if(wild){
 const h=(k===1?12:1)+rand()*17
 block(p,k*(24+rand()*3),-8,14,h+7,10,[0x6c5751,0x896b5e,0x564d51][i%3],k*.14,false,rand()*.36,leaf)
 }
 if(i%4===1)tree(p,10.8*k)
 block(p,16*k,-.75,16,1.41,4.7,wild?0x70643f:0x957e6b,0,false,grade)
 if(urban&&i%6===0&&clear(33)){
 const h=11+Math.floor(rand()*9)*3
 block(p,30*k,h/2-3,16,h+6,21,[0xc38a6c,0xb6ac98,0x805a57,0x526071][i%4],0)
 block(p,30*k,h+.32,17,.7,22,0x473e41)
 for(let j=3;j<h;j+=3){
 block(p,21.94*k,j,.2,1.79,19,0x283e4f)
 for(let l=-2;l<=2;l++)if(rand()>.43)block(offset(p,l*3.8) as Sample,21.8*k,j,.13,1.53,2.78,rand()<.5?0xfac07a:0xffe5a1,0,true)
 }
 }
 }
 }
 }
 }
 const solid=new T.MeshStandardMaterial({roughness:.79}),lit=new T.MeshBasicMaterial()
 const cells:T.InstancedMesh[]=[]
 for(const {g,items,glow} of batches.values()){
 const mesh=new T.InstancedMesh(g,glow?lit:solid,items.length)
 items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,new T.Color(c))})
 mesh.castShadow=mesh.receiveShadow=!glow;mesh.computeBoundingSphere()
 scene.add(mesh);cells.push(mesh)
 }
 return (x:number,y:number,z:number,range:number)=>{
 hills.position.set(x,y,-z)
 for(const m of cells){
 const b=m.boundingSphere!
 m.visible=Math.hypot(x-b.center.x,z+b.center.z)<range+b.radius
 }
 }
}
