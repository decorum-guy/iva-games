import { Bishop, Knight, Pawn, Queen, Rook } from '@chess-2/engine-sdk/geometry'
import type { L10n } from '@iva-games/chess-table/controls'
import { colorName } from '@iva-games/chess-table/controls'
import { BASE_PERMIT_COST, Envoy, FIRST_DEPORTATION_ROUND } from '../core/rules'
import type { End, MatchRules, Profile } from '../core/rules'

const names = {
  [Pawn]: ['Пешка', 'Pawn'], [Knight]: ['Конь', 'Knight'], [Bishop]: ['Слон', 'Bishop'],
  [Rook]: ['Ладья', 'Rook'], [Queen]: ['Ферзь', 'Queen'], [Envoy]: ['Посол', 'Envoy'],
} as const
export function pieceName(piece: number, t: L10n) {
  const [ru, en] = names[Math.abs(piece) as keyof typeof names]
  return t(ru, en)
}
export function passAmount(amount: 2 | 3 | 4 | 5, t: L10n) {
  return amount + t(amount === 5 ? ' пропусков' : ' пропуска', ' passes')
}
export const matchProfiles = [
  { id: 'standard', label: ['Два выхода', 'Two exits'], description: [
    `Допуск за ${BASE_PERMIT_COST} пропуска позволяет удержать выход под одной атакой.`,
    `A permit for ${BASE_PERMIT_COST} passes lets you hold an exit under one attack.`,
  ] },
  { id: 'permit', label: ['Допуск за два пропуска', 'Two-pass permit'], description: [
    'Можно оформить допуск при входе на выход. Сопернику придётся атаковать клетку двумя фигурами.',
    'Claim a permit when entering an exit. Your opponent will need two attackers to stop you.',
  ] },
  { id: 'reserve', label: ['Запасной выход', 'Reserve exit'], description: [
    'После двадцатой пары ходов открывается запасной выход для каждой стороны.',
    'After twenty pairs of turns, both sides get a reserve exit.',
  ] },
] as const satisfies readonly {
  id: Profile; label: readonly [string, string]; description: readonly [string, string]
}[]

