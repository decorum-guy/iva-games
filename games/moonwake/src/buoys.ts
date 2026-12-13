import { course, type Buoy } from './core/river';

// Only one stretch is active. Reuse models between stretches, never between
// two markers on the same stretch (a lantern can have rocks on both sides).
export function buoyPool<T extends { visible: boolean }>(make: (kind: Buoy['kind']) => T) {
  const fire: T[] = [], rock: T[] = [];
  const pools = { fire, rock };
  const stages = course.map(part => {
    const used = { fire: 0, rock: 0 };
    return part.map(mark => {
      const { kind } = mark;
      const item = pools[kind][used[kind]++] ??= make(kind);
      return { mark, item };
    });
  });
  return { stages, all: [...fire, ...rock] };
}
