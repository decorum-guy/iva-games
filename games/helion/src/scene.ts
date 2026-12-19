import * as T from 'three'
import {equipment} from './hardware'
import {skySurface} from './sky'
import {colours,control,flow,light,type State} from './engine'

export type View='title'|'close'|'map'
export type CameraInput={state:State;focus:number;view:View}
export const bearing=(i:number)=>(i+6)%6*Math.PI/3
export function position(i:number){const a=bearing(i),r=i<6?.416:.233;return {x:.5+Math.sin(a)*r,y:.5-Math.cos(a)*r} }
export function aimPoint(aim:number,wide:boolean){return wide?{x:.368-.04*Math.abs(aim),y:.5+aim*.27}:{x:.5+aim*.32,y:.31-.084*Math.abs(aim)}}
export function shot(w:number,h:number,view:View){
 const wide=w/h>1.3, aspect=w/h, unit=Math.min(aspect,1)
 if(view==='map')return {x:.5,y:.5,r:0,sx:.5,sy:.5,sr:.106*unit}
 if(view==='close')return wide?{x:.70,y:.49,r:Math.min(.405,.235*aspect),sx:.014,sy:.5,sr:.245*aspect}:{x:.5,y:.658,r:Math.min(.305,.4*aspect),sx:.5,sy:-.125,sr:.307}
 return aspect>1?{x:.737,y:.5,r:Math.min(.414,.289*aspect),sx:.51,sy:.22,sr:.345}:{x:.57,y:.247,r:Math.min(.23,.411*aspect),sx:.18,sy:.14,sr:.224}
}
export function createScene(canvas:HTMLCanvasElement,current:()=>CameraInput){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.28
 const sky=skySurface(),scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,.5,-.5,.1,10)
 camera.position.set(0,0,3)
 const star=new T.DirectionalLight(0xffe4ad,4.7);star.position.set(-2,1.3,1.7)
 const fill=new T.DirectionalLight(0x87c9ff,2.4);fill.position.set(.66,-1,-1.3)
 const ambient=new T.HemisphereLight(0xffeacc,0x598ac7,1.15)
 const glint=new T.PointLight(0xffca66,.33);glint.position.set(.2,.6,.35)
 scene.add(sky.mesh,ambient,star,fill,glint)
 const gear=equipment()
 const hero=gear.craft(true)
 scene.add(hero.root)
 const map=Array.from({length:12},()=>{
 const ship=gear.craft(false)
 scene.add(ship.root)
 return ship
 })
 const ornaments=Array.from({length:4},()=>{const ship=gear.craft(false);scene.add(ship.root);return ship})
 let w=0,h=0,last=0,frame=0,dark=0,azimuth=0
 const observer=new ResizeObserver(()=>{w=0});observer.observe(canvas)
 const animate=(ms:number)=>{
 frame=requestAnimationFrame(animate)
 if(document.hidden||ms-last<1000/55)return
 const dt=Math.max(.001,Math.min(.12,(ms-last)/1000));last=ms
 if(!w){
 w=canvas.clientWidth;h=canvas.clientHeight;if(!w||!h){w=0;return}
 renderer.setPixelRatio(Math.min(2,window.devicePixelRatio,Math.sqrt(2350000/(w*h))))
 renderer.setSize(w,h,false);camera.left=-w/(2*h);camera.right=w/(2*h);camera.updateProjectionMatrix()
 }
 const {view,state,focus}=current(),s=state.sites[focus],t=ms*.001
 const {x,y,r,sx,sy,sr}=shot(w,h,view),ar=w/h
 const title=view==='title',grid=view==='map',sun=light(state)
 const p=flow(state,s)
 dark+=((!title&&sun.eclipse?1:0)-dark)*Math.min(1,dt*2.7)
 sky.uniforms.time.value=t;sky.uniforms.size.value.set(ar,1);sky.uniforms.eclipse.value=dark
 sky.uniforms.sun.value.set((sx-.5)*ar,.5-sy,sr)
 star.intensity=4.7*(1-dark*.84)*(p.shade&&!title&&!grid?.18:1)
 glint.intensity=.23*(1-dark*.8)
 glint.position.set((x-.5)*ar-.16+Math.sin(.36*t)*.33,.4+.06*Math.sin(t*.6),.33)
 hero.root.visible=!grid
 if(!grid){
 azimuth+=((title?-.1:s.aim*.48)-azimuth)*Math.min(1,dt*5.2)
 hero.root.position.set((x-.5)*ar,.5-y+.008*Math.sin(t*.61),0)
 hero.root.scale.setScalar(r)
 hero.root.rotation.set(.21+.125*Math.cos(t*.17),-.48+.123*Math.sin(t*.21)+azimuth*.6,Math.sin(.23*t)*.1+t*.035+azimuth,'YXZ')
 hero.pose(title||s.open,title?4:s.wings,s.heat,t,title?2:s.open?p.rate:0,colours[control(s)]||'#ffcb7a',dt)
 }
 map.forEach((ship,i)=>{
 const site=state.sites[i],v=position(i),show=grid&&site.owner>=0
 ship.root.visible=show;if(!show)return
 ship.root.scale.setScalar(.069*Math.min(ar,1))
 ship.root.position.set((v.x-.5)*Math.min(ar,1),(.5-v.y)*Math.min(ar,1),0)
 ship.root.rotation.set(.18,-.21,t*.08+site.aim*.32)
 ship.pose(site.open,site.wings,site.heat,t,site.open?flow(state,site).rate:0,colours[control(site)],dt)
 })
 ornaments.forEach((ship,i)=>{
 ship.root.visible=title;if(!title)return
 const a=i*1.65+t*.024
 ship.root.position.set((sx-.5)*ar+sr*1.43*Math.cos(a),.5-sy+sr*1.28*Math.sin(a),-.66)
 ship.root.scale.setScalar((i%2?.037:.077)*Math.min(ar,1))
 ship.root.rotation.set(.61,-.77,a+t*.11)
 ship.pose(true,3,0,t,.8,'#ffb451',dt)
 })
 renderer.render(scene,camera)
 }
 frame=requestAnimationFrame(animate)
 return ()=>{cancelAnimationFrame(frame);observer.disconnect();[...map,hero,...ornaments].forEach(m=>m.dispose());sky.dispose();gear.dispose();renderer.dispose()}
}
