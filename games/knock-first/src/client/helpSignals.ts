import { getLevel } from '../core/level';
import type { Locale, PlayerView, TeamMark, Vec3 } from '../core/types';
import { crewName } from './copy';

export interface HelpSignal {
  actorId: string;
  name: string;
  position: Vec3;
  expiresAt: number;
  distance: number;
  rotation: number;
  direction: string;
  zoneLabel: string | null;
}

/** Bearings use explicit public marks, never an unseen actor's position.
 * The mark is a reported location, not a promise of a straight walkable path. */
export function helpSignals(view: PlayerView, language: Locale): HelpSignal[] {
  if (view.phase === 'finished') return [];
  const newest = new Map<string, TeamMark>();
  for (const mark of view.marks) {
    if (mark.kind !== 'help' || mark.actorId === view.self.id || mark.expiresAt <= view.time
      || !view.team.some(member => member.id === mark.actorId && member.status === 'downed')) continue;
    if ((newest.get(mark.actorId)?.expiresAt ?? -Infinity) <= mark.expiresAt) newest.set(mark.actorId, mark);
  }
  const level = getLevel(view.levelId), yaw = view.self.yaw;
  const directions = language === 'ru'
    ? ['впереди', 'впереди справа', 'справа', 'позади справа', 'позади', 'позади слева', 'слева', 'впереди слева']
    : ['ahead', 'ahead right', 'right', 'behind right', 'behind', 'behind left', 'left', 'ahead left'];
  return [...newest.values()].map(mark => {
    const dx = mark.position.x - view.self.position.x, dz = mark.position.z - view.self.position.z;
    const angle = Math.atan2(Math.cos(yaw) * dx - Math.sin(yaw) * dz, -Math.sin(yaw) * dx - Math.cos(yaw) * dz);
    const zone = view.discoveredZones.includes(mark.zoneId) ? level.zones.find(zone => zone.id === mark.zoneId) : undefined;
    return { actorId: mark.actorId, name: crewName(view.team.find(member => member.id === mark.actorId)!, language),
      position: { ...mark.position }, expiresAt: mark.expiresAt, distance: Math.hypot(dx, dz),
      rotation: angle * 180 / Math.PI, direction: directions[(Math.round(angle / (Math.PI / 4)) + 8) % 8],
      zoneLabel: zone?.name[language] ?? null };
  }).sort((a, b) => a.distance - b.distance);
}
