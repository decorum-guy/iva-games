import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { HZ, remaining, type Point, type Valley } from './model';
import { clamp, dist, length, point } from './geometry';
import { threat } from './procession';

const radians = Math.PI / 180;
const world = new Vector3();

export type Framing = 'street' | 'valley';
/** No camera transform feeds back into the clock or facing of the procession. */
export class Lens {
  readonly camera = new PerspectiveCamera(25, 1, 0.15, 195);
  width = 1366;
  height = 768;
  private x = 0;
  private z = 0;
  private elevation = 48;
  private angle = 0;
  private span = 14;
  private init = false;
  private clip = new Matrix4();
  private lead = point(0, 0);

  resize(width: number, height: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.init = false;
  }

  reset() { this.init = false; }

  update(w: Valley, seat: number, dt: number, reduced: boolean, framing: Framing = 'valley',
    tour?: { focus: Point; angle: number; height: number; pitch?: number },
    poses?: ReadonlyMap<number,Point>) {
    const s = w.streets[seat], row = s.row;
    const king = row[0];
    const low = framing === 'street';
    const aspect = this.width / this.height;
    const crowded = w.streets.filter((other,i) => i !== seat &&
      row.some(h => dist(other.row[0],h) < 6)).length;
    const opening = w.phase==='start' && !reduced && !tour
      ? clamp((remaining(w)/HZ - .88) / 1.94, 0, 1) : 0;
    const reveal = opening*opening*(3-2*opening);
    const pitch = tour ? (tour.pitch ?? 44) : low ? 25 : 49 + Math.min(9, crowded * 6) + reveal*7;
    const fov = low ? 47 : 24;
    let minX = king.x, maxX = king.x, minZ = king.z, maxZ = king.z;
    const include = (p: Point) => {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    };
    for (const h of row) include(h);
    // A passing house can lean a full shoe length beyond the contact
    // path. Reserve room for its last drawn pose, including when a steal
    // has just changed which automaton is at the back. Do not shift the
    // target of the camera or any part of the procession.
    let nearEnd=maxZ, farEnd=minZ;
    if(poses && row.length>1)for(const h of [king,row[row.length-1]]) {
      const dz=poses.get(h.id)?.z ?? 0;
      nearEnd=Math.max(nearEnd,h.z+dz);
      farEnd=Math.min(farEnd,h.z+dz);
    }
    const rival = threat(w, seat);
    if (rival !== -1) include(w.streets[rival].row[0]);
    const v = length(s.velocity);
    const easing = (rate: number) => !this.init ? 1 : 1 - Math.exp(-rate * dt);
    const forward = !reduced && v > 0.1 ? Math.min(1.45, v * 0.32) / v : 0;
    this.lead.x += (s.velocity.x * forward - this.lead.x) * easing(4);
    this.lead.z += (s.velocity.z * forward - this.lead.z) * easing(4);
    const middle = point((minX + maxX) / 2, (minZ + maxZ) / 2);
    const weight = reduced ? 0 : Math.min(0.26, 1 / Math.max(1, dist(middle, king)));
    const tx = tour?.focus.x ?? middle.x + (king.x - middle.x) * weight + this.lead.x;
    const tz = tour?.focus.z ?? middle.z + (king.z - middle.z) * weight + this.lead.z;
    const normal = low ? 11.6 : (this.height < 500 ? 13.2 : 12.6 - Math.min(1, crowded) * .62);
    // On a narrow display the atlas and the touch crown are one row
    // above the sale price. Both occupy the bottom of the playing area.
    const stacked=this.width<=640 && (this.height>480 || this.height>=this.width);
    const margin = 1 - Math.min(stacked ? .39 : .35, (stacked ? 208 : 136) / this.height);
    const fit = Math.max(normal, 11.4 / aspect, (maxX - minX + 6.2) / aspect,
      ((maxZ - minZ) * Math.sin(pitch * radians) + 5.85) / margin);
    const size = tour?.height ?? (fit + (Math.max(39, Math.min(48, 24/aspect))-fit)*reveal);
    this.span += (size - this.span) * easing(size > this.span ? 9 : 2);
    this.elevation += (pitch - this.elevation) * easing(3);
    if(tour && this.init && !reduced) {
      const by=tour.angle-this.angle;
      this.angle+=Math.atan2(Math.sin(by),Math.cos(by))*easing(4.5);
    }else this.angle=tour?.angle??0;
    this.x += (tx - this.x) * easing(reduced ? 12 : 7.5);
    this.z += (tz - this.z) * easing(reduced ? 12 : 7.5);
    const cam = this.camera;
    cam.aspect = aspect;
    cam.fov = fov;
    const distance = this.span / (2 * Math.tan(fov * radians / 2));
    const a = clamp(this.elevation, 18, 75) * radians, arm = Math.cos(a) * distance;
    const level = 0.8;
    if (!tour && !low && row.length > 1) {
      // Perspective makes an approaching boot cover more pixels than the
      // opposite roof. Spend the spare look-ahead first, before zooming out.
      // Inverse projection gives the Z limits of the clear strip between
      // the timer and the price. Use the same envelope on either end so a
      // crown transfer alone cannot snap the framing.
      const small = this.width<=900 || this.height<=560;
      const bottom = .5 - (stacked ? 171 : small ? 68 : 99) / this.height;
      const top = .5 - (small ? 51 : 71) / this.height;
      const cos = Math.cos(a), sin = Math.sin(a), k = this.span / distance;
      const reach = (edge: number, y: number) =>
        (edge * this.span + (y-level) * (cos-edge*k*sin)) / (sin+edge*k*cos);
      const lo = nearEnd + .73 - reach(bottom, 0);
      const hi = farEnd - .49 - reach(-top, 2.98);
      if (lo <= hi) this.z = clamp(this.z,lo,hi);
    }
    cam.position.set(this.x + Math.sin(this.angle) * arm, level + Math.sin(a) * distance,
      this.z + Math.cos(this.angle) * arm);
    cam.lookAt(this.x, level, this.z);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.clip.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
    this.init = true;
  }

  readonly visible = (p: Point, margin = 2)=>{
    const m=this.clip.elements;
    const x=m[0]*p.x+m[8]*p.z+m[12];
    const y=m[1]*p.x+m[9]*p.z+m[13];
    const d=m[3]*p.x+m[11]*p.z+m[15];
    const extra=margin*6;
    return Math.abs(x)<d+extra/this.camera.aspect && y<d+extra && y>-d-extra-12;
  };

  project(p: Point, height = 0) {
    world.set(p.x, height, p.z).project(this.camera);
    return point((world.x + 1) * this.width / 2, (1 - world.y) * this.height / 2);
  }
  /** Inverse of project on the walking surface, in CSS pixels. The tour
   * can be mid-orbit and mid-pan, so use the last painted camera. */
  onGround(x:number, y:number) {
    const eye=this.camera.position;
    world.set(x*2/this.width-1, 1-y*2/this.height, 0).unproject(this.camera).sub(eye);
    if(world.y>=-1e-8)return;
    const t=-eye.y/world.y;
    return point(eye.x+world.x*t,eye.z+world.z*t);
  }
  get focus() { return point(this.x, this.z); }
}
