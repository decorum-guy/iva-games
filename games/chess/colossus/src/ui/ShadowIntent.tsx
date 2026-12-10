import { SHADOW_KING_DAMAGE, shadowThreats, squareName } from '../core';
import type { Language } from '../core';

export function ShadowIntent({ squares, lang }: { squares: readonly number[]; lang: Language }) {
  if (!squares.length) return null;
  const ru = lang === 'ru';
  return <section className="shadow-intent" data-testid="shadow-intent" aria-live="polite">
    <h3>{ru ? 'Теневые пешки' : 'Shadow pawns'}</h3>
    <ul>{squares.map(square => <li key={square}><b>{squareName(square)}</b><span aria-hidden="true"> → </span>
      <span className="sr-only">{ru ? ' угрожает ' : ' threatens '}</span>{shadowThreats(square).map(squareName).join(ru ? ' или ' : ' or ')}</li>)}</ul>
    <p>{ru ? `Теневую пешку нельзя взять. Уведи фигуру со стрелки до ответа босса. Если цель останется на диагонали, тень заберёт её. Король вместо взятия получает ${SHADOW_KING_DAMAGE} урона. При двух целях тень выбирает левую диагональ (в сторону линии a). После ответа тень исчезает, даже если ты увернулся.`
      : `A shadow pawn cannot be captured. Move off the arrows before the boss responds. If a target stays on a diagonal, the shadow captures it. The king takes ${SHADOW_KING_DAMAGE} damage instead. With two targets, the shadow chooses the left diagonal (toward the a-file). After the response the shadow vanishes, even if you dodged.`}</p>
  </section>;
}
