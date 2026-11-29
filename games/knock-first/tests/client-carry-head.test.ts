import {CarryCloth} from '../src/client/carryCloth';
import {CarryHead} from '../src/client/carryHead';
import {expect,it} from 'vitest';
import * as THREE from 'three';
import {createOwnJacket,createOwnTrouser} from '../src/client/ownBody';

it('the actual carry collar remains below the head without exposing an open neck rim throughout free look',()=>{
 const mesh=createOwnJacket(new THREE.MeshStandardMaterial()),p=mesh.geometry.morphAttributes.position![1];
 let top=-Infinity;for(let i=0;i<p.count;i++)top=Math.max(top,p.getY(i));
 for(const fov of [52,65,74])for(const yaw of [0,-.6,.6,-Math.PI/2,Math.PI/2,Math.PI])for(const pitch of [-.66,-1.34])for(const lowering of [0,.30225]){
  const camera=new THREE.PerspectiveCamera(fov,1512/761,.04,110);camera.position.set(-Math.sin(yaw)*.1,1.58-lowering,-Math.cos(yaw)*.1);camera.rotation.set(pitch,yaw,0,'YXZ');camera.updateMatrixWorld();
  for(let i=0;i<p.count;i++)if(Math.abs(p.getY(i)-top)<1e-5){
   const world=new THREE.Vector3(p.getX(i),p.getY(i)-lowering,p.getZ(i));const projected=world.project(camera);
   expect(Math.abs(projected.x)>1||Math.abs(projected.y)>1||projected.z>1,`rim yaw${yaw} pitch${pitch} fov${fov}`).toBe(true);
  }
 }
});

it('carry eye orbit stays inside the capsule and smoothly restores the unchanged free camera',()=>{
 const head=new CarryHead();head.update(false,0,2,1/60);expect(head.offset.length()).toBe(0);expect(head.lowering).toBe(0);
 let previous=0;
 for(let i=0;i<120;i++){head.update(true,.30225,i/10,1/60);expect(head.offset.length()).toBeLessThanOrEqual(.10000001);expect(head.lowering).toBeGreaterThanOrEqual(previous);expect(head.lowering-previous).toBeLessThan(.064);previous=head.lowering;}
 expect(head.lowering).toBeCloseTo(.30225,6);
 for(let i=0;i<120;i++){head.update(false,0,i/10,1/60);expect(head.lowering).toBeLessThanOrEqual(previous);expect(previous-head.lowering).toBeLessThan(.064);previous=head.lowering;}
 expect(head.offset.length()).toBe(0);expect(head.lowering).toBe(0);
});

it('carry cloth cross-sections remain finite when a shoulder tangent aligns with X or Y',()=>{
 for(const axis of [new THREE.Vector3(1,0,0),new THREE.Vector3(0,1,0)]){
  const rig=new THREE.Group(),cloth=new CarryCloth(new THREE.MeshStandardMaterial());
  for(const side of ['left','right'])for(const [i,name]of ['jacket_seam','upper_arm','forearm','hand'].entries()){
   const bone=new THREE.Object3D();bone.name=`${side}_${name}`;bone.position.copy(axis).multiplyScalar(i*.15);rig.add(bone);
  }
  cloth.update(rig);
  for(const sleeve of cloth.root.children){
   const p=(sleeve as THREE.Mesh).geometry.attributes.position;
   for(let row=0;row<=40;row++){
    const a=new THREE.Vector3().fromBufferAttribute(p,row*25),b=new THREE.Vector3().fromBufferAttribute(p,row*25+12);
    expect(a.distanceTo(b)).toBeGreaterThan(.04);
    if(row===40)expect(a.distanceTo(b)).toBeLessThan(.052);
    expect(a.toArray().every(Number.isFinite)).toBe(true);
    const end=new THREE.Vector3().fromBufferAttribute(p,row*25+24);expect(a.distanceTo(end)).toBeLessThan(1e-6);
    const n=(sleeve as THREE.Mesh).geometry.attributes.normal;
    expect(new THREE.Vector3().fromBufferAttribute(n,row*25).distanceTo(new THREE.Vector3().fromBufferAttribute(n,row*25+24))).toBeLessThan(1e-6);
   }
  }
 }
});

it('trouser waistband sits inside the jacket instead of protruding as open spikes',()=>{
 const trouser=createOwnTrouser(new THREE.MeshStandardMaterial()),p=trouser.geometry.attributes.position;
 for(let i=0;i<p.count;i++)if(p.getY(i)>.47)expect(Math.abs(p.getX(i))+.12).toBeLessThan(.18);
});

it('entry and ramp changes keep the rendered neck below the eye at every transitional frame',()=>{
 const mesh=createOwnJacket(new THREE.MeshStandardMaterial()),targets=mesh.geometry.morphAttributes.position!,base=mesh.geometry.attributes.position;
 for(const yaw of [0,Math.PI/2,Math.PI])for(const fov of [65,74]){
  const head=new CarryHead();
  for(let frame=0;frame<60;frame++){
   head.update(true,frame<30?.30225:.30225+(frame-30)*.002,yaw,1/60);
   const camera=new THREE.PerspectiveCamera(fov,1512/761,.04,110);camera.position.copy(head.offset);camera.position.y=1.58-head.lowering;camera.rotation.set(-1.34,yaw,0,'YXZ');camera.updateMatrixWorld();
   expect(head.offset.distanceTo(head.neckOffset)).toBeCloseTo(.1,8);
   for(let i=0;i<targets[1].count;i++)if(targets[1].getY(i)>1.499){
    const vertex=new THREE.Vector3().fromBufferAttribute(targets[1],i);
    for(const [index,weight]of [[2,head.neckOffset.x/.1],[3,head.neckOffset.z/.1]])vertex.addScaledVector(new THREE.Vector3().fromBufferAttribute(targets[index],i).sub(new THREE.Vector3().fromBufferAttribute(base,i)),weight);
    vertex.y-=head.lowering;const projected=vertex.project(camera);
    expect(Math.abs(projected.x)>1||Math.abs(projected.y)>1||projected.z>1,`entry rim frame${frame} yaw${yaw}`).toBe(true);
   }
  }
 }
});
