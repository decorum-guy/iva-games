import { body, HZ, ROUND, SPACE, type Family, type Point, type World } from '../src/model';
import { add, point } from '../src/geometry';
import { street } from '../src/procession';
import { createWorld, step } from '../src/rules';

export const north = point(0, -1), south = point(0, 1), east = point(1, 0), west = point(-1, 0);
export function field(n = 2): World {
  const w = createWorld(n, 0);
  for (let i = 0; i < 4 * HZ; i++) step(w, []);
  w.training = true;
  w.free = [];
  w.until = w.tick + ROUND;
  return w;
}
export function line(w: World, seat: number, x: number, z: number, dir: Point, kinds: Family[]) {
  const yaw = Math.atan2(dir.x, dir.z);
  const p = point(x, z);
  const s = street({ id: ++w.serialHouse, family: kinds[0] }, p, yaw);
  for (let i = 1; i < kinds.length; i++) {
    s.row.push(body({ id: ++w.serialHouse, family: kinds[i] }, add(p, dir, -i * SPACE), yaw));
    s.bends.push([]);
  }
  s.wake = [add(p, dir, -kinds.length * SPACE)];
  w.streets[seat] = s;
  return s;
}
export function clash(offset = 1) {
  const w = field();
  const a = line(w, 0, -10, 9, east, [0, 2, 1, 2]);
  const b = line(w, 1, a.row[3].x + offset, 9.075, north, [0]);
  b.velocity = point(0, -4.8);
  return w;
}
