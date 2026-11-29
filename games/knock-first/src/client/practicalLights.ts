import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { KnockLevel } from '../core/types';

export interface PracticalLight { id:string; position:THREE.Vector3; intensity:number; reach:number; safe:boolean }

/** Public architecture only. Small caged lamps give the near corridor a source
 * and a readable side wall without changing personal-view entity visibility. */
export function buildPracticalLights(level:KnockLevel):{group:THREE.Group;sources:PracticalLight[]} {
  const group=new THREE.Group(),sources:PracticalLight[]=[],mounts:{position:THREE.Vector3;yaw:number}[]=[];
  for(const zone of level.zones){
    const offsets=zone.safe?[-1,1].flatMap(x=>[-1,1].map(z=>[x*3,z*3])):[[0,0]];
    for(const [x,z] of offsets)sources.push({id:`room-${zone.id}-${x}-${z}`,position:new THREE.Vector3(zone.center.x+x,zone.center.y+2.65,zone.center.z+z),intensity:zone.safe?16:12,reach:zone.safe?8:6.4,safe:zone.safe});
  }
  // Low wall fittings light the nearest side plane and corner of broad halls.
  // They share the existing 4/2 light slots; no global ambient or entity lookup.
  for(const zone of level.zones.filter(zone=>!zone.safe)){
    for(const side of [-1,1]){
      const at=new THREE.Vector3(zone.center.x+side*4.86,zone.center.y+2.05,zone.center.z+side*2.6);
      mounts.push({position:at,yaw:-side*Math.PI/2});
      sources.push({id:`wall-${zone.id}-${side}`,position:at.clone().add(new THREE.Vector3(-side*.18,0,0)),intensity:7.5,reach:6.5,safe:false});
    }
  }
  for(const resonator of level.resonators.filter(r=>level.zones.some(z=>z.id===r.zoneId&&z.safe)))
    sources.push({id:`pipe-${resonator.id}`,position:new THREE.Vector3(resonator.position.x-.6,resonator.position.y+1,resonator.position.z+.2),intensity:8,reach:2.6,safe:false});
  for(const portal of level.portals.filter(p=>!p.channel)){
    const alongX=Math.abs(portal.bPoint.x-portal.aPoint.x)>Math.abs(portal.bPoint.z-portal.aPoint.z);
    for(const [index,t] of [.18,.50,.82].entries()){
      const side=index%2?-1:1;
      const center=new THREE.Vector3().lerpVectors(new THREE.Vector3(portal.aPoint.x,portal.aPoint.y,portal.aPoint.z),new THREE.Vector3(portal.bPoint.x,portal.bPoint.y,portal.bPoint.z),t);
      const normal=new THREE.Vector3(alongX?0:-side,0,alongX?-side:0);
      const at=center.clone().add(new THREE.Vector3(alongX?0:side*1.49,2.12,alongX?side*1.49:0));
      mounts.push({position:at,yaw:Math.atan2(normal.x,normal.z)});
      sources.push({id:`passage-${portal.id}-${index}`,position:at.clone().addScaledVector(normal,.16),intensity:5.5,reach:4.2,safe:false});
    }
  }
  const metal=new THREE.MeshStandardMaterial({color:'#37484b',roughness:.65,metalness:.55});
  const glass=new THREE.MeshStandardMaterial({color:'#cfb28d',emissive:'#d9a46e',emissiveIntensity:.65,roughness:.4,metalness:.08});
  const pieces=[
    {geometry:new RoundedBoxGeometry(.22,.35,.065,2,.025),material:metal,offset:new THREE.Vector3()},
    {geometry:new THREE.CapsuleGeometry(.068,.16,4,12),material:glass,offset:new THREE.Vector3(0,0,.043)},
    ...[-1,1].map(side=>({geometry:new RoundedBoxGeometry(.014,.30,.025,1,.005),material:metal,offset:new THREE.Vector3(side*.05,0,.105)})),
    ...[-1,1].map(side=>({geometry:new RoundedBoxGeometry(.16,.012,.025,1,.004),material:metal,offset:new THREE.Vector3(0,side*.09,.105)})),
  ];
  const transform=new THREE.Object3D();
  for(const piece of pieces){
    const mesh=new THREE.InstancedMesh(piece.geometry,piece.material,mounts.length);mesh.receiveShadow=true;
    mounts.forEach((mount,index)=>{transform.position.copy(mount.position);transform.rotation.set(0,mount.yaw,0);transform.translateX(piece.offset.x);transform.translateY(piece.offset.y);transform.translateZ(piece.offset.z);transform.updateMatrix();mesh.setMatrixAt(index,transform.matrix);});
    mesh.computeBoundingSphere();group.add(mesh);
  }
  return {group,sources};
}
