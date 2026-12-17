import type { Language, Loss, LossMap } from '../core';
import { squareName } from '../core';

export function lossText(loss: Loss) {
  return loss.min === loss.max ? String(loss.max) : loss.min + '–' + loss.max;
}

export function lossReason(loss: Loss, lang: Language) {
  const ru = lang === 'ru';
  if (loss.captured) return ru ? 'Тень заберёт фигуру' : 'Shadow capture';
  if (loss.protected) return ru ? 'Неуязвимость' : 'Invulnerable';
  const lines = [...new Set(loss.hits.map(steps => steps.join(' + ') || '0'))];
  const text = lines.join(ru ? ' или ' : ' or ');
  return loss.absorbed ? text + (ru ? ' · щит поглотит до ' : ' · shield absorbs up to ') + loss.absorbed : text;
}

export function DamageBadge({ square, value, lang }: { square: number; value: Loss; lang: Language }) {
  return <span className={'incoming' + (value.max ? '' : ' blocked') + (value.min !== value.max ? ' uncertain' : '')}
    data-damage-for={squareName(square)} data-min={value.min} data-max={value.max}
    aria-hidden="true" title={lossReason(value, lang)}>{value.captured && '×'}{lossText(value)}</span>;
}

export function DamageKey({ cells, lang, projected }: { cells: LossMap; lang: Language; projected: boolean }) {
  const ru = lang === 'ru';
  const entries = Object.entries(cells);
  const example = entries.find(([, v]) => v && !v.captured && v.min === v.max && v.hits[0].filter(Boolean).length > 1);
  const uncertain = entries.some(([, v]) => v && v.min !== v.max);
  return <div className="damage-key">
    <strong>{projected ? ru ? 'После карты' : 'After card' : ru ? 'Урон за ответ' : 'Incoming damage'}</strong>
    <p>{ru ? 'Красное число — сколько HP потеряешь. Удары складываются, щит уменьшает урон. Потерять больше оставшихся HP нельзя.' :
      'Red numbers show HP loss. Hits add up, shields reduce the damage, and a piece can only lose its remaining HP.'}</p>
    {example && <b>{squareName(Number(example[0]))} · {example[1]!.hits[0].join(' + ')} = {example[1]!.max}</b>}
    {uncertain && <p>{ru ? 'Два числа через тире показывают возможные потери при затмении. Направление удара пока скрыто.' :
      'A range shows the two possible losses during the eclipse. Its direction is still hidden.'}</p>}
    <p>{ru ? 'На пустом поле расчёт для короля без щита. На точке хода — для идущей туда фигуры. × означает взятие тенью.' :
      'Empty squares assume an unshielded king. Move dots show the moving piece’s loss. × means a shadow capture.'}</p>
  </div>;
}