export function endText(end: End, t: L10n) {
  switch (end.reason) {
    case 'permit-exit': return t('Допуск действовал. Выход атаковала одна фигура.', 'The permit held. Only one piece covered the exit.')
    case 'reserve-exit': return t('Посол удержал запасной выход.', 'The envoy held the reserve exit.')
    case 'gate': return t('Посол удержал безопасный выход.', 'The envoy held a safe exit.')
    case 'stalemate': return t('У стороны на ходу нет законных ходов.', 'The side to move has no legal moves.')
    case 'repetition': return t('Позиция с тем же запасом пропусков и сроком пополнения повторилась трижды.', 'The position repeated three times with the same pass supply and refill timing.')
    case 'quiet': return t('Пятьдесят ходов каждой стороны без взятия и хода пешкой.', 'Fifty turns per side without a capture or pawn move.')
    case 'agreement': return t('Ничья по соглашению.', 'Draw by agreement.')
    case 'resign': return colorName(end.winner === 'white' ? 'black' : 'white', t) + t(' сдались.', ' resigned.')
  }
}
export function RuleBook({ t, rules, permit }: { t: L10n; rules?: MatchRules; permit?: 2 | 3 | 4 }) {
  const deportationAfter = rules?.deportationAfter
  return <div className="rp-rules">
    <h3>{t('Цель', 'Goal')}</h3>
    <p>{t('Проведите посла к выходу b8 или g8 за белых, b1 или g1 за чёрных. Если к началу вашего следующего хода посол остаётся там вне боя, вы выиграли. Соперник получает один ответ, чтобы взять выход под бой.',
      'Guide your envoy to b8 or g8 as White, or b1 or g1 as Black. You win if your envoy is still there outside enemy attack at the start of your next turn. Your opponent has one reply to cover the exit.')}</p>
    <h3>{t('Дипломатический иммунитет', 'Diplomatic immunity')}</h3>
    <p>{t('Послы заменяют королей на e1 и e8. Их нельзя взять или поставить им шах. Послы могут стоять рядом, заходить под бой и перекрывать линии обычных фигур. Обычный ход посла — на одну пустую соседнюю клетку. Рокировки и мата нет.',
      'Envoys replace the kings on e1 and e8. They cannot be captured or put in check. They can stand next to each other, step into danger and block sliding pieces. A normal envoy move goes to any adjacent empty square. There is no castling or checkmate.')}</p>
    <h3>{t('Фигуры и взятия', 'Pieces and captures')}</h3>
    <p>{rules?.queens
      ? t('Белые начинают. Ферзи стоят друг напротив друга на d1 и d8. Обычные фигуры ходят и берут как в шахматах. Пешка может превратиться в ферзя, ладью, слона или коня.',
        'White moves first. The queens face each other on d1 and d8. Ordinary pieces move and capture as in chess. A pawn can promote to a queen, rook, bishop or knight.')
      : t('Белые начинают. Клетки d1 и d8 пусты. Ладьи, слоны, кони и пешки ходят и берут как в шахматах. Пешка может превратиться в ладью, слона или коня.',
        'White moves first. d1 and d8 start empty. Rooks, bishops, knights and pawns move and capture as in chess. A pawn can promote to a rook, bishop or knight.')}</p>
    <h3>{t('Пропуски', 'Passes')}</h3>
    <p>{t('У каждого один пропуск на старте. За один пропуск посол прыгает на две клетки по горизонтали или вертикали через чужую обычную фигуру. Она остаётся на месте, клетка за ней должна быть свободна. Пропуски копятся. В конце каждой десятой пары ходов обе стороны получают по одному.',
      'Each side starts with one pass. Spend one to jump two squares along a rank or file over an ordinary enemy piece. That piece stays put and the landing square must be empty. Passes accumulate. Both sides gain one at the end of every tenth pair of turns.')}</p>
    {typeof deportationAfter === 'number' && <>
      <h3>{t('Депортация', 'Deportation')}</h3>
      <p>{t('Право открывается после ', 'The action unlocks after ')}{deportationAfter / 2}
        {t(' полных ходов. Если копить с начала партии, пять пропусков будут после ', ' full turns. If you save every pass, you will have five after ')}
        {FIRST_DEPORTATION_ROUND}{t(' полных ходов.', ' full turns.')}</p>
      <p>{t('Выберите посла, включите депортацию и нажмите на соседнюю чужую фигуру. За пять пропусков она снимается с доски, а посол занимает её клетку. Чужого посла защищает иммунитет. Депортация занимает ход, с прыжком или допуском она не совмещается.',
        'Select your envoy, arm deportation and choose an adjacent enemy piece. For five passes that piece leaves the board and your envoy takes its square. The opposing envoy has immunity. Deportation takes a turn and cannot be combined with a jump or permit.')}</p>
    </>}
    <h3>{t('Бой за выход', 'Contesting an exit')}</h3>
    <p>{t('Выход перекрывают обычные фигуры соперника. Пешка угрожает наискось, а луч останавливается на первой занятой клетке. Посол сам не держит чужой выход под боем. Два оставшихся посла продолжают гонку.',
      'Ordinary enemy pieces can cover an exit. Pawns attack diagonally, and the first occupied square stops a sliding line. An envoy does not cover the opposing exit. Two lone envoys keep racing.')}</p>
    {permit !== undefined && <>
      <h3>{t('Допуск', 'Permit')}</h3>
      <p>{t('Включите допуск перед входом на свой выход. Обычный шаг с допуском стоит ', 'Arm the permit before entering your exit. A normal step with a permit costs ')}
        {passAmount(permit, t)}{t(', прыжок стоит ', ', and a jump costs ')}{passAmount(permit === 2 ? 3 : permit === 3 ? 4 : 5, t)}.
        {' '}{t('Соперник отвечает. Если к началу вашего хода выход атакует максимум одна фигура, вы выигрываете. Две атаки удержат выход. Допуск действует на эту проверку.',
          'Your opponent replies. You win if at most one enemy piece covers the exit at the start of your turn. Two attackers hold the exit. The permit lasts for that check.')}</p>
    </>}
    <h3>{t('Запасной выход', 'Reserve exit')}</h3>
    <p>{t('В этом режиме после двадцатого хода чёрных открываются d7 для белых и d2 для чёрных. Посол должен войти на новую клетку после открытия и встретить свой следующий ход вне боя. Если он уже стоял там, нужно сойти и войти снова.',
      'After Black’s twentieth turn, d7 opens for White and d2 for Black. An envoy must enter after the square opens and begin its next turn there outside enemy attack. An envoy already on the square must step off and enter again.')}</p>
    <h3>{t('Ничья и сдача', 'Draws and resignation')}</h3>
    <p>{t('Ничья наступает, если нет законных ходов, при третьем повторении позиции или после пятидесяти ходов каждой стороны без взятия и без хода пешкой. Для повторения учитываются очередь, взятие на проходе, запасы и время до пополнения. Вдвоём можно согласиться на ничью. После сдачи выигрывает соперник.',
      'Draws occur with no legal move, on the third repetition or after fifty turns per side without a capture or pawn move. Repetition includes the side to move, en passant, both pass supplies and refill timing. Two players can agree to a draw. Resigning gives the other side the win.')}</p>
  </div>
}
