import {HZ, stop, type Control} from './model';

const period = 1000 / HZ;

/**
 * An animation frame can arrive after several input changes. Sample each
 * simulation tick at its own deadline so a late turn cannot erase an earlier
 * stretch of road. The online server owns a separate monotonic clock.
 */
export class Timeline {
  private at = 0;
  private changes: Array<{time:number; control:Control}> = [];
  private held: Control = stop;

  reset(now:number) {
    this.at = now;
    this.changes.length = 0;
    this.held = stop;
  }
  push(time:number, control:Control) {
    this.changes.push({time, control});
  }
  next(now:number):Control | undefined {
    if (now + 1e-6 < this.at + period) return;
    this.at += period;
    let flip = false;
    while (this.changes.length && this.changes[0].time <= this.at + 1e-6) {
      const {control} = this.changes.shift()!;
      this.held = control;
      if (control.flip) flip = true;
    }
    return {x:this.held.x, z:this.held.z, flip};
  }
  fraction(now:number) {
    return Math.max(0, Math.min(1, (now-this.at)/period));
  }
}
