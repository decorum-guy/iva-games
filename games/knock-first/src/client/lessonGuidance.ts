import { getLevel } from '../core/level';
import { batteryHandlePositions, navigationPath } from '../core/geometry';
import type { Locale, PlayerView, Vec3 } from '../core/types';
import { lessonWaypoint } from './lessonRoute';

export type Snag = { id: string; at: number; x: number; z: number };

// The collision flag clears as soon as the player lets go of the movement key.
// Leave enough time to read the recovery advice while standing still.
export function recentSnag(view: PlayerView, previous: Snag | null): Snag | null {
  if (view.tutorial?.step !== 10 || view.tutorial.completed || view.prompt.type === 'install') return null;
  const load = view.batteries.find(b => b.id === view.self.carrying);
  if (!load) return null;
  const { x, z } = load.position;
  if (load.obstruction === 'blocked') return { id: load.id, at: view.time, x, z };
  if (previous?.id !== load.id || view.time < previous.at || view.time - previous.at > 5) return null;
  return Math.hypot(previous.x - x, previous.z - z) < .5 ? previous : null;
}

/** Training guidance uses public geometry and this participant's permitted view only. */
export function lessonGuidance(view: PlayerView, language: Locale): { label: string; rotation: number; action: 'walk' | 'aim' } | null {
  if (!view.tutorial || view.tutorial.completed) return null;
  const level = getLevel(view.levelId), self = view.self.position;
  const distance = (point: Vec3) => Math.hypot(point.x - self.x, point.z - self.z);
  let target: Vec3 | undefined, name = '', aim = false;
  const step = view.tutorial.step;
  const ru = language === 'ru';
  const prompt = view.prompt;
  // A route waypoint can be reached from outside the usable door aperture.
  // Only the server prompt confirms reach and line of sight.
  let ready: string | null = null;
  if (step === 3 && prompt.type === 'door' && prompt.label === 'openDoor')
    ready = ru ? 'E · открыть дверь' : 'E · open door';
  if ((step === 5 || step === 10) && prompt.type === 'takeHandle')
    ready = ru ? 'E · взять рукоять' : 'E · take handle';
  if (step === 7 && prompt.type === 'revive')
    ready = ru ? 'Держите E · 2 с' : 'Hold E · 2 s';
  if (step === 10 && prompt.type === 'install')
    ready = ru ? 'Держите E · установить' : 'Hold E · install';
  if ((step === 2 || step === 9) && view.knockKind === 'resonator' && view.self.knockReadyIn <= 0)
    ready = ru ? 'Нажмите Q' : 'Press Q';
  if (ready) return { label: ready, rotation: 0, action: 'aim' };
  if (step === 2 || step === 9) {
    const pipes = level.resonators.filter(pipe => view.discoveredZones.includes(pipe.zoneId)
      && (step !== 2 || pipe.zoneId === level.safeZoneId));
    const pipe = [...pipes].sort((a, b) => distance(a.position) - distance(b.position))[0];
    if (pipe) {
      target = { x: pipe.position.x + pipe.normal.x * 0.85, y: pipe.position.y - 1.05, z: pipe.position.z + pipe.normal.z * 0.85 };
      const inFront = (self.x - pipe.position.x) * pipe.normal.x + (self.z - pipe.position.z) * pipe.normal.z > .35;
      if (distance(pipe.position) <= .98 && inFront) { aim = true; target = pipe.position; }
    }
    name = language === 'ru' ? 'Труба' : 'Pipe';
    if (aim) name = language === 'ru' ? 'Круг на трубе' : 'Round pipe boss';
  } else if (step === 3) {
    const door = level.portals.find(portal => portal.door && portal.initiallyClosed);
    if (door) {
      const x = Math.sin(door.yaw), z = Math.cos(door.yaw), side = Math.sign((self.x - door.position.x) * x + (self.z - door.position.z) * z) || 1;
      target = { x: door.position.x + x * side * 0.85, y: door.position.y, z: door.position.z + z * side * 0.85 };
    }
    name = language === 'ru' ? 'Дверь' : 'Door';
  } else if (step === 4) {
    target = level.zones.find(zone => zone.id === 'T')?.center;
    name = language === 'ru' ? 'За дверью' : 'Through the door';
  } else if (step === 10 && view.self.carrying) {
    const held = view.batteries.find(battery => battery.id === view.self.carrying);
    const socket = level.sockets.filter((_, index) => !view.sockets[index]).sort((a, b) => distance(a) - distance(b))[0];
    if (socket && held) target = { x: socket.x + self.x - held.position.x, y: socket.y, z: socket.z + self.z - held.position.z };
    name = language === 'ru' ? 'Гнездо в лифте' : 'Lift socket';
  } else if ((step === 5 || step === 10) && !view.self.carrying) {
    target = view.batteries.filter(battery => !battery.installed).flatMap(battery =>
      batteryHandlePositions(battery, true).filter((_, index) => !battery.holders[index]))
      .sort((a, b) => distance(a) - distance(b))[0];
    name = language === 'ru' ? 'Батарея' : 'Battery';
    if (!target) {
      const pendingZones = view.objectiveSectors.flatMap((zones, index) => view.objectiveCompleted?.[index] ? [] : zones);
      const sector = step === 10 ? level.zones.filter(zone => pendingZones.includes(zone.id) && view.discoveredZones.includes(zone.id))
        .sort((a, b) => distance(a.center) - distance(b.center))[0] : level.zones.find(zone => zone.id === 'T');
      target = sector?.center;
      name = sector?.name[language] ?? name;
    }
  } else if (step === 7) {
    target = view.actors.find(actor => actor.status === 'downed')?.position;
    name = language === 'ru' ? 'Напарник' : 'Partner';
  }
  if (!target) return null;
  const obstacles = view.batteries.filter(battery => !battery.holders.includes(view.self.id));
  let waypoint = aim ? { point: target, detour: false } : lessonWaypoint(level, view.doors, self, target, obstacles);
  if (!waypoint) {
    const route = navigationPath(level, self, target, { allowClosed: true, doors: view.doors });
    const door = level.portals.find(portal => view.doors.some(state => state.id === portal.id && (!state.open || state.moving))
      && route.some(point => Math.hypot(point.x - portal.position.x, point.z - portal.position.z) < 0.01));
    if (door) {
      const x = Math.sin(door.yaw), z = Math.cos(door.yaw), side = Math.sign((self.x - door.position.x) * x + (self.z - door.position.z) * z) || 1;
      target = { x: door.position.x + x * side * 0.85, y: door.position.y, z: door.position.z + z * side * 0.85 };
      name = language === 'ru' ? 'Дверь' : 'Door';
      waypoint = lessonWaypoint(level, view.doors, self, target, obstacles);
    }
  }
  if (!waypoint && step === 3 && distance(target) < 2)
    waypoint = { point: target, detour: false };
  if (!waypoint) return null;
  const next = waypoint.point;
  if (waypoint.detour) name = language === 'ru' ? 'Путь' : 'Path';
  const dx = next.x - self.x, dz = next.z - self.z, yaw = view.self.yaw;
  const forward = -Math.sin(yaw) * dx - Math.cos(yaw) * dz;
  const right = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
  const angle = Math.atan2(right, forward), sector = (Math.round(angle / (Math.PI / 4)) + 8) % 8;
  const directions = language === 'ru'
    ? ['впереди', 'впереди справа', 'справа', 'позади справа', 'позади', 'позади слева', 'слева', 'впереди слева']
    : ['ahead', 'ahead right', 'right', 'behind right', 'behind', 'behind left', 'left', 'ahead left'];
  const nearDoor = step === 3 && !waypoint.detour && distance(target) < .9;
  return { label: nearDoor ? (ru ? 'К середине проёма' : 'Move to the centre of the doorway')
    : name + ' · ' + directions[sector],
    rotation: angle * 180 / Math.PI, action: aim ? 'aim' : 'walk' };
}
