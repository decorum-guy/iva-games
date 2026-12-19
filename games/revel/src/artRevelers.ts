import * as T from 'three';
import { Batch, rgb, tau } from './artFloats';
import { block, canvasTexture, rand } from './artCity';
import { X,Y,colors,tail, type State } from './engine';

function contact(){
  const map=canvasTexture(96,96,c=>{
    const f=c.createRadialGradient(48,48,0,48,48,48);
    f.addColorStop(0,'#10051ee6');f.addColorStop(.55,'#0e06177c');f.addColorStop(1,'#0e0a1300');c.fillStyle=f;c.fillRect(0,0,96,96);
  });
  return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
}
function stamp(scene:T.Scene,g:T.BufferGeometry,material:T.Material,max:number){
  const m=new T.InstancedMesh(g,material,max);
  m.count=0;m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(m);
  return m;
}
const {sin,cos}=Math;
const random=rand(481);
const variety=Array.from({length:2048},()=>random());
function leg(){
  const b=new Batch();b.box('#211835',0,-.28,0,.14,.56,.14);b.box('#1d0d24',.044,-.54,0,.255,.11,.14);return b.bake();
}
export type Shot='play'|'map'|'menu';
export function revelers(scene:T.Scene){
  const gold='#ffc56a';
  const face=new Batch();
  face.bead('#c87c52',0,1.42,0,.21,.232,.207,0,8);
  face.add(new T.CylinderGeometry(.194,.183,.29,8),'#291936',0,1.704,0);
  face.add(new T.CylinderGeometry(.269,.264,.04,8),'#2d1731',0,1.58,0);
  face.add(new T.CylinderGeometry(.207,.20,.053,8),gold,0,1.639,0);
  face.box(gold,.167,1.44,0,.1,.091,.35);
  face.box('#fff3bc',.223,1.44,.076,.013,.047,.061);face.box('#fff3bc',.223,1.44,-.076,.013,.047,.061);
  face.box(gold,0,1.16,0,.31,.06,.58);
  const clothes=new Batch();
  clothes.add(new T.CylinderGeometry(.208,.346,.73,8),'white',0,.86,0);
  clothes.bead('white',0,1.858,-.15,.058,.164,.073,.58,6);
  for(const s of [-1,1])clothes.box('white',0,1.015,.266*s,.158,.419,.148,.41);
  const clothMat=new T.MeshLambertMaterial({vertexColors:true});
  const crowd=stamp(scene,clothes.bake(),clothMat,2048);
  const heads=stamp(scene,face.bake(),clothMat,2048);
  const feet=stamp(scene,leg(),clothMat,4096);
  const shadows=stamp(scene,new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),contact(),2176);
  const ribbons=stamp(scene,new T.PlaneGeometry(.093,.235),new T.MeshBasicMaterial({side:T.DoubleSide}),1440);
  const lamps=stamp(scene,new T.OctahedronGeometry(.15),new T.MeshBasicMaterial(),512);
  const v=new T.Object3D(),palette=colors.map(rgb);
  const neutral=['#a53552','#174891','#51367d','#a56743','#d38547','#87245f','#25545e'].map(rgb);
  const flash=['#ffd761','#ffe7c0','#ff647b','#50ffff','#fff8ae'].map(c=>rgb(c).multiplyScalar(1.7));
  const instances=[crowd,heads,feet,shadows,lamps,ribbons];
  return {shadows,update(s:State,view:Shot,t:number,centerX:number,centerZ:number,radius:number,actor:T.Vector3[],strength:number[]){
    for(const mesh of instances)mesh.count=0;
    function put(mesh:T.InstancedMesh,col?:T.Color){
      if(mesh.count>=mesh.instanceMatrix.count)return;
      if(col)mesh.setColorAt(mesh.count,col);
      v.updateMatrix();mesh.setMatrixAt(mesh.count++,v.matrix);
    }
    function shade(x:number,z:number,width:number,depth:number,angle=0){
      v.position.set(x,.018,z);v.rotation.set(0,angle,0);v.scale.set(width,1,depth);put(shadows);
    }
    function fan(x:number,z:number,angle:number,id:number,k:number,moving:number){
      const size=.82+variety[k%2048]*.22,phase=t*10+variety[(k+320)%2048]*tau;
      const rise=size*(.05*Math.abs(sin(phase))*moving+.012*cos(phase*.37));
      const stride=.73*moving*sin(phase);
      const color=id<0?neutral[k%7]:palette[id];
      shade(x,z,1.06,.87);
      v.rotation.set(0,angle,0);v.scale.setScalar(size);
      v.position.set(x,rise,z);put(crowd,color);
      if(view==='map')return;
      put(heads);
      for(const side of [-1,1]){
        v.position.set(x+sin(angle)*.10*side,.60*size+rise,z+cos(angle)*.10*side);
        v.rotation.z=stride*side;
        put(feet);
      }
      if(id>=0&&k%3===0) {
        v.position.set(x+sin(angle)*.28,1.97*size+rise,z+cos(angle)*.28);
        v.scale.set(.77,1.72,.77);
        put(lamps,flash[k%2]);
      }
    }
    for(const a of s.sites){
      const cx=X(a.id)*block,cz=Y(a.id)*block;
      if(Math.hypot(cx-centerX,cz-centerZ)>radius+6)continue;
      for(let j=0;j<Math.min(32,a.fans);j++){
        const theta=(j%22)*tau/22+.33*a.id+.033*cos(t+.12*j);
        const r=(j<22?4.3:5.1)+variety[38*a.id+j]*.44;
        fan(cx+cos(theta)*r,cz+sin(theta)*r,Math.PI-theta,-1,38*a.id+j,.17);
      }
    }
    for(const p of s.players){
      const o=actor[p.id],pulse=strength[p.id];
      if(!o||Math.hypot(o.x-centerX,o.z-centerZ)>radius+block*2.7)continue;
      shade(o.x,o.z,10,7);
      const track=p.trail.slice(0,tail(p));
      let x=o.x,z=o.z;
      for(let j=0;j<tail(p);j++){
        const x1=track[j]?track[j][0]*block:x-2.7;
        const z1=track[j]?track[j][1]*block:z;
        const heading=Math.atan2(z1-z,x-x1);
        for(let l=0;l<Math.min(6,p.crowd-j*6);l++){
          const side=(l%3-1)*1.02+.075*sin(j+t);
          const f=l<3?.40:.92;
          fan(x+(x1-x)*f+sin(heading)*side,z+(z1-z)*f+cos(heading)*side,heading,p.id,j*6+l,.84);
        }
        x=x1;z=z1;
      }
      if(view==='map'||pulse<=0)continue;
      // Ballistic launch, followed by slow flutter as the paper falls.
      const count=view==='menu'?185:130;
      for(let j=0;j<count;j++){
        const q=variety[j+100]*tau,u=(t*.44+variety[j])%1,range=(2.8+variety[200+j]*5.6)*u;
        const h=3+u*(8+10*variety[j+110])-23*u*u;
        if(h<0)continue;
        v.position.set(o.x+cos(q)*range+.23*cos(t*4+j),h,o.z+sin(q)*range);
        v.scale.setScalar(pulse);v.rotation.set(t*9+j,t*6+q,9*q);put(ribbons,flash[j%5]);
      }
    }
    for(const mesh of instances){
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  }};
}
