import { getTrack } from './tracks';
import type { LaneSnapshot, Locale, TrackDefinition } from './types';

/** The short practice lane uses the same surfaces and vehicle physics as a cup. */
export function createTutorialTrack(): TrackDefinition {
  return {
    ...getTrack('fragile'),
    length: 28,
    orderedGates: [{ id: 'lesson-gate', x: 0, z: 18, width: 7.2 }],
    unload: { minX: -1.8, maxX: 1.8, minZ: 21, maxZ: 25 },
    // Separate the small bumps so the beginner can release the throttle
    // between them. Closely spaced tall ribs can let a fast car skip a bump
    // while a slower car catches each one, obscuring the lesson's comparison.
    ribs: [8, 10, 12].map(z => ({ z, height: 0.08, smoothSide: -1 as const })),
    ramp: undefined,
    restorePads: [{ x: 0, z: 0, yaw: 0 }, { x: 0, z: 19, yaw: 0 }],
  };
}

/** Use the exact same gate, bounds and speed as the delivery check. */
export function deliveryHint(lane: LaneSnapshot, track: TrackDefinition, locale: Locale): string {
  const t = (ru: string, en: string) => locale === 'ru' ? ru : en;
  if (lane.finished) return lane.result?.delivered
    ? t('Капсула на месте. Можно сверить результаты.', 'Delivered. Compare your two runs.')
    : t('Время вышло. Начни заезд заново.', 'Time is up. Restart the run.');
  const cargo = lane.cargo[0];
  if (cargo?.status === 'at-dock') return t('Сначала загрузи капсулу у стойки.', 'Load the capsule at the dock first.');
  if (cargo?.status !== 'secured') return cargo?.status === 'loose'
    ? t('Капсула выпала. Подбери её или начни заезд заново.', 'Pick up the dropped capsule or restart the run.')
    : t('Капсула разбита. Начни заезд заново.', 'Capsule broken. Restart the run.');
  const { x, z } = lane.car.position;
  const gate = track.orderedGates[lane.gatesPassed];
  if (gate) return z >= gate.z
    ? t('Ты объехал ворота. Вернись к ним и проедь между стойками.', 'You missed the gate. Go back and cross between the posts.')
    : t('Проедь между стойками. Сразу за ними начинай тормозить.', 'Drive between the posts. Brake just beyond them.');
  const { minX, maxX, minZ, maxZ } = track.unload;
  if (z > maxZ) return t('Ты проехал площадку. Вернись в зелёную зону и остановись.', 'You overshot the pad. Go back into the green zone and stop.');
  if (x < minX || x > maxX) return t('Машина сбоку от площадки. Вырули к центру зелёной зоны.', 'You are beside the pad. Steer towards the middle of the green zone.');
  if (z < minZ) return t('Ворота позади. Подкати к зелёной площадке на малой скорости.', 'Gate cleared. Roll slowly onto the green pad.');
  if (lane.car.speed > 0.6) return t('Тормози прямо здесь. Для выгрузки нужна остановка.', 'Brake here. Stop to unload.');
  return t('Полсекунды без газа. Идёт выгрузка.', 'Stay off the throttle for half a second to unload.');
}
