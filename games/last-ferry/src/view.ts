import * as T from 'three'
import {point,frame,clamp,mix,tunnel,middle,wheel,axles,type State} from './race'
import {coupe} from './car'
import {port} from './port'
import {surface} from './surface'

export function view(canvas:HTMLCanvasElement){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1,.12,1450)
 const test=import.meta.env.DEV?new URLSearchParams(location.search):new URLSearchParams()
 const art=!test.has('flat'),hard=test.has('rigid')
 scene.background=new T.Color(0xffd49c)
 scene.fog=new T.FogExp2(art?0xf5c8ac:0xbad2df,.00182)
 const sun=new T.DirectionalLight(art?0xffd191:0xffffff,art?3.52:1.75)
 const fill=new T.HemisphereLight(art?0xd3e5ff:0xffffff,0x95849a,art?1.19:1.72)
 scene.add(sun,sun.target,fill)
 const bounce=new T.DirectionalLight(0xffdaca,.64)
 bounce.position.set(-3,5,6);scene.add(bounce)
 renderer.shadowMap.enabled=art;renderer.shadowMap.type=T.PCFShadowMap
 sun.castShadow=art;sun.shadow.mapSize.set(2048,2048)
 Object.assign(sun.shadow.camera,{near:1,far:190,left:-40,right:40,top:40,bottom:-40})
 sun.shadow.normalBias=.024;sun.shadow.bias=-.00013
 const land=surface(scene),ship=port(scene),auto=coupe(scene)
 land.light.value=+art
 const env=new T.WebGLCubeRenderTarget(128,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
 const probe=new T.CubeCamera(.35,1400,env)
 scene.environment=env.texture
 scene.environmentIntensity=1.06
 // Join successive rear contact patches in world space, including during a slide.
 const rubber=new T.MeshBasicMaterial({color:0x16202a,transparent:true,opacity:.38,depthWrite:false,side:T.DoubleSide})
 const stripe=new T.BufferGeometry()
 const marks=new T.BufferAttribute(new Float32Array(120*6*3),3)
 stripe.setAttribute('position',marks)
 stripe.setDrawRange(0,0)
 const tracks=new T.Mesh(stripe,rubber)
 tracks.frustumCulled=false;scene.add(tracks)
 const previous=[new T.Vector3(),new T.Vector3(),new T.Vector3(),new T.Vector3()]
 const contact=new T.Vector3()
 let previousS=-10,trackIndex=0
 const drops=new Float32Array(3*160),birth=new Float32Array(160).fill(-10)
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(drops,3))

 const circle=document.createElement('canvas')
 circle.width=circle.height=32
 const ctx=circle.getContext('2d')!
 const fade=ctx.createRadialGradient(16,16,1,16,16,16)
 fade.addColorStop(0,'#fff');fade.addColorStop(1,'#fff0')
 ctx.fillStyle=fade;ctx.fillRect(0,0,32,32)
 const softness=new T.CanvasTexture(circle)
 const spray=new T.Points(geo,new T.PointsMaterial({color:0xd0e9f3,size:.117,map:softness,transparent:true,opacity:.58,depthWrite:false}))
 spray.frustumCulled=false;scene.add(spray)
 let heading=0,scale=1,slow=0,fast=0,frames=0,probeAt=-100,trail=0
 return {draw(q:State,dt:number,reduced:boolean,exit:number){
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(!w||!h)return
 if(q.t>0&&!q.result&&dt>0){
 if(dt>.026){slow+=dt;fast=0}else{slow=Math.max(0,slow-dt*.5);fast+=dt}
 if(slow>1.3){if(land.quality.value)land.quality.value=0;else scale=Math.max(.65,scale-.12);slow=0}
 if(fast>3){if(scale<1)scale=Math.min(1,scale+.12);else land.quality.value=1;fast=0}
 }
 const dpr=Math.min(devicePixelRatio,Math.sqrt(3600000/(w*h)))*scale
 if(canvas.width!==Math.floor(w*dpr)||canvas.height!==Math.floor(h*dpr))renderer.setSize(w*dpr,h*dpr,false)
 const narrow=clamp((1.35-w/h)*1.18)
 camera.aspect=w/h
 camera.fov=50+narrow*23+(reduced?0:q.v*.115)
 camera.updateProjectionMatrix()
 const p=point(q.s,q.x),a=frame(q.s).yaw
 const dir=a+Math.atan2(q.side,Math.max(6,q.v))*.47
 heading=hard?a+q.yaw:q.t===0?a:mix(heading,dir,1-Math.exp(-dt*8))
 const range=7.08+narrow*1.16
 const shake=reduced?0:q.hit*.079*Math.sin(q.t*49)
 const rise=2.36+narrow*1.48
 const look=hard?heading:heading+(frame(q.s+19).yaw-a)*.37+Math.atan((middle(q.s+14,q.fork===1)-middle(q.s,q.fork===1))/14)*.21
 camera.position.set(p.x-range*Math.sin(heading),p.y+rise+shake,p.z+range*Math.cos(heading))
 camera.lookAt(p.x+9*Math.sin(look),p.y-1.35-narrow*2.28,p.z-9*Math.cos(look))
 auto.update(q);ship(q,exit)
 sun.target.position.set(p.x+14*Math.sin(a),p.y,p.z-14*Math.cos(a))
 sun.position.copy(sun.target.position).add(new T.Vector3(70,39,-51))
 fill.intensity=(art?1.54:1.72)-.52*tunnel(q.s)
 land.clock.value+=dt
 land.car.value.set(p.x,p.z,Math.cos(a+q.yaw),Math.sin(a+q.yaw))
 if(!q.t){birth.fill(-10);stripe.setDrawRange(0,0);trackIndex=0;previousS=-10}
 if(dt>0&&q.s-previousS>.38){
   for(let j=2;j<4;j++){
     const w=wheel(q.s,q.x,q.yaw,axles[j])
     const offset=(j-2)*2
     const first=trackIndex*6
     for(const side of [0,1]){
       const old=previous[offset+side]
       const d=side?.104:-.104
       contact.copy(point(w.s-d*Math.sin(q.yaw),w.x+d*Math.cos(q.yaw),.015))
       if(w.wet<.15||q.s-previousS>2)old.copy(contact)
       marks.setXYZ(first+side,old.x,old.y,old.z)
       marks.setXYZ(first+2+side,contact.x,contact.y,contact.z)
       old.copy(contact)
     }
     marks.copyAt(first+4,marks,first+2)
     marks.copyAt(first+5,marks,first+1)
     stripe.setDrawRange(0,Math.max(stripe.drawRange.count,first+6))
     trackIndex=(trackIndex+1)%120
   }
   marks.needsUpdate=true
   previousS=q.s
 }
 for(let j=0;j<4;j++)if(dt>0&&q.wet[j]>.15&&q.v>3&&!q.result){
 for(let k=0;k<4;k++){
 const i=trail++%160,side=j%2?1:-1
 const w=wheel(q.s,q.x,q.yaw,axles[j])
 const r=point(w.s,w.x+side*(.04+k*.078),.06)
 birth[i]=q.t;drops.set([r.x,r.y,r.z],i*3)
 }
 }
 for(let i=0;i<160;i++){
 const age=q.t-birth[i]
 if(age<0||age>.52)drops[i*3+1]=-10
 else drops[i*3+1]+=dt*(2.9*(i%7)/7-10*age)
 }
 geo.attributes.position.needsUpdate=true
 auto.group.visible=false
 renderer.shadowMap.autoUpdate=false
 if(Math.abs(q.s-probeAt)>38||!frames){
 probeAt=q.s;probe.position.set(p.x,p.y+1.78,p.z)
 scene.environment=null;probe.update(renderer,scene);scene.environment=env.texture
 }
 land.reflect(renderer,camera,p.y)
 auto.group.visible=true;renderer.shadowMap.needsUpdate=true
 renderer.render(scene,camera)
 frames++
 },close(){
 const materials=new Set<T.Material>(),geometries=new Set<T.BufferGeometry>()
 scene.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Points){
 geometries.add(o.geometry);for(const m of [o.material].flat())materials.add(m)
 if(o instanceof T.InstancedMesh)o.dispose()
 }})
 geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose())
 softness.dispose();sun.shadow.dispose();land.mirror.dispose();env.dispose();renderer.dispose()
 }}
}
