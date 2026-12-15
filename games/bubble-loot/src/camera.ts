import { OrthographicCamera, PerspectiveCamera, Vector3, type Box3 } from 'three';
import { clamp, HZ, length, lerp, span as extent, type Point } from './contact';
import { big, EDGE, MOUTH, type Scene } from './resort';
import { cargoOf, nearest, type World } from './voyage';

export type Shot = 'cutaway' | 'follow' | 'palace' | 'crossing' | 'showcase' | 'photo';
export class Lens {
  private wide = new OrthographicCamera(-1, 1, 1, -1, 0.1, 85);
  private close = new PerspectiveCamera(24, 1, 0.14, 90);
  private tmp = new Vector3();
  private previous = '';
  camera: OrthographicCamera | PerspectiveCamera = this.close;
  x = 0;
  y = 2;
  span = 7.1;
  width = 1366;
  height = 768;
  pitch = 0;
  get scale() { return this.height / this.span; }
  get aspect() { return this.width / this.height; }
  resize(width: number, height: number) {
    this.width = Math.max(1, width); this.height = Math.max(1, height);
    this.previous = '';
  }
  aim(shot: Shot, w: World, s: Scene, me: number, dt: number, reduced = false, frame?:Box3) {
    const d = w.crew[me];
    // A missed piano is still shared during the handoff. Its free end
    // drops, then the open stream can sweep it back above the swimmer.
    const handoff = w.lesson && (w.training === 5 || w.training === 6);
    const b = d.hook ? cargoOf(w, d.hook.id) : handoff ? w.cargo[0] : undefined;
    const ar = this.aspect;
    const floor = s.floor;
    let x = d.x, y = d.y, pitch = 0, span:number;
    if (shot === 'cutaway') {
      y = (MOUTH + floor) * 0.5;
      x = 0;
      span = Math.max(MOUTH - floor + 3.8, (EDGE * 2 + 1.8) / ar);
    } else if (shot === 'photo' && frame) {
      // The centre of the composition is on the optical axis. Allow at
      // least 5% margin even for the nearest corner of the posed models.
      pitch=.131;
      const lo=frame.min,hi=frame.max,c=Math.cos(pitch),u=Math.sin(pitch);
      const tangent=Math.tan(this.close.fov*Math.PI/360), safe=tangent*.9;
      // In camera coordinates |height - centre| <= safe * (distance - depth).
      // Solve for the tightest centre instead of applying the closest depth
      // to the whole print, which makes the actors unnecessarily small.
      let upper=-Infinity, lower=Infinity;
      for(const h of [lo.y,hi.y])for(const z of [lo.z,hi.z]) {
        const height=h*c-z*u, depth=h*u+z*c;
        upper=Math.max(upper,height+safe*depth);
        lower=Math.min(lower,height-safe*depth);
      }
      x=(lo.x+hi.x)*.5;
      y=(upper+lower)*.5/c;
      const back=Math.max((upper-lower)*.5/safe,(hi.x-lo.x)*.5/ar/safe+hi.y*u+hi.z*c);
      span=Math.max(3.21,2*tangent*(back-y*u));
    } else if (shot === 'showcase') {
      const side=ar>=1.14;
      const b=w.cargo.find(v=>v.id===201);
      const height=b?b.y+extent(b,0,1):10.3;
      const base=side?Math.max(4.39,9.17/ar):Math.max(7.43,5.94/ar);
      const follow=clamp((height-5.64)*.68,0,1);
      span=base+Math.min(1.63,Math.max(0,height-2.67)*.54);
      const centre=lerp(Math.max(1.31,height*.47+.558),height-1.42,follow);
      x=side?-span*ar*(this.height<=520?.195:.165):-.069;
      y=centre-(side?-.046:span*.206);
      pitch=.165;
    } else if (shot === 'crossing') {
      x = 0; y = 4.5; span = Math.max(this.height<500?8.66:7.71, 10.36 / ar); pitch = 0.055;
    } else if (shot === 'palace') {
      // The final receipt sits to the right in landscape, under the boat upright.
      const side = ar>=1.22;
      const portion = side ? Math.max(.54,1-Math.min(this.width*.46,446)/this.width) : 1;
      span = Math.max(side?9.65:18.8, 13.42/(ar*portion)); pitch = .127;
      x = side ? span*ar*(1-portion)*.5 : 0;
      y = 12.38-(side?0:span*.23);
    } else {
      pitch = 0.165;
      const base = Math.max(6.18, 5.85 / ar);
      const vertical = ar < 0.85;
      // Keep space for the lesson's two-line guidance and real buttons.
      const foot = Math.min(.34,(this.height < 491 ? 100 : 178)/this.height);
      const head = Math.min(.2,(vertical ? 99 : 64)/this.height);
      span = base;
      y += (vertical ? 0.75 : 0.52) + d.vy * 0.16;
      x += d.vx * 0.17;
      // Compose the whole line of action. The overhanging high end and the
      // diver's feet matter more than the distance between two centres.
      const sold = w.sales.at(-1);
      const watch = sold && sold.leg === w.leg && (sold.team & (1 << me)) &&
        w.tick - sold.tick < 1.2 * HZ && Math.abs(d.dx) + Math.abs(d.dy) < 0.1;
      const load = b || (sold && watch && { x: sold.x, y: MOUTH, kind: sold.kind, vx: 0, vy: 0 });
      if (load) {
        const height = b ? extent(b, 0, 1) : big(load.kind) ? 1.32 : 0.55;
        const cargoX = load.x + load.vx * 0.15;
        const cargoY = load.y + Math.min(load.vy * 0.245, MOUTH - load.y);
        const other = b && w.crew.find(m => m !== d && m.hook?.id === b.id && length(m,d)<3.9);
        const bottom = Math.min(d.y - 0.78, cargoY - height - 0.19, (other?.y ?? d.y) - 0.83);
        const intake = watch && !b ? 1 : b ? clamp((b.y - MOUTH + 1.24)/1.24, 0, 1) : 0;
        const top = Math.max(d.y + 0.82, cargoY + height + 1.12 + intake*.82);
        const left = Math.min(d.x - 0.69, cargoX - (big(load.kind) ? 1.98 : 0.86));
        const right = Math.max(d.x + 0.69, cargoX + (big(load.kind) ? 1.98 : 0.86));
        const area = handoff ? 1 - head - foot : this.height < 500 ? .72 : .79;
        const fit = Math.max((top-bottom)/area, (right-left)/(ar * 0.89));
        span = Math.max(base, Math.min(12.45+intake*1.35, fit));
        const limit = span * ar * 0.29;
        x += clamp((left+right)*0.5 - x, -limit, limit);
        const mid = (top+bottom)*0.5 + 0.06;
        const shift = clamp((top-bottom-2.85)*0.68, 0, 1);
        // In the lesson there is one more line above the controls. Leave
        // space for the fins, with priority for the intake at the last metre.
        const feet = d.y+span*(this.height<491 ? .221 : .246);
        const limitY = w.lesson ? Math.min(d.y+span*.296,Math.max(feet,top-span*.432)) : d.y+span*.296;
        y = handoff
          ? clamp((top+bottom+span*(head-foot))*.5, d.y-span*(.5-head)+.72, d.y+span*(.5-foot)-.72+Math.min(0,d.vy*.155))
          : clamp(lerp(y, mid, shift), d.y - span*0.3, limitY);
      } else {
        const subject = nearest(w,d);
        if(subject && !vertical) {
          // Leave the entire foot and the nearest ring above the command bar.
          const low = subject.y-extent(subject,0,1);
          const beside=clamp(3.41-length(subject,d),0,1);
          const frame=low+span*(this.height<491?.249:.326);
          y-=beside*clamp(y-frame,0,.81);
        }
        if (subject && big(subject.kind)) {
          const k = clamp((2.72-length(subject,d))/1.18, 0, 1);
          x += (vertical ? 0.82 : 0.42) * (subject.x-d.x) * k;
        }
        if(!vertical&&!w.lesson&&ar>1.3){
          const party=clamp((4.8-Math.abs(d.x))*.72,0,1)*clamp((4.9-Math.abs(d.y-.9))*.44,0,1);
          const centre=clamp((span*ar*.5-3.98)*.7,0,1);
          x*=1-.76*party*centre;
        }
      }
      const left = -EDGE + span * ar * 0.5 - 1.88;
      let bottom=floor+span*.5-2.3;
      if (handoff) bottom = Math.min(bottom, floor + span * (.5 - foot) - .54);
      if(vertical&&w.lesson&&w.leg===0){
        x+=clamp(-d.x-.52,0,.98);
        // Keep the flamingo's foot above the two-line hint on a short phone.
        // Follow the diver or the ascending load as soon as either goes up.
        bottom=floor+span*.5-Math.max(2.46,176*span/this.height);
        y=Math.min(y,bottom+Math.max(0,d.y-1.78,(b?.y??0)-.6));
      }
      x = left < 0 ? clamp(x, left, -left) : 0;
      y = clamp(y, bottom, Math.max(bottom, MOUTH + 4.46 - span * 0.5));
    }
    const key = shot + '/' + w.leg + '/' + Number(w.lesson);
    const snap = shot==='photo'||key !== this.previous || dt > 0.4;
    this.previous = key;
    const ease = snap ? 1 : 1 - Math.exp(-Math.max(0, dt) * (reduced ? 11 : 6.65));
    this.x = lerp(this.x, x, ease);
    this.y = lerp(this.y, y, ease);
    this.span = lerp(this.span, span, snap ? 1 : 1 - Math.exp(-dt * (span > this.span ? 6.5 : 3.15)));
    this.pitch = pitch;
    if (shot === 'cutaway') {
      this.camera = this.wide;
      Object.assign(this.wide, { left: -span * ar / 2, right: span * ar / 2, top: span / 2, bottom: -span / 2 });
      this.wide.position.set(x, y, 35);
    } else {
      this.camera = this.close;
      this.close.aspect = ar;
      const distance = this.span / (2 * Math.tan(Math.PI * this.close.fov / 360));
      this.close.far = Math.max(90,distance+58);
      this.close.position.set(this.x, this.y + distance * Math.sin(pitch), distance * Math.cos(pitch));
    }
    this.camera.lookAt(this.x, this.y, 0);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }
  project(p: Point, z = 0): Point {
    const v = this.tmp.set(p.x, p.y, z).project(this.camera);
    return { x: (1 + v.x) * this.width / 2, y: (1 - v.y) * this.height / 2 };
  }
}
