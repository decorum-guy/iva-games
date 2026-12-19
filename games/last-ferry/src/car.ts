import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {specs,wheel,type Car} from './race'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
const axles=[[1,-1],[1,1],[-1,-1],[-1,1]]
// Merge stationary parts by finish. Keep suspension, steering and rims independent.
function batch(root:T.Group){
 const buckets=new Map<T.Material,T.BufferGeometry[]>()
 for(const obj of [...root.children]){
 if(!(obj instanceof T.Mesh))continue
 obj.updateMatrix()
 const g=obj.geometry.index?obj.geometry.toNonIndexed():obj.geometry
 g.applyMatrix4(obj.matrix);g.deleteAttribute('uv')
 if(!buckets.has(obj.material))buckets.set(obj.material,[])
 buckets.get(obj.material)!.push(g)
 root.remove(obj)
 }
 for(const [m,list] of buckets){
 const mesh=new T.Mesh(mergeGeometries(list),m)
 mesh.castShadow=!m.transparent;mesh.receiveShadow=true
 root.add(mesh)
 }
}

const V=T.Vector3
// A short-wheelbase two-door fastback. Section stations are measured from the
// axle midpoint, positive aft. Build the wheel openings into the sill itself.
export function coupe(scene:T.Scene,model:number,color:number){
 const spec=specs[model],gt=model===2,muscle=model===1
 const group=new T.Group(),body=new T.Group()
 scene.add(group);group.add(body)
 const mat=(color:number,metalness=.12,roughness=.42)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
 const paint=mat(color,.46,.19),seal=mat(0x10151c),rubber=mat(0x17191c,.02,.89),chrome=mat(0xc2c9ce,.86,.2)
 const glass=mat(0x263849,.47,.12)
 glass.transparent=true;glass.opacity=.62
 const light=(color:number)=>new T.MeshBasicMaterial({color})
 const stop=light(0xff381c),led=light(0xffb47a),head=light(0xffefc2)
 function mesh(p:T.Object3D,geom:T.BufferGeometry,m:T.Material,x=0,y=0,z=0){
 const a=new T.Mesh(geom,m);a.position.set(x,y,z);p.add(a);a.castShadow=!m.transparent;a.receiveShadow=true;return a
 }
 function box(p:T.Object3D,m:T.Material,x:number,y:number,z:number,w:number,h:number,l:number,r=.012){
 return mesh(p,new RoundedBoxGeometry(w,h,l,1,r),m,x,y,z)
 }
 function strip(p:T.Object3D,m:T.Material,pts:number[][],radius=.012){
 const curve=new T.CatmullRomCurve3(pts.map(a=>new V(...a)))
 return mesh(p,new T.TubeGeometry(curve,Math.max(8,pts.length*2),radius,7),m)
 }
 function panels(rows:number[][][],m:T.Material){
 const pos=rows.flat(2),idx:number[]=[],n=rows[0].length
 for(let j=1;j<rows.length;j++)for(let i=1;i<n;i++){
 const a=(j-1)*n+i-1
 idx.push(a,a+1,a+n,a+n,a+1,a+n+1)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals()
 mesh(body,geo,m)
 }
 const rows:number[][][]=[]
 for(let i=0;i<=116;i++){
 const z=-2.1+4.2*i/116,d=Math.abs(Math.abs(z)-1.31)
 const w=.926+.058*Math.exp(-d*d*6)-.09*(z/2.1)**8
 const top=.87+.068*Math.sin((z+.25)*.93)-.117*(z/2.1)**8
 const sill=d<.407?.34+Math.sqrt(.408**2-d*d):z>1.69?.345:.175
 const edge=[[w-.04,sill,z],[w-.006,sill+.025,z],[w,Math.max(sill+.032,top-.14),z],[w-.012,top-.044,z],[w-.055,top,z],[w*.79,top+.026,z]]
 rows.push([...edge,[0,top+.04,z],...edge.slice().reverse().map(([x,y,l])=>[-x,y,l])])
 }
 panels(rows,paint)
 box(body,seal,0,.232,0,1.52,.22,3.77,.06)
 box(body,paint,0,.48,-1.99,1.77,.43,.25,.08)
 box(body,seal,0,.44,-2.102,1.3,.2,.035)
 box(body,seal,0,.195,-1.99,1.84,.08,.27)
 box(body,paint,0,.565,1.94,1.837,.486,.33,.088)
 box(body,seal,0,.402,1.96,1.78,.117,.335,.069)
 box(body,seal,0,.673,2.068,1.77,.252,.123,.055)
 box(body,paint,0,.913,1.982,1.83,.067,.18,.032).rotation.x=-.14
 box(body,chrome,0,.47,2.114,.49,.122,.022)
 box(body,seal,0,.47,2.128,.44,.085,.01)
 for(let i=-2;i<=2;i++)box(body,chrome,i*.065,.47,2.134,.038,.048,.005)
 for(let i=-3;i<=3;i++)box(body,seal,i*.14,.281,2.094,.027,.101,.14)
 for(let i=-2;i<=2;i++)box(body,chrome,0,.425+i*.032,-2.125,1.28,.008,.018)
 // Framed wraparound glass, polished roof rails and the rear hatch.
 const roof=gt?[[-1.33,.82,.8],[-.6,1.26,.65],[-.28,1.31,.64],[.32,1.30,.626],[.54,1.276,.64],[1.52,.96,.76]]:
 muscle?[[-.98,.835,.84],[-.37,1.34,.73],[-.21,1.39,.71],[.69,1.39,.72],[.81,1.356,.74],[1.39,.93,.852]]:[ [-1.17,.816,.839],[-.49,1.31,.692],[-.34,1.36,.67],[.56,1.377,.696],[.72,1.349,.71],[1.69,.942,.855]]
 const roofRows=roof.map(([z,h,w])=>[[-w,h-.036,z],[-w*.84,h,z],[0,h+.038,z],[w*.84,h,z],[w,h-.036,z]])
 panels(roofRows.slice(0,2),glass);panels(roofRows.slice(1,5),paint);panels(roofRows.slice(4),glass)
 for(const side of [-1,1]){
 const x=(v:number)=>v*side
 const rail=roof.map(([z,h,w])=>[x(w),h-.036,z])
 strip(body,seal,rail,.033)
 strip(body,paint,rail.map(([a,b,c])=>[a,b+.023,c]),.024)
 panels([rail,roof.map(([z])=>[x(.854),.84+.042*z,z])],glass)
 strip(body,seal,[[x(.681),1.33,.24],[x(.863),.871,.32]],.044)
 strip(body,paint,[[x(.715),1.303,.78],[x(.854),.926,1.36]],.085)
 strip(body,chrome,[[x(.864),.805,-1.15],[x(.875),.88,.37],[x(.857),.939,1.65]])
 strip(body,seal,[[x(.943),.813,-.776],[x(.93),.376,-.767],[x(.923),.244,-.59],[x(.925),.249,.58],[x(.94),.85,.696]],.006)
 box(body,seal,x(.934),.239,0,.07,.094,1.78)
 box(body,chrome,x(.941),.795,.43,.038,.035,.206)
 box(body,seal,x(.924),.935,-.73,.22,.044,.09)
 box(body,paint,x(1.057),.971,-.765,.23,.134,.173,.06)
 box(body,chrome,x(1.057),.976,-.68,.178,.092,.014)
 box(body,seal,x(.388),.948,.187,.43,.61,.18,.09).rotation.x=.21
 box(body,seal,x(.388),1.21,.25,.283,.155,.148,.064)
 box(body,head,x(.684),.64,-2.082,.345,.091,.061)
 box(body,led,x(.69),.578,-2.085,.293,.022,.031)
 for(const center of [-1.31,1.31]){
 const pts=Array.from({length:23},(_,i)=>[x(.971),.34+.41*Math.sin(Math.PI*i/22),center+.41*Math.cos(Math.PI*i/22)])
 strip(body,seal,pts,.023)
 strip(body,paint,pts.map(([a,b,c])=>[a,b+.024,c]),.018)
 }
 if(gt){
 box(body,stop,x(.54),.69,2.142,.69,.065,.032)
 box(body,led,x(.54),.704,2.16,.674,.014,.012)
 for(let i=0;i<4;i++)box(body,seal,x(.68),1.211-i*.063,.823+i*.15,.14,.04,.185).rotation.x=.45
 box(body,seal,x(.60),1.007,1.86,.038,.265,.118)
 box(body,paint,x(.45),1.144,1.89,.911,.046,.235).rotation.x=-.1
 box(body,seal,x(.91),1.155,1.89,.021,.105,.276)
 box(body,seal,x(.872),.475,.45,.16,.294,.47,.04)
 }else if(muscle){
 for(let i=0;i<3;i++){
 box(body,stop,x(.505+i*.135),.67,2.145,.094,.185,.036,.021)
 box(body,led,x(.505+i*.135),.678,2.165,.023,.137,.01)
 }
 box(body,seal,x(.22),.93,-1.34,.31,.076,.64,.036)
 box(body,seal,x(.23),1.428,.24,.245,.024,.92)
 }else for(const cx of [.474,.734]){
 const x0=x(cx)
 for(const [radius,len,z,m] of [[.113,.056,2.121,chrome],[.101,.056,2.13,seal],[.088,.029,2.155,stop],[.055,.033,2.16,seal]] as const){
 mesh(body,new T.CylinderGeometry(radius,radius,len,32),m,x0,.677,z).rotation.x=Math.PI/2
 }
 mesh(body,new T.TorusGeometry(.079,.009,8,40),led,x0,.677,2.176)
 }
 mesh(body,new T.CylinderGeometry(.077,.077,.255,24),chrome,x(.61),.349,2.042).rotation.x=Math.PI/2
 mesh(body,new T.CircleGeometry(.061,24),seal,x(.61),.349,2.171)
 }
 box(body,stop,0,.675,2.145,.641,.022,.018)
 box(body,stop,0,roof[4][1]-.008,roof[4][0]+.07,.61,.021,.018)
 if(!gt&&!muscle)for(let i=0;i<6;i++)strip(body,seal,[[-.71,1.3-i*.054,.82+i*.13],[0,1.372-i*.056,.82+i*.13],[.71,1.3-i*.054,.82+i*.13]],.0035)
 box(body,chrome,0,.8,2.117,.211,.011,.021)
 for(const sign of [-1,1]){
 strip(body,seal,[[sign*.894,.78,1.92],[sign*.874,.782,1.85],[sign*.852,.82,1.68]],.009)
 box(body,seal,sign*.62,.866,1.958,.14,.075,.092)
 }
 const wheels=axles.map(([,d])=>{
 const carrier=new T.Group(),rim=new T.Group()
 group.add(carrier);carrier.add(rim)
 const side=Math.sign(d)
 mesh(rim,new T.CylinderGeometry(.339,.339,.25,48),rubber).rotation.z=Math.PI/2
 for(const r of [.311,.287,.243]){
 mesh(rim,new T.TorusGeometry(r,.009,6,48),r===.243?chrome:rubber,side*.129).rotation.y=Math.PI/2
 }
 mesh(rim,new T.CylinderGeometry(.194,.194,.02,32),seal,side*.13).rotation.z=Math.PI/2
 const spokes=[8,5,12][model]
 for(let i=0;i<spokes;i++){
 const a=i*Math.PI*2/spokes
 box(rim,chrome,side*.142,.128*Math.cos(a),.128*Math.sin(a),.024,.224,muscle?.062:.029).rotation.x=a
 }
 mesh(rim,new T.CylinderGeometry(.07,.07,.055,24),chrome,side*.15).rotation.z=Math.PI/2
 batch(rim);return {carrier,rim}
 })
 mesh(body,new T.TorusGeometry(.157,.021,6,28),seal,-.39,1.018,-.37).rotation.x=-.33
 box(body,seal,0,.909,-.58,1.52,.15,.43,.05)
 if(muscle)paint.roughness=.27
 batch(body)
 body.scale.set(spec.width/1.96,gt?.94:1,spec.length/4.22)
 const low=new T.Group()
 const shell=box(low,paint,0,.538,0,spec.width,.61,spec.length,.15)
 shell.castShadow=false
 box(low,seal,0,1,.12,spec.width*.83,.56,spec.length*.57,.18)
 box(low,stop,0,.692,spec.length*.5,1.55,.09,.08)
 group.add(low)
 return {group,update(q:Car,distance=0){
 group.position.set(q.x,q.y,-q.z);group.rotation.y=-q.a
 low.visible=distance>62
 body.visible=!low.visible
 stop.color.set(q.brake?0xff1910:0xb30e08);led.color.set(q.brake?0xfff5d5:0xff6b35)
 const levels=wheels.map(({carrier,rim},i)=>{
 carrier.visible=body.visible
 const w=wheel(q,i),h=w.y-q.y
 carrier.position.set(w.d,h+.339,-w.l)
 carrier.rotation.y=i<2?-.31*q.steer:0
 rim.rotation.x=-q.spin
 return h
 })
 body.position.y=levels.reduce((a,b)=>a+b,0)/4
 body.rotation.x=(levels[0]+levels[1]-levels[2]-levels[3])/(2*spec.base)+q.pitch
 body.rotation.z=(levels[1]+levels[3]-levels[0]-levels[2])/(1.632*spec.width)+q.roll
 low.rotation.copy(body.rotation)
 }}
}
