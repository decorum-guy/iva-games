import * as T from 'three'
import {frame,point,width,middle,rampAngle,type State,RAMP} from './race'

const vec=(s:number,x:number,h=0)=>new T.Vector3().copy(point(s,x,h))
const steel=0x364855, ivory=0xece5cb, orange=0xc74421, gold=0xffb531
export function port(scene:T.Scene){
 let seed=1979
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const cube=new T.BoxGeometry(),tube=new T.CylinderGeometry(1,1,1,9),leaf=new T.DodecahedronGeometry(1,0)
 const batches=new Map<string,{g:T.BufferGeometry,glow:boolean,items:[T.Matrix4,number][]}>()
 const dummy=new T.Object3D()
 function put(g:T.BufferGeometry,c:number,p:T.Vector3,w:number,h:number,d:number,glow=false){
 const id=[g.id,glow,Math.floor(p.x/95),Math.floor(p.z/95)].join()
 let batch=batches.get(id)
 if(!batch)batches.set(id,batch={g,glow,items:[]})
 dummy.position.copy(p);dummy.scale.set(w,h,d);dummy.updateMatrix()
 batch.items.push([dummy.matrix.clone(),c])
 }
 function block(s:number,x:number,y:number,w:number,h:number,d:number,c:number,angle=0,glow=false,tilt=0){
 dummy.rotation.set(0,-frame(s).yaw-angle,tilt,'YXZ')
 put(cube,c,vec(s,x,y),w,h,d,glow)
 }
 function beam(a:T.Vector3,b:T.Vector3,r:number,c:number,rect=false){
 dummy.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize())
 put(rect?cube:tube,c,a.clone().lerp(b,.5),r,a.distanceTo(b),r)
 }
 function pine(s:number,x:number,h:number){
 const p=vec(s,x,-.6),q=vec(s,x-Math.sign(x)*2,h)
 beam(p,q,.29,0x473f3c)
 for(let i=0;i<8;i++){
 const phi=i*2.4
 const v=q.clone().add(new T.Vector3(Math.cos(phi)*3.6,rand()*2.8-1.8,Math.sin(phi)*3.3))
 beam(p.clone().lerp(q,.57),v,.118,0x403737)
 for(let j=0;j<7;j++){
 const at=v.clone().add(new T.Vector3(rand()*4-2,rand()*2.1,rand()*4-2))
 dummy.rotation.set(rand()*.5,rand()*6,rand()*.4)
 put(leaf,[0x15403a,0x294d39,0x587137,0x234633][(i+j)%4],at,1.5+rand(),.6+rand()*1.12,1.9)
 }
 }
 }
 // Hills in receding layers. A ragged skyline and individual harbour lights.
 for(let layer=0;layer<3;layer++){
 const verts:number[]=[],idx:number[]=[]
 for(let i=0;i<=460;i++){
 const phi=i/460*Math.PI*2,r=550+layer*150
 const x=205+Math.cos(phi)*r,z=-185+Math.sin(phi)*r
 const y=24+layer*42+(16+layer*12)*Math.sin(phi*8+layer*3)+11*Math.cos(21*phi+layer)+rand()*10
 verts.push(x,-15,z,x,y,z)
 const j=i*2
 if(i)idx.push(j-2,j-1,j,j-1,j+1,j)
 if(!layer){
 for(let k=0;k<3;k++){
 const a=phi+rand()*.014,rx=205+Math.cos(a)*(r-44),rz=-185+Math.sin(a)*(r-44)
 const h=rand()*17+4
 dummy.rotation.set(0,-a,0)
 put(cube,0x62637a,new T.Vector3(rx,h/2,rz),6,h,6)
 if(rand()>.21)put(cube,0xffca76,new T.Vector3(rx-3.01*Math.cos(a),h-2,rz-3.01*Math.sin(a)),.12,1.15,3.9,true)
 }
 }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setIndex(idx)
 scene.add(new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,color:[0x495166,0x735c76,0xa67880][layer]})))
 }
 for(let s=-4;s<1100;s+=2){
 const w=width(s)
 for(const side of [-1,1]){
 const edge=(t:number)=>middle(t,side>0)+side*width(t)
 const x=edge(s),a=vec(s,x,.65),b=vec(s+2,edge(s+2),.65)
 const quay=s<215||s>780
 const rope=(s>15&&s<175||s>808&&s<971)&&side<0
 if(rope){
 const mid=a.clone().lerp(b,.5);mid.y-=.19
 beam(a,mid,.038,0x90694d);beam(mid,b,.038,0x90694d)
 }else{
 for(const dy of [.02,.35])beam(a.clone().add(new T.Vector3(0,-dy,0)),b.clone().add(new T.Vector3(0,-dy,0)),.12,quay?0x78848d:0xb7b5a9,true)
 }
 block(s,x,.44,.16,.97,.16,steel)
 if(s%6===0)block(s,x,.953,.16,.11,.16,gold,0,true)
 if(s%12===0&&quay){
 block(s,x+side*.41,.19,.62,.42,.58,steel)
 block(s,x+side*.41,.45,.82,.13,.5,0x202b31)
 }
 if(s%28===0&&!(s>=538&&s<=656)&&s<1090){
 const foot=vec(s,x+side*.51),top=foot.clone();top.y+=7.65
 beam(foot,top,.099,steel)
 beam(top,vec(s,x-side*1.4,8.21),.077,steel)
 block(s,x-side*1.46,8.18,1.07,.15,.38,steel)
 block(s,x-side*1.46,8.08,.98,.07,.33,0xffdc82,0,true)
 }
 if((s>=60&&s<=180&&side===-1||s>=500&&s<=772&&side===1)&&s%12===0){
 const angle=side*.54
 beam(vec(s,x,.62),vec(s,x+side*.52,1.33),.049,steel)
 block(s,x+side*.52,1.48,1.52,1.25,.1,0x152532,angle)
 for(const dy of [-1,1])block(s,x+side*.52,1.48+dy*.22,.86,.213,.14,0xffc446,angle,true,dy*side*.63)
 }
 if(s%10===0&&(s<=69&&side>0||s>34&&s<63&&side<0||s>475&&s<752&&side>0)){
 block(s,x+side*7,-5,13,9.94,15,0x4b5a34)
 pine(s,x+side*(3.8+rand()*2.8),7+rand()*4)
 for(let j=0;j<36;j++){
 const v=vec(s+rand()*10-5,x+side*(.55+rand()*10.6),.09)
 dummy.rotation.set(rand(),rand(),rand())
 put(leaf,j%3?0x426442:0x94a24b,v,.35+rand(),.2+rand()*.65,.73)
 }
 }
 if(s>=258&&s<=442){
 const inside=middle(s,side>0)-side*7
 block(s,inside,.32,.26,.69,2.56,(s%4===0)?orange:ivory)
 }
 }
 }
 // Curved gallery with open bays facing the water.
 for(let s=552;s<644;s+=4){
 block(s,0,7,17,.54,5.1,0x556372)
 block(s,7.62,3.23,.97,7,5.1,0x52606a)
 block(s,-7.32,3.35,.64,6.78,.67,0x6f7879)
 block(s,0,6.55,15,.42,.48,steel)
 block(s,4,6.3,2.23,.09,.34,0xffcd79,0,true)
 block(s,7.05,1.7,.12,.49,4.45,orange)
 }
 // Corrugated customs shed, clerestory windows, truss roof and loading doors.
 for(let i=0;i<2;i++){
 const s=326+48*i,x=15
 block(s,x,6,30,13,48,0x875143)
 for(const sign of [-1,1]){
 block(s,x+sign*7.7,14,16,.52,49,steel,0,false,-sign*.208)
 for(let j=-23;j<=23;j++){
 block(s+j,x+sign*15.1,6,.23,13,.13,0xa26049)
 if(j%3===0)block(s+j,x+sign*15.25,10,.1,2,2.69,0xffbd63,0,true)
 }
 }
 }
 for(let i=0;i<3;i++){
 block(301.8,5+i*10,3.77,8,7.5,.3,steel)
 for(let j=1;j<12;j++)block(301.56,5+i*10,j*.61,8,.038,.1,0x69717b)
 block(301.36,5+i*10,8.22,6,.15,.29,0xffd16c,0,true)
 }
 for(let s=800;s<967;s+=38){
 const x=16
 block(s,x,-2.36,16,4.52,40,0x727682)
 for(let i=0;i<5;i++){
 const h=2+Math.floor(rand()*3)
 for(let j=0;j<h;j++){
 const color=[0xa34630,0x2b6277,0xcc802d,0x607360][Math.floor(rand()*4)]
 block(s-14+7*i,x,j*2.7+1.34,11.8,2.66,6.41,color)
 for(let k=-3;k<=3;k++)block(s-14+7*i+k*.76,x-5.93,j*2.7+1.34,.12,2.56,.092,0x4b4950)
 }
 }
 if(s%76===40){
 const end=vec(s,-9,35)
 beam(vec(s,17),vec(s,17,29),1.6,orange,true)
 beam(vec(s,18,21),end,1.26,gold,true)
 beam(vec(s,17,29),end,.13,steel)
 beam(end,vec(s,-9,18),.08,steel)
 }
 }
 const ramp=new T.Group()
 const pivot=vec(RAMP+12,0)
 // The vessel extends away from the quay along the final tangent.
 for(const sign of [-1,1]){
 block(1138,sign*11.3,3.3,12,11.8,52,ivory)
 block(1138,sign*11.32,1.42,12.11,2.73,52.1,0x1c465a)
 block(1138,sign*11.32,3.07,12.13,.47,52.2,orange)
 for(let i=0;i<13;i++){
 block(1114+i*3.81,sign*17.33,6.1,.16,1.41,2.91,0xffcc75,0,true)
 block(1114+i*3.81,sign*15.26,12,.17,1.71,2.93,0xffd487,0,true)
 }
 block(1112,sign*5.02,4.42,.76,9,.84,steel)
 block(1111.56,sign*5.04,7.44,.51,.97,.42,orange)
 block(1111.54,sign*4.99,8.76,.66,.56,.33,gold,0,true)
 block(1143,sign*9.67,19,4.9,10.3,5.63,orange)
 block(1143,sign*9.67,24.25,5.22,2.14,5.92,steel)
 block(1136,sign*16.25,10.21,1.16,.51,49,ivory)
 for(let j=0;j<4;j++){
 block(1111.95,sign*(7.14+j*2.49),6.46,1.9,1.27,.14,0xffd172,0,true)
 block(1111.85,sign*(7.14+j*2.49),4.34,1.9,.63,.14,steel)
 }
 for(let j=0;j<19;j++){
 block(1113+j*2.69,sign*17.6,9.69,.065,1.08,.072,ivory)
 block(1113+j*2.69,sign*17.6,10.16,.083,.095,2.7,ivory)
 if(j%3===0)block(1113+j*2.69,sign*17.55,2.24,.49,3.52,.59,steel)
 }
 for(let j=0;j<10;j++)block(1115+j*4,sign*5.22,4.1,.11,2.78,.27,0xffd68a,0,true)
 }
 for(let s=1113;s<1140;s+=3){
 for(const side of [-1,1]){
 block(s,side*4.12,.036,.121,.032,2.14,gold)
 block(s,side*4.9,.22,.24,.45,2.9,orange)
 }
 }
 block(1137,0,-.41,34,.83,50,steel)
 block(1137,0,10.82,30.4,4.36,49,ivory)
 block(1132,0,14.19,23,3.1,29,ivory)
 block(1133,0,16,25,.46,32,ivory)
 block(1130,0,19.93,.32,8.3,.32,steel)
 block(1130,0,23,7,.32,.44,ivory)
 for(let j=-6;j<=6;j++){
 block(1112.45,j*2.2,11,1.92,1.51,.22,0xffcb79,0,true)
 block(1117.47,j*1.71,14.35,1.41,1.71,.21,0x29495a)
 }
 block(1142,0,4,11,8,1,0x243341)
 for(let j=0;j<6;j++)block(1114+j*4,0,8.55,6,.13,.56,0xffe6a6,0,true)
 const lamp=new T.MeshBasicMaterial({color:0x7affab})
 const cableMat=new T.MeshStandardMaterial({color:steel})
 const cables:T.Mesh[]=[]
 for(const sign of [-1,1]){
 const l=new T.Mesh(new T.SphereGeometry(.41),lamp);l.position.copy(vec(1111,sign*4.91,6.65));scene.add(l)
 const cable=new T.Mesh(tube,cableMat);cables.push(cable);scene.add(cable)
 }
 ramp.position.copy(pivot)
 scene.add(ramp)
 const plate=new T.Mesh(cube,new T.MeshStandardMaterial({color:0x545e63,metalness:.42,roughness:.44}))
 plate.scale.set(12,.31,7.8);plate.position.set(6,-.155,0);ramp.add(plate)
 const rib=new T.MeshStandardMaterial({color:0x9c9d93})
 for(let j=0;j<40;j++){
 const m=new T.Mesh(cube,rib);m.position.set(.14+j*.3,.006,0);m.scale.set(.064,.025,7.77);ramp.add(m)
 }
 for(const sign of [-1,1]){
 const edge=new T.Mesh(cube,new T.MeshStandardMaterial({color:gold}))
 edge.position.set(6,.11,sign*3.91);edge.scale.set(12,.22,.14);ramp.add(edge)
 }
 const basic=new T.MeshBasicMaterial(),diffuse=new T.MeshStandardMaterial({roughness:.8})
 for(const {g,glow,items} of batches.values()){
 const batch=new T.InstancedMesh(g,glow?basic:diffuse,items.length)
 items.forEach(([matrix,color],i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,new T.Color(color))})
 batch.castShadow=batch.receiveShadow=!glow;scene.add(batch)
 }
 return (q:State,exit:number)=>{
 const close=rampAngle(q,exit)
 ramp.rotation.z=-Math.atan(.32/12)+close*1.27
 lamp.color.set(q.result<0?0xff2710:q.warning&&Math.sin(q.t*12)>0?gold:0x74ff98)
 cables.forEach((c,i)=>{
 const sign=i?1:-1
 const a=vec(1112,sign*5,8.2)
 const b=ramp.localToWorld(new T.Vector3(11,.18,-sign*3.91))
 c.position.lerpVectors(a,b,.5);c.scale.set(.059,a.distanceTo(b),.059)
 c.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.sub(a).normalize())
 })
 }
}
