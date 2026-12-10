import { describe, expect, it } from 'vitest';
import { balletCommandAcknowledged as acknowledged, balletCycle } from './ballet-ack';
import type { BalletSnapshot } from './ballet-ack';

const duration = 45;
function snapshot(slots: string[], remainingSeconds: number, changes: Partial<BalletSnapshot> = {}): BalletSnapshot {
  return { slots, remainingSeconds, stage: (duration - remainingSeconds) % 15 < 8 ? 'plan' : 'execute',
    gameName: 'Заводной балет', roundLabel: 'Испытание 10/12 · Раунд 2/2', ...changes };
}
const before = () => snapshot(['Шаг', '·', '·', '·'], 23);

describe('Ballet visible command acknowledgement', () => {
  it('acknowledges an exact append in one cycle, including entry into execution', () => {
    expect(acknowledged(before(), snapshot(['Шаг', 'Прыгать', '·', '·'], 23), 'Прыгать', duration)).toBe(true);
    expect(acknowledged(before(), snapshot(['Шаг', 'Прыгать', '·', '·'], 22), 'Прыгать', duration)).toBe(true);
  });

  it('acknowledges the reported next-cycle reset only with the chosen command alone', () => {
    expect(acknowledged(before(), snapshot(['Прыгать', '·', '·', '·'], 15), 'Прыгать', duration)).toBe(true);
    expect(acknowledged(before(), snapshot(['Прыгать', '·', '·', '·'], 7), 'Прыгать', duration)).toBe(true);
  });

  it('does not mistake a lost prefix in the same cycle for a reset', () => {
    expect(acknowledged(before(), snapshot(['Прыгать', '·', '·', '·'], 22), 'Прыгать', duration)).toBe(false);
  });

  it('rejects unchanged, reordered, duplicated and unexpectedly retained commands', () => {
    for (const slots of [['Шаг', '·', '·', '·'], ['Прыгать', 'Шаг', '·', '·'], ['Шаг', 'Прыгать', 'Прыгать', '·']]) {
      expect(acknowledged(before(), snapshot(slots, 22), 'Прыгать', duration)).toBe(false);
    }
    for (const slots of [['Шаг', 'Прыгать', '·', '·'], ['Прыгать', 'Прыгать', '·', '·'], ['·', '·', '·', '·']]) {
      expect(acknowledged(before(), snapshot(slots, 15), 'Прыгать', duration)).toBe(false);
    }
  });

  it('uses the ceil-countdown boundaries and rejects contradictory stage labels', () => {
    for (const [seconds, cycle] of [[45, 0], [31, 0], [30, 1], [16, 1], [15, 2], [1, 2]]) {
      expect(balletCycle(snapshot(['·', '·', '·', '·'], seconds), duration)).toBe(cycle);
    }
    expect(balletCycle(snapshot(['·', '·', '·', '·'], 30, {stage: 'execute'}), duration)).toBeNull();
    expect(balletCycle(snapshot(['·', '·', '·', '·'], 37, {stage: 'plan'}), duration)).toBeNull();
  });

  it('rejects missing, expired, invalid, increasing and two-cycle-jump clocks', () => {
    for (const seconds of [0, -1, 46, NaN, 22.5, 24]) {
      expect(acknowledged(before(), snapshot(['Шаг', 'Прыгать', '·', '·'], seconds), 'Прыгать', duration)).toBe(false);
    }
    expect(acknowledged(snapshot(['Шаг', '·', '·', '·'], 38), snapshot(['Прыгать', '·', '·', '·'], 15), 'Прыгать', duration)).toBe(false);
    expect(acknowledged(before(), null, 'Прыгать', duration)).toBe(false);
  });

  it('does not carry acknowledgement into another game, round or replay', () => {
    const after = snapshot(['Прыгать', '·', '·', '·'], 15);
    for (const changes of [{gameName: 'Другая игра'}, {roundLabel: 'Испытание 10/12 · Раунд 1/2'}, {gameName: ''}, {roundLabel: ''}]) {
      expect(acknowledged(before(), {...after, ...changes}, 'Прыгать', duration)).toBe(false);
    }
    expect(acknowledged(before(), snapshot(['Прыгать', '·', '·', '·'], 45), 'Прыгать', duration)).toBe(false);
  });

  it('requires four contiguous slots and an available slot before the click', () => {
    for (const slots of [['Шаг', '·', '·'], ['Шаг', '·', '·', '·', '·'], ['Шаг', '·', 'Пауза', '·'], ['Шаг', '', '·', '·']]) {
      expect(acknowledged(snapshot(slots, 23), snapshot(['Прыгать', '·', '·', '·'], 15), 'Прыгать', duration)).toBe(false);
      expect(acknowledged(before(), snapshot(slots, 15), 'Прыгать', duration)).toBe(false);
    }
    expect(acknowledged(snapshot(['Шаг', 'Прыгать', 'Налево', 'Пауза'], 23), snapshot(['Прыгать', '·', '·', '·'], 15), 'Прыгать', duration)).toBe(false);
  });

  it('requires an observed planning opportunity and a real chosen command', () => {
    const after = snapshot(['Прыгать', '·', '·', '·'], 15);
    expect(acknowledged(null, after, 'Прыгать', duration)).toBe(false);
    expect(acknowledged(snapshot(['Шаг', '·', '·', '·'], 22), after, 'Прыгать', duration)).toBe(false);
    for (const chosen of ['', ' ', '·']) expect(acknowledged(before(), after, chosen, duration)).toBe(false);
  });
});
