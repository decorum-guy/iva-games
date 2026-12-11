import * as THREE from 'three';

interface HullCache { local: THREE.Box3[]; transform: THREE.Matrix4; box: THREE.Box3; point: THREE.Vector3; indices: THREE.Vector4; weights: THREE.Vector4 }
const hulls=new WeakMap<THREE.SkinnedMesh,HullCache>();

/** Conservative animated bounds without reskinning every vertex every frame.
 * A weighted vertex is inside the convex hull of its influenced bone boxes.
 * Imported rigs are immutable; this cache owns no visibility or mission data. */
export function actorWorldBounds(mesh: THREE.Mesh, target: THREE.Box3): THREE.Box3 {
  if(!(mesh instanceof THREE.SkinnedMesh)){
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
    return target.copy(mesh.geometry.boundingBox!).applyMatrix4(mesh.matrixWorld);
  }
  let cache=hulls.get(mesh);
  if(!cache){
    cache={local:mesh.skeleton.bones.map(()=>new THREE.Box3()),transform:new THREE.Matrix4(),box:new THREE.Box3(),point:new THREE.Vector3(),indices:new THREE.Vector4(),weights:new THREE.Vector4()};
    const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
    for(let i=0;i<position.count;i++){
      cache.indices.fromBufferAttribute(skinIndex,i);cache.weights.fromBufferAttribute(skinWeight,i);
      for(let k=0;k<4;k++)if(cache.weights.getComponent(k)>0){
        const bone=cache.indices.getComponent(k);
        cache.point.fromBufferAttribute(position,i).applyMatrix4(mesh.bindMatrix).applyMatrix4(mesh.skeleton.boneInverses[bone]);
        cache.local[bone].expandByPoint(cache.point);
      }
    }
    hulls.set(mesh,cache);
  }
  target.makeEmpty();
  for(let i=0;i<cache.local.length;i++)if(!cache.local[i].isEmpty()){
    cache.transform.copy(mesh.matrixWorld).multiply(mesh.bindMatrixInverse).multiply(mesh.skeleton.bones[i].matrixWorld);
    target.union(cache.box.copy(cache.local[i]).applyMatrix4(cache.transform));
  }
  return target;
}
