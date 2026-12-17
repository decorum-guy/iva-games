import type { Language, Loss, LossMap } from '../core';
import { squareName } from '../core';

export function lossText(loss: Pick<Loss, 'min' | 'max'>) {
  return loss.min === loss.max ? String(loss.max) : loss.min + '–' + loss.max;
}

export function lossReason(loss: Loss, lang: Language) {
  const ru = lang === 'ru';
  if (loss.captured) return ru ? 'Тень заберёт фигуру' : 'Shadow capture';
  if (loss.protected) return ru ? 'Неуязвимость' : 'Invulnerable';
  const lines = [...new Set(loss.hits.map(steps => steps.length > 1
    ? steps.join(' + ') + ' = ' + steps.reduce((total, hit) => total + hit, 0)
    : String(steps[0] ?? 0)))];
  const text = lines.join(ru ? ' или ' : ' or ') + (ru ? ' урона' : ' damage');
  const shield = loss.absorbed ? (ru ? ' · щит поглотит до ' : ' · shield absorbs up to ') + loss.absorbed : '';
  return text + shield + ' · −' + lossText(loss.hpLost) + ' HP';
}

export function DamageBadge({ square, value, lang }: { square: number; value: Loss; lang: Language }) {
  return <span className={'incoming' + (value.max || value.captured ? '' : ' blocked') + (value.min !== value.max ? ' uncertain' : '')}
    data-damage-for={squareName(square)} data-min={value.min} data-max={value.max}
    data-hp-min={value.hpLost.min} data-hp-max={value.hpLost.max}
    aria-hidden="true" title={lossReason(value, lang)}>{value.captured ? '×' : lossText(value)}</span>;
}

export function DamageKey({ cells, lang, projected }: { cells: LossMap; lang: Language; projected: boolean }) {
  const ru = lang === 'ru';
  const entries = Object.entries(cells);
  const example = entries.find(([, v]) => v && !v.captured && v.min === v.max && v.hits[0].filter(Boolean).length > 1);
  const uncertain = entries.some(([, v]) => v && v.min !== v.max);
  return <div className="damage-key">
    <strong>{projected ? ru ? 'После карты' : 'After card' : ru ? 'Урон за ответ' : 'Incoming damage'}</strong>
    <p>{ru ? 'На доске — весь урон после защиты. Два удара по 5 дают 10. У фигуры с 2 HP в списке потерь будет −2 HP.' :
      'The board shows total damage after protection. Two hits of 5 show 10. For a piece with 2 HP, the list shows −2 HP.'}</p>
    {example && <b>{squareName(Number(example[0]))} · {example[1]!.hits[0].join(' + ')} = {example[1]!.max}</b>}
    {uncertain && <p>{ru ? 'Два числа через тире показывают варианты урона при затмении. Направление удара пока скрыто.' :
      'A range shows the two possible damage totals during the eclipse. Its direction is still hidden.'}</p>}
    <p>{ru ? 'На пустом поле расчёт для короля без щита. На точке хода — для идущей туда фигуры. × означает взятие тенью.' :
      'Empty squares assume an unshielded king. Move dots show damage to the moving piece. × means a shadow capture.'}</p>
  </div>;
}
