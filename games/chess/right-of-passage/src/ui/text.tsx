import { Bishop, Knight, Pawn, Rook } from '@chess-2/engine-sdk/geometry'
import type { L10n } from '@iva-games/chess-table/controls'
import { colorName } from '@iva-games/chess-table/controls'
import { Envoy } from '../core/rules'
import type { End } from '../core/rules'

const names = {
  [Pawn]: ['Пешка', 'Pawn'], [Knight]: ['Конь', 'Knight'], [Bishop]: ['Слон', 'Bishop'],
  [Rook]: ['Ладья', 'Rook'], [Envoy]: ['Посол', 'Envoy'],
} as const
const glyphs = ['', '♟', '♞', '♝', '♜', '', '♚']

export function pieceName(piece: number, t: L10n) {
  const [ru, en] = names[Math.abs(piece) as keyof typeof names]
  return t(ru, en)
}
export function pieceGlyph(piece: number) {
  return <span aria-hidden="true" className={'rp-piece ' + (piece > 0 ? 'rp-white' : 'rp-black')}>{glyphs[Math.abs(piece)]}</span>
}
export function endText(end: End, t: L10n) {
  switch (end.reason) {
    case 'gate': return t('Посол удержал безопасный выход.', 'The envoy held a safe exit.')
    case 'stalemate': return t('У стороны на ходу нет законных ходов.', 'The side to move has no legal moves.')
    case 'repetition': return t('Позиция с тем же запасом пропусков и сроком пополнения повторилась трижды.', 'The position repeated three times with the same pass supply and refill timing.')
    case 'quiet': return t('Пятьдесят ходов каждой стороны без взятия и хода пешкой.', 'Fifty turns per side without a capture or pawn move.')
    case 'agreement': return t('Ничья по соглашению.', 'Draw by agreement.')
    case 'resign': return colorName(end.winner === 'white' ? 'black' : 'white', t) + t(' сдались.', ' resigned.')
  }
}
export function RuleBook({ t }: { t: L10n }) {
  return <div className="rp-rules">
    <h3>{t('Цель', 'Goal')}</h3>
    <p>{t('Проведите посла к выходу b8 или g8 за белых, b1 или g1 за чёрных. Если к началу вашего следующего хода посол остаётся там вне боя, вы выиграли. Соперник получает один ответ, чтобы взять выход под бой.',
      'Guide your envoy to b8 or g8 as White, or b1 or g1 as Black. You win if your envoy is still there outside enemy attack at the start of your next turn. Your opponent has one reply to cover the exit.')}</p>
    <h3>{t('Фигуры и взятия', 'Pieces and captures')}</h3>
    <p>{t('Белые начинают. Послы стоят на e1 и e8, рядом пустые d1 и d8. Посол идёт на одну пустую клетку в любом направлении, никого не берёт и закрывает линии ладьям и слонам. Взять посла нельзя. Послы могут стоять рядом. Шаха, мата и рокировки нет.',
      'White moves first. Envoys start on e1 and e8, with d1 and d8 empty. An envoy walks one square in any direction into an empty square, cannot take or be taken, and blocks rook and bishop lines. Envoys can stand next to each other. There is no check, checkmate or castling.')}</p>
    <p>{t('Ладьи, слоны, кони и пешки ходят и берут как обычно. Пешке доступны первый двойной шаг и взятие на проходе ближайшим ответом. На последней горизонтали выберите ладью, слона или коня. Ферзей нет.',
      'Rooks, bishops, knights and pawns move and capture as usual. Pawns can double-step from home and take en passant on the immediate reply. On the last rank, promote to rook, bishop or knight. There are no queens.')}</p>
    <h3>{t('Пропуски', 'Passes')}</h3>
    <p>{t('У каждого один пропуск на старте. За один пропуск посол прыгает ровно на две клетки по прямой через одну чужую пешку, ладью, слона или коня. Перепрыгнутая фигура остаётся, клетка за ней должна быть свободна. Пропуски копятся. Каждую десятую пару ходов оба игрока получают по одному, после хода чёрных.',
      'Each side starts with one pass. Spend it to jump exactly two squares along a file or rank over one enemy pawn, rook, bishop or knight. That piece stays put and the landing square must be empty. Passes accumulate. Both sides gain one after each tenth completed pair of turns, after Black moves.')}</p>
    <h3>{t('Бой за выход', 'Contesting an exit')}</h3>
    <p>{t('Посол может войти под бой. Если на выходе его атакует обычная чужая фигура, выход закрыт для победы. Пешка угрожает наискось, посол не атакует. Занятая клетка закрывает луч дальше. Два оставшихся посла продолжают гонку.',
      'An envoy may enter an attacked square. An enemy piece attacking its exit prevents a win. Pawns attack diagonally and envoys do not attack. An occupied square cuts off a sliding line beyond it. Two lone envoys keep racing.')}</p>
    <h3>{t('Ничья и сдача', 'Draws and resignation')}</h3>
    <p>{t('Ничья наступает, если нет законных ходов, при третьем повторении позиции или после пятидесяти ходов каждой стороны без взятия и без хода пешкой. Для повторения учитываются очередь, взятие на проходе, запасы и время до пополнения. Вдвоём можно согласиться на ничью. После сдачи выигрывает соперник.',
      'Draws occur with no legal move, on the third repetition or after fifty turns per side without a capture or pawn move. Repetition includes the side to move, en passant, both pass supplies and refill timing. Two players can agree to a draw. Resigning gives the other side the win.')}</p>
  </div>
}
