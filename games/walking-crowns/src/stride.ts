import { Vector3 } from 'three';
import { decay, ease, mix, pi, tau, unit } from './atelier';
import type { Family, Point } from './model';
import { clamp, dist, point } from './geometry';

const contact = .4;
const stride = [1.894, 2.19, 2.04];
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export type Foot = {
  side: number; pos: Vector3; liftOff: Vector3; yaw: number; pitch: number; planted: boolean;
};
function boot(side: number): Foot {
  return { side, pos: new Vector3(), liftOff: new Vector3(), yaw: 0, pitch: 0, planted: false };
}

/** The support foot is a world-space anchor. A foot in flight aims at the
 * next landing, so stopping or steering does not drag the planted boot. */
export class Stride {
  readonly feet = [boot(-1), boot(1)];
  private last?: Point;
  private speed = 0;
  private stop = 1;
  phase = 0;
  bob = 0;
  weight = 0;
  roll = 0;
  pitch = 0;
  heading = 0;
  yaw = 0;
  step = 0;
  swing = 0;
  wind = 0;
  posture = 0;

  advance(p: Point, aim: number, family: Family, now: number, dt: number,
    reduced: boolean, drift = 0) {
    const displacement = this.last ? Math.atan2(p.x-this.last.x,p.z-this.last.z) : aim;
    const moved = this.last ? dist(p, this.last) : 0;
    const init = !this.last || dt > .18 || moved > 1.65;
    const len = stride[family];
    const raw = init || dt < .00001 ? 0 : moved / dt;
    const go = unit(raw / 3.8);
    const accel = raw - this.speed;
    const force = reduced ? .39 : 1;
    this.speed = mix(this.speed, raw, init ? 1 : decay(19, dt));
    this.last = point(p.x, p.z);
    const reach = init ? 1 : decay(16, dt);
    this.heading += wrap((!init && moved>.008 ? displacement : aim) - this.heading) * reach;
    const u = Math.sin(this.heading), v = Math.cos(this.heading);
    this.yaw = mix(this.yaw, u * .68 + drift * .2, reach);
    this.weight = mix(this.weight, go, init ? 1 : decay(18, dt));
    this.phase = (this.phase + Math.min(moved / len,.352)) % 1;
    this.swing = Math.cos((this.phase - contact / 2) * tau) * this.weight;
    this.wind += dt * (.55 + Math.min(this.speed, 6.5) * 1.34);
    const spring = -Math.cos((this.phase - .12) * tau * 2);
    this.posture = mix(this.posture, clamp(accel, -4, 4) * .028, decay(26, dt));
    this.roll = force * (-.102 * this.swing - .064 * this.weight * u);
    this.pitch = force * (.061 * this.weight * v - .019 * this.posture);
    this.bob = (.018 * Math.sin(now * 3.75) * (1 - this.weight)
      + ((family === 0 ? .086 : .055) * spring + .034) * this.weight + this.posture) * force;
    const moving = raw > .28;
    if (moving) this.stop = 0;
    else if (this.stop >= 1 && this.feet.some(f=>f.planted&&Math.hypot(f.pos.x-p.x,f.pos.z-p.z)>.606)) {
      this.stop = 0;
      for (const f of this.feet) f.liftOff.copy(f.pos);
    } else this.stop = Math.min(1, this.stop + dt * 6.9);
    for (const f of this.feet) {
      const t = (this.phase + (f.side === 1 ? .5 : 0)) % 1;
      const last = f.planted;
      // The hips follow the facade. The boots turn in the direction of travel.
      const offset = .284 * f.side;
      const reach = (moving ? len * contact * .5 : 0);
      const x = p.x + offset * Math.cos(this.yaw) + reach * u;
      const z = p.z + .013 - offset * Math.sin(this.yaw) + reach * v;
      const toe = this.heading + f.side * .09;
      const far=Math.hypot(f.pos.x - (p.x + offset * Math.cos(this.yaw)),
        f.pos.z - (p.z - offset * Math.sin(this.yaw)))>.66;
      const planted = t < contact && !(last && far) && !(last && this.stop>0);
      if ((last && !planted) || (!moving && this.stop <= dt * 7)) f.liftOff.copy(f.pos);
      if (init) {
        f.pos.set(x, 0, z);
        f.liftOff.copy(f.pos);
        f.yaw = toe;
        f.pitch = 0;
      } else if (!moving) {
        if (last && this.stop >= 1 && !far) continue;
        const a = ease(this.stop);
        f.pos.set(mix(f.liftOff.x, x, a), mix(f.liftOff.y, 0, a) + .051 * Math.sin(pi * a),
          mix(f.liftOff.z, z, a));
        f.yaw += wrap(toe - f.yaw) * decay(13, dt);
        f.pitch *= Math.exp(-23 * dt);
      } else if (planted) {
        if (!last) {
          f.pos.set(x - t * len * u, 0, z - t * len * v);
          f.yaw = toe;
          this.step++;
        }
        f.pitch = 0;
      } else {
        // A sharp back-step can exceed the old stance before its nominal
        // toe-off. Lift into the new stride instead of moving a planted sole.
        const a = t < contact ? .412 : unit((t - contact) / (1 - contact));
        const s = ease(a);
        const swing = Math.sin(pi * a);
        f.pos.set(mix(f.liftOff.x, x, s) + swing * offset * .28,
          swing * (.133 + (family === 0 ? .093 : .048) * force), mix(f.liftOff.z, z, s));
        f.yaw += wrap(toe - f.yaw) * decay(14, dt);
        f.pitch = swing * (.42 - .83 * a) * force;
      }
      f.planted = moving ? planted : this.stop >= 1;
      if (!f.planted) {
        const ahead = Math.hypot(f.pos.x-p.x,f.pos.z-p.z);
        if (ahead>.735) {
          f.pos.x = p.x + (f.pos.x-p.x)*.735/ahead;
          f.pos.z = p.z + (f.pos.z-p.z)*.735/ahead;
          f.pos.y=Math.max(.083,f.pos.y);
        }
      }
    }
  }
}
