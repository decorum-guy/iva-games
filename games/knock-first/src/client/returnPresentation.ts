import * as THREE from 'three';
import type { ActorStatus, Vec3 } from '../core/types';

/** Retain an observed return completion until a renderer consumes it. Several
 * snapshots can arrive before a frame, including during pause/context recovery.
 * Crew statuses are public; no hidden actor positions are stored here. */
export class ReturnPresentation {
  private readonly statuses=new Map<string,ActorStatus>();
  private readonly teleports=new Set<string>();
  observe(actors:ReadonlyArray<{id:string;status:ActorStatus}>):void {
    for(const actor of actors){
      if(actor.status==='returning')this.teleports.delete(actor.id);
      else if(actor.status==='active'&&this.statuses.get(actor.id)==='returning')this.teleports.add(actor.id);
      this.statuses.set(actor.id,actor.status);
    }
  }
  takeTeleport(id:string):boolean {
    return this.teleports.delete(id);
  }
  placeActor(root:THREE.Object3D,actor:{id:string;position:Vec3},delta:number):void {
    const target=new THREE.Vector3(actor.position.x,actor.position.y,actor.position.z);
    // A disconnected client may miss all four returning seconds. Like the
    // local camera, reject a >4 m discontinuity instead of crossing walls.
    if(this.takeTeleport(actor.id)||root.position.distanceToSquared(target)>16)root.position.copy(target);
    else root.position.lerp(target,1-Math.exp(-delta*22));
  }
}

/** The beacon is a sibling of the operative body, so remains visible while
 * the returning participant has no physical body at the departure point. */
export function setReturnBodyVisibility(body:THREE.Object3D,status:ActorStatus):void {
  body.visible=status!=='returning';
}
