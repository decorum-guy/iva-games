import * as T from 'three'
import {point,width,frame,middle,clamp,mix,type State} from './race'
export function view(canvas:HTMLCanvasElement){
 const renderer=new T.WebGLRenderer({canvas,antialias:true})
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1,.12,1400)
 scene.background=new T.Color(0xffd49c)
 const sun=new T.DirectionalLight(0xffdda0,2.3)
 sun.position.set(-60,40,10)
 scene.add(sun,new T.HemisphereLight(0xfffaff,0x9091bd,1.75))
 const cube=new T.BoxGeometry()
 function box(x:number,y:number,z:number,w:number,h:number,l:number,color:number){
 const m=new T.Mesh(cube,new T.MeshStandardMaterial({color}))
 m.scale.set(w,h,l);m.position.set(x,y,z);scene.add(m);return m
 }
 box(0,-1,0,1900,2,1900,0x467c91)
 for(let s=-10;s<1100;s+=2){
 for(const dry of [false,true]){
 if(dry&&(s<220||s>=480))continue
 const p=point(s,middle(s,dry))
 const angle=frame(s).yaw+Math.atan((middle(s+1,dry)-middle(s-1,dry))/2)
 box(p.x,p.y-.15,p.z,width(s)*2,.3,2.7,dry?0x666059:0x505060).rotation.y=-angle
 }
 }
 const ship=point(1129,0);box(ship.x,9,ship.z,50,18,35,0xfff8e9)
 const car=box(0,0,0,1.95,1.18,4.24,0xff4c16)
 let heading=0
 return {draw(q:State,dt:number){
 const w=canvas.clientWidth,h=canvas.clientHeight
 if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false)
 camera.aspect=w/h
 camera.fov=52+clamp(1.3-w/h)*24
 camera.updateProjectionMatrix()
 const p=point(q.s,q.x),a=frame(q.s).yaw
 car.position.set(p.x,p.y+.68,p.z);car.rotation.y=-a-q.yaw
 heading=mix(heading,a+q.yaw*.42,clamp(dt*9))
 camera.position.set(p.x-7*Math.sin(heading),p.y+3.2,p.z+7*Math.cos(heading))
 camera.lookAt(p.x+9*Math.sin(heading),p.y-.2,p.z-9*Math.cos(heading))
 renderer.render(scene,camera)
 },close(){renderer.dispose()}}
}
