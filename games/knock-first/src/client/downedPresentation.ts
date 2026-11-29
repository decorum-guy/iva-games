import * as THREE from 'three';

// Centre of the actual visor in the accepted operative's head-bone frame:
// authored visor (0,1.60,-.161), head joint (0,1.53,0).
export const OPERATIVE_EYE_LOCAL=new THREE.Vector3(0,.07,-.161);
// Authored sole corners transformed from model space into the foot bind frame.
const footBindInverse=new THREE.Quaternion(-.7636083436,0,0,.6456797174).invert();
export const OPERATIVE_SOLE_LOCAL:THREE.Vector3[]=[];
for(const x of [-.071,.071])for(const y of [-.083,-.077])for(const z of [-.202,.072])
  OPERATIVE_SOLE_LOCAL.push(new THREE.Vector3(x,y,z).applyQuaternion(footBindInverse));
const origins=new WeakMap<THREE.Object3D,THREE.Vector3>();

/** Down is authored about a standing foot pivot. Anchor the rendered eye to
 * the public low eye instead, with the rest of the same body lying behind it.
 * Effective action weight also handles the existing fall/revive crossfade. */
export function anchorDownedOperative(body:THREE.Object3D,downWeight:number):void {
  let origin=origins.get(body);if(!origin){origin=body.position.clone();origins.set(body,origin);}
  body.position.copy(origin);
  const weight=THREE.MathUtils.clamp(downWeight,0,1),head=body.getObjectByName('head');
  if(weight<=0||!head||!body.parent)return;
  body.updateWorldMatrix(true,true);
  const eye=body.parent.worldToLocal(head.localToWorld(OPERATIVE_EYE_LOCAL.clone()));
  const target=new THREE.Vector3(0,THREE.MathUtils.lerp(1.60,.48,weight),THREE.MathUtils.lerp(-.161,0,weight));
  const correction=target.sub(eye);
  // Keep the authored boot sole above the floor while the standing skeleton
  // crossfades into its prone pose. The final low eye is already floor-safe.
  let soleY=Infinity;
  for(const name of ['left_foot','right_foot']){
    const foot=body.getObjectByName(name);if(!foot)continue;
    for(const corner of OPERATIVE_SOLE_LOCAL){
      const point=body.parent.worldToLocal(foot.localToWorld(corner.clone()));
      soleY=Math.min(soleY,point.y-.018);
    }
  }
  correction.y=Math.max(correction.y,.004-soleY);
  body.position.add(correction);body.updateWorldMatrix(true,true);
}
