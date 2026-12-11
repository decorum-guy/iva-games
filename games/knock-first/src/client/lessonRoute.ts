import { batteryClearance, canOccupy, distanceXZ, snapToFloor } from '../core/geometry';
import type { BatteryBody } from '../core/geometry';
import type { DoorState, KnockLevel, Vec3 } from '../core/types';

interface Graph { points: Vec3[]; edges: [number, number][][]; routes: Map<string, number[]> }
const graphs = new WeakMap<KnockLevel, { key: string; graph: Graph }>();

/** Public training geometry plus only the participant's currently permitted crates. */
function clear(level: KnockLevel, doors: DoorState[], from: Vec3, to: Vec3, batteries: readonly BatteryBody[] = []): boolean {
  const steps = Math.max(1, Math.ceil(distanceXZ(from, to) / 0.22));
  let previous = from;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, point = snapToFloor(level, { x: from.x + (to.x - from.x) * t, y: from.y, z: from.z + (to.z - from.z) * t });
    if (!point || Math.abs(point.y - previous.y) > 0.24 || !canOccupy(level, doors, point)
      || batteries.some(battery => batteryClearance(point, battery, .31) < 0)) return false;
    previous = point;
  }
  return true;
}

function graphFor(level: KnockLevel, doors: DoorState[], batteries: readonly BatteryBody[]): Graph {
  const key = doors.map(door => `${door.id}:${door.open}:${door.moving}`).join('|') + ':'
    + batteries.map(battery => [battery.position.x, battery.position.y, battery.position.z, battery.yaw].map(n => n.toFixed(2)).join(',')).join('|');
  const old = graphs.get(level); if (old?.key === key) return old.graph;
  const points: Vec3[] = [], seen = new Set<string>();
  const add = (x: number, z: number) => {
    const point = snapToFloor(level, { x, y: 0, z }), id = `${x.toFixed(3)}:${z.toFixed(3)}`;
    if (point && !seen.has(id) && canOccupy(level, doors, point) && batteries.every(battery => batteryClearance(point, battery, .31) >= 0)) { seen.add(id); points.push(point); }
  };
  const minX = Math.min(...level.floors.map(f => f.x - f.width / 2)), maxX = Math.max(...level.floors.map(f => f.x + f.width / 2));
  const minZ = Math.min(...level.floors.map(f => f.z - f.depth / 2)), maxZ = Math.max(...level.floors.map(f => f.z + f.depth / 2));
  for (let x = minX; x <= maxX; x += 0.5) for (let z = minZ; z <= maxZ; z += 0.5) add(x, z);
  // Narrow but legal gaps behind the shelves may fall between grid samples.
  for (const wall of level.walls) for (const x of [-1, 1]) for (const z of [-1, 1]) {
    add(wall.position.x + x * (wall.size.x / 2 + 0.3), wall.position.z + z * (wall.size.z / 2 + 0.3));
  }
  for (const battery of batteries) for (const [x, z] of [[-.805, -.605], [-.805, .605], [.805, -.605], [.805, .605], [-.805, 0], [.805, 0], [0, -.605], [0, .605]]) {
    const c = Math.cos(battery.yaw), s = Math.sin(battery.yaw);
    add(battery.position.x + x * c + z * s, battery.position.z - x * s + z * c);
  }
  const edges: Graph['edges'] = points.map(() => []);
  for (let a = 0; a < points.length; a++) for (let b = a + 1; b < points.length; b++) {
    const distance = distanceXZ(points[a], points[b]);
    if (distance > 0.8 || !clear(level, doors, points[a], points[b], batteries)) continue;
    edges[a].push([b, distance]); edges[b].push([a, distance]);
  }
  const graph = { points, edges, routes: new Map<string, number[]>() }; graphs.set(level, { key, graph }); return graph;
}

export function lessonWaypoint(level: KnockLevel, doors: DoorState[], from: Vec3, target: Vec3, batteries: readonly BatteryBody[] = []): { point: Vec3; detour: boolean } | null {
  if (clear(level, doors, from, target, batteries)) return { point: target, detour: false };
  const graph = graphFor(level, doors, batteries), { points, edges } = graph;
  const nearest = (point: Vec3) => points.map((node, id) => ({ id, distance: distanceXZ(point, node) }))
    .filter(node => node.distance < 2).sort((a, b) => a.distance - b.distance)
    .find(node => clear(level, doors, point, points[node.id], batteries.some(battery => batteryClearance(point, battery, .31) < 0) ? [] : batteries))?.id;
  const start = nearest(from), goal = nearest(target); if (start === undefined || goal === undefined) return null;
  const key = `${start}:${goal}`;
  let route = graph.routes.get(key);
  if (!route) {
    const pending = new Set<number>([start]), cost = new Map<number, number>([[start, 0]]), previous = new Map<number, number>();
    while (pending.size) {
      const current: number = [...pending].sort((a, b): number => cost.get(a)! + distanceXZ(points[a], points[goal]) - cost.get(b)! - distanceXZ(points[b], points[goal]))[0];
      pending.delete(current); if (current === goal) break;
      for (const [next, distance] of edges[current]) {
        const score = cost.get(current)! + distance;
        if (score >= (cost.get(next) ?? Infinity)) continue;
        cost.set(next, score); previous.set(next, current); pending.add(next);
      }
    }
    route = [];
    if (start === goal || previous.has(goal)) {
      for (let node = goal; ; node = previous.get(node)!) { route.unshift(node); if (node === start) break; }
    }
    if (graph.routes.size >= 64) graph.routes.clear(); graph.routes.set(key, route);
  }
  // Smooth the next few safe samples, keeping the hint on a walkable bend.
  const point = route.slice(0, 9).map(id => points[id]).reverse().find(node => distanceXZ(from, node) > 0.025 && clear(level, doors, from, node, batteries));
  return point ? { point, detour: true } : null;
}
