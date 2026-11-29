import {Vector3} from 'three';

/** Eyes orbit a shared neck point only while carrying. Free look stays unlimited;
 * releasing the handle restores the accepted free camera without a position step. */
export class CarryHead {
  readonly offset=new Vector3();
  readonly neckOffset=new Vector3();
  lowering=0;
  private blend=0;
  update(carrying:boolean,stanceLowering:number,yaw:number,delta:number):void {
    const amount=1-Math.exp(-Math.max(0,delta)*14);
    this.blend+=(Number(carrying)-this.blend)*amount;
    this.lowering+=((carrying?Math.max(0,stanceLowering):0)-this.lowering)*amount;
    if(!carrying&&this.blend<1e-6){this.blend=0;this.lowering=0;}
    this.offset.set(-Math.sin(yaw)*.1*this.blend,0,-Math.cos(yaw)*.1*this.blend);
    // The eye remains 10 cm ahead of the neck throughout entry, while both
    // approach their settled capsule-relative positions without a camera jump.
    this.neckOffset.set(Math.sin(yaw)*.1*(1-this.blend),0,Math.cos(yaw)*.1*(1-this.blend));
    if(!carrying)this.neckOffset.set(0,0,0);
  }
}
