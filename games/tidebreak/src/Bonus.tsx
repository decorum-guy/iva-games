import type { CSSProperties } from 'react';
import { duration, powers, type Power } from './powers';
import type { Pilot } from './race';
export const labels = {
  peel: ['Банан', 'Banana'],
  pulse: ['Разряд', 'Overdrive'],
  mega: ['Гигант', 'Giant'],
  storm: ['Гроза', 'Storm'],
  shield: ['Купол', 'Shield'],
  nova: ['Сверхновая', 'Nova'],
};
const icons: Record<Power, string> = {
  peel: 'M21 5 Q26 20 9 23 L4 29 Q15 37 22 25 Q20 35 33 37 Q27 29 27 23 Q35 32 44 24 Q30 22 27 5Z',
  pulse: 'M3 9H14L26 24L14 39H3L15 24ZM21 9H32L44 24L32 39H21L33 24Z',
  mega: 'M21 5H5V21L11 15L19 23L23 19L15 11ZM27 5H43V21L37 15L29 23L25 19L33 11ZM5 27V43H21L15 37L23 29L19 25L11 33ZM27 43H43V27L37 33L29 25L25 29L33 37Z',
  storm: 'M28 1L7 28H21L16 47L41 17H27Z',
  shield: 'M24 3L42 10V22Q41 35 24 45Q7 35 6 22V10ZM24 10V37Q35 30 35 21V15Z',
  nova: 'M24 1L29 16L42 6L34 20L47 24L34 28L42 42L29 32L24 47L19 32L6 42L14 28L1 24L14 20L6 6L19 16Z',
};
export function Bonus({ p, en, use }: { p: Pilot; en: boolean; use: () => void }) {
  const rolling = p.rollTime > 0 && !p.active;
  const power = rolling ? powers[Math.floor(p.rollTime * 16) % powers.length] : p.active || p.item;
  const title = power ? labels[power][+en] : en ? 'Bonus' : 'Бонус';
  const desc = p.active
    ? p.left.toFixed(1) + (en ? ' s' : ' с')
    : rolling
      ? '•••'
      : power
        ? matchMedia('(pointer:coarse)').matches
          ? en
            ? 'TAP'
            : 'НАЖМИ'
          : en
            ? 'E · USE'
            : 'E · ПРИМЕНИТЬ'
        : en
          ? 'PICK UP ?'
          : 'ЛОВИ ?';
  return (
    <button
      type="button"
      className={'tb-bonus ' + (power ? 'tb-charged ' : '') + (rolling ? 'tb-rolling' : '')}
      onClick={use}
      data-power={power}
      disabled={!p.item || !!p.active}
      aria-label={title + ' ' + desc}
      style={
        { '--remaining': p.active ? (100 * p.left) / duration[p.active] + '%' : '100%' } as CSSProperties
      }
    >
      <span>
        <b>{title}</b>
        <small>{desc}</small>
      </span>
      <i>
        {power ? (
          <svg viewBox="0 0 48 48" key={power}>
            <path fill="currentColor" fillRule="evenodd" d={icons[power]} />
          </svg>
        ) : (
          '?'
        )}
      </i>
    </button>
  );
}
