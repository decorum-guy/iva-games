import { step } from '../src/rules';
import { east, field, line, north, south, west } from './scenes';
import type { Control } from '../src/model';

export const DECISION = 182;
export const LENGTH = 320;
export function bridgeStory(bakeryInField = false, crowd = false) {
  const w = field(crowd ? 4 : 2);
  line(w, 0, -8, -8.7, east, [2,0,1,2]);
  line(w, 1, 13, -7.6, west, [2,1,2]);
  w.free = [
    { id: ++w.serialHouse, family: bakeryInField ? 1 : 0, x: -16, z: -4.6 },
    { id: ++w.serialHouse, family: bakeryInField ? 0 : 1, x: -4.4, z: -6 },
  ];
  if (crowd) {
    line(w,2,-6.47,-8.16,south,[1,0,2]);
    line(w,3,-9.62,4.2,north,[0,1,1]);
  }
  return w;
}
export function spectators(t: number): Control[] {
  const wait = { x: 0, z: 0 };
  return [t < 163 ? wait : south, t < 138 ? wait : north];
}
export function builder(t: number): Control {
  return t < 14 ? north : t < 53 ? south : t < 117 ? west : t < 186 ? east : t < 275 ? south : west;
}
export type Choice = 'cut' | 'field' | 'hold' | 'late';
export function guest(t: number, way: Choice): Control {
  const go = t < 137 ? west : t < DECISION ? south :
    way === 'field' ? (t < 207 ? east : t < 231 ? west : north) :
    way === 'hold' || t < 191 ? south : north;
  return { ...go, flip: way !== 'hold' && t === DECISION + Number(way === 'late') };
}
export function branch(second: boolean, until = DECISION, way: Choice = 'cut') {
  const w = bridgeStory(second);
  for (let t = 0; t < until; t++) step(w, [builder(t), guest(t, way)]);
  return w;
}
