import { describe,expect,it } from 'vitest';
import * as THREE from 'three';
import { actorWorldBounds } from '../src/client/actorBounds';

describe('animated companion clearance hulls',()=>{
  it('contains actual skinned vertices through bent, prone and turned poses with mixed elbow weights',()=>{
    const geometry=new THREE.BoxGeometry(.4,1.6,.35,1,4,1);
    const count=geometry.attributes.position.count,indices=new Uint16Array(count*4),weights=new Float32Array(count*4);
    for(let i=0;i<count;i++){
      indices[i*4]=0;indices[i*4+1]=1;
      const blend=THREE.MathUtils.clamp((geometry.attributes.position.getY(i)+.2)/.8,0,1);
      weights[i*4]=1-blend;weights[i*4+1]=blend;
    }
    geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(indices,4));geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
    const mesh=new THREE.SkinnedMesh(geometry,new THREE.MeshBasicMaterial()),base=new THREE.Bone(),upper=new THREE.Bone();
    base.add(upper);upper.position.y=.4;mesh.add(base);mesh.updateMatrixWorld(true);mesh.bind(new THREE.Skeleton([base,upper]));
    const box=new THREE.Box3(),point=new THREE.Vector3();
    for(const pitch of [0,.8,1.5,-1.5])for(const yaw of [0,1.2,Math.PI]){
      upper.rotation.z=pitch;base.rotation.x=pitch*.5;mesh.rotation.y=yaw;mesh.position.set(2,.3,-4);mesh.updateMatrixWorld(true);
      actorWorldBounds(mesh,box);
      for(let i=0;i<count;i++){
        mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
        expect(box.clone().expandByScalar(1e-6).containsPoint(point)).toBe(true);
      }
    }
  });
});
