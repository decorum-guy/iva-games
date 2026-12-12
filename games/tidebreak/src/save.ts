import { createRace, LENGTH, courses, hulls } from './race';
import type { Race } from './race';

export const slot = 'iva.tidebreak.race.1';
export function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* Private browsing may disable persistence. */
  }
}

export function decode(raw: string | null): Race | null {
  if (!raw) return null;
  try {
    const data: Race = JSON.parse(raw);
    const fields = (o: object, example: object) =>
      Object.entries(example).every(([key, v]) => {
        const x = o[key as keyof typeof o];
        return typeof v === 'number'
          ? Number.isFinite(x)
          : Array.isArray(v)
            ? Array.isArray(x)
            : typeof v === typeof x;
      });
    const base = createRace();
    // Import both the original Neo Tokyo snapshot and the first tour draft
    // where only the player's pad timer existed.
    if (!('track' in (data as object)) && !('hull' in (data as object))) Object.assign(data, { track: 0, hull: 0 });
    const old = data as Race & { surge?: number };
    if (old.surge !== undefined) {
      if (!Number.isFinite(old.surge) || old.surge < 0 || old.surge > 1.52) return null;
    }
    if (!Number.isInteger(data.track) || !courses[data.track] || !Number.isInteger(data.hull) || !hulls[data.hull])
      return null;
    if (Array.isArray(data.racers))
      for (const p of data.racers)
        if (!('surge' in (p as object))) Object.assign(p, { surge: p.id ? 0 : (old.surge ?? 0) });
    delete old.surge;
    const { obstacles } = courses[data.track];
    if (
      !fields(data, base) ||
      data.racers.length !== base.racers.length ||
      data.time < 0 ||
      data.time > 180 ||
      data.racers[0].surge > Math.max(data.bonus, 0) ||
      data.racers[0].finished
    )
      return null;
    if (
      data.fuel < 0 ||
      data.fuel > 1 ||
      data.hit < 0 ||
      data.hit > 1 ||
      data.splits.length > 3 ||
      !data.splits.every(Number.isFinite)
    )
      return null;
    if (data.broken.length > obstacles.length || data.broken.some((s) => !obstacles.some((b) => b.s === s)))
      return null;
    for (const [index, p] of data.racers.entries()) {
      if (
        !fields(p, base.racers[index]) ||
        p.id !== index ||
        Math.abs(p.x) > 17 ||
        p.s < 0 ||
        p.s > (index ? 18000 : LENGTH) ||
        p.height < 0 ||
        p.height > 22 ||
        Math.abs(p.vx) > 80 ||
        Math.abs(p.vy) > 60 ||
        p.speed < 0 ||
        p.speed > 120 ||
        p.surge < 0 ||
        p.surge > 1.52 ||
        p.turbo < 0 ||
        p.turbo > 1
      )
        return null;
    }
    return data;
  } catch {
    return null;
  }
}
