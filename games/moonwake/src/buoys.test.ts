import { expect, it } from 'vitest';
import { buoyPool } from './buoys';
import { course } from './core/river';

it('draws the complete third stretch including the fifteenth visible marker', () => {
  const pool = buoyPool(kind => ({ kind, visible: false }));
  const visible = pool.stages[2].filter(({ mark }) => mark.at >= 56 && mark.at <= 120);
  expect(visible).toHaveLength(15);
  for (const [i, stage] of pool.stages.entries()) {
    expect(stage.map(({ mark }) => mark)).toEqual(course[i]);
    expect(new Set(stage.map(({ item }) => item)).size).toBe(stage.length);
    for (const { mark, item } of stage) expect(item.kind).toBe(mark.kind);
  }
  expect(pool.all.length).toBeLessThan(course.flat().length);
});
