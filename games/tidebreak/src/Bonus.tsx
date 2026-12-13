import type { CSSProperties } from 'react';
import { accents } from './collectibles';
import { duration, powers } from './powers';
import type { Pilot } from './race';
export const labels = {
  peel: ['Банан', 'Banana'],
  pulse: ['Разряд', 'Overdrive'],
  mega: ['Гигант', 'Giant'],
  storm: ['Гроза', 'Storm'],
  shield: ['Купол', 'Shield'],
  nova: ['Сверхновая', 'Nova'],
};
export function Thumbnail({ index }: { index: number }) {
  return (
    <span aria-hidden="true" className="tb-token" style={{ backgroundPosition: index * 20 + '% 50%' }} />
  );
}

export function Gallery({
  en,
  index,
  inspect,
  close,
  descriptions,
}: {
  en: boolean;
  index: number;
  inspect: (id: number) => void;
  close: () => void;
  descriptions: string[];
}) {
  const k = powers[index];
  const categories = en
    ? ['Trap', 'Speed', 'Contact', 'Lightning', 'Defence', 'Shockwave']
    : ['Ловушка', 'Скорость', 'Контакт', 'Молния', 'Защита', 'Ударная волна'];
  return (
    <section className="tb-exhibit" style={{ '--accent': accents[k] } as CSSProperties}>
      <button className="tb-return" onClick={close}>
        <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M21 12H3m8-8-8 8 8 8" />
        </svg>
        {en ? 'Garage' : 'В гараж'}
      </button>
      <div className="tb-exhibit-text" aria-live="polite">
        <div className="tb-label">
          <i className="tb-mark" />
          {en ? 'Power' : 'Бонус'} 0{index + 1} / 06 <span />
          {categories[index]}
        </div>
        <h2>{labels[k][+en]}</h2>
        <p>{descriptions[index]}</p>
        <small>
          <kbd>E</kbd>
          {en ? 'Use in race' : 'Применить бонус в гонке'}
        </small>
        <div className="tb-turn-hint">
          <svg viewBox="0 0 26 16" height="16" width="26" fill="none" stroke="currentColor" strokeWidth="1.7">
            <path d="M19 3C27 6 24 12 13 12S-2 6 7 3M10 8l4 4-4 3" />
          </svg>
          {en ? 'Drag to rotate' : 'Потяни, чтобы повернуть'}
        </div>
      </div>
      <div className="tb-samples">
        {powers.map((item, i) => (
          <button
            key={item}
            onClick={() => inspect(i)}
            aria-pressed={i === index}
            aria-label={labels[item][+en]}
          >
            <Thumbnail index={i} />
            <b>{labels[item][+en]}</b>
          </button>
        ))}
      </div>
    </section>
  );
}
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
      <i>{power ? <Thumbnail key={power} index={powers.indexOf(power)} /> : '?'}</i>
    </button>
  );
}
