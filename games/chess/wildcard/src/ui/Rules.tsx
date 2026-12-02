import { RulesText, type RuleSection } from '@iva-games/chess-guide';
import type { CardType } from '../core';
import { CARD_TEXT, RARITIES, cardTactic, tr, type Language } from './text';

export function WildcardRules({ lang }: { lang: Language }) {
  const t = (ru: string, en: string) => tr(lang, ru, en);
  const sections: RuleSection[] = [
    { title: t('Один ход', 'Taking a turn'), lines: [
      t('Белые начинают. Сделайте обычный шахматный ход или сыграйте одну карту из руки. Выберите карту, прочитайте её действие и укажите цели на доске. Пока вы выбираете, посмотрите, останется ли ваш король в безопасности.', 'White starts. Make a regular chess move or play one card from your hand. Select a card, read its effect and choose the targets on the board. Check that the resulting position keeps your king safe.'),
      t('«Карта + ход» объединяет эффект и указанное движение в один ход. Например, «Карантином» закройте пустую клетку сопернику, затем передвиньте свою фигуру. «Весь ход» сразу передаёт очередь сопернику после эффекта. Стоимость указана у каждой карты.', '“Card + move” combines the effect and the specified movement in a single turn. With Quarantine, bar an empty square to your opponent, then move one of your pieces. A “Whole turn” effect hands the turn to your opponent as soon as it resolves. Each card lists its own cost.'),
    ]},
    { title: t('Рука, колода и сброс', 'Hand, deck and discard pile'), lines: [
      t('У каждой стороны своя перемешанная колода и три карты в начале. После каждого третьего полного раунда оба игрока получают по одной карте. В руке помещается пять. При полной руке новая карта уходит в открытый сброс, а пустая колода больше не пополняется.', 'Each side starts with its own shuffled deck and three cards. After every third full round both sides draw one. A hand holds five. If it is full, the drawn card goes to the public discard. An empty deck stays empty.'),
      t('Общая стопка показывает последнюю сыгранную карту. Нажмите на карту в руке, чтобы увидеть редкость, цели и расход хода. У соперника видны только рубашки карт. Число оставшихся в колоде карт и открытый сброс доступны обоим игрокам.', 'The shared pile shows the most recently played card. Select a hand card to inspect its rarity, targets and turn cost. You can only see the backs of your opponent’s cards. Both players can see deck counts and the open discard.'),
    ]},
    { title: t('Ходы фигур и превращение', 'Piece movement and promotion'), lines: [
      t('Ладья ходит по прямой, слон по диагонали, ферзь в обоих направлениях. Их путь должен быть свободен. Конь прыгает буквой Г, король ходит на соседнюю безопасную клетку. Пешка ходит прямо на свободную клетку и берёт по передней диагонали. Из начальной позиции она может пройти две свободные клетки.', 'Rooks move along files and ranks, bishops along diagonals, and queens along either, with a clear path. Knights jump in an L shape. Kings step one square to safety. Pawns advance into empty squares and capture diagonally forward. An unmoved starting pawn may advance two clear squares.'),
      t('Рокируйте с ещё не ходившей ладьёй, если король не ходил, путь свободен и король не стоит, не проходит и не заканчивает под шахом. Взятие на проходе доступно сразу после двойного шага чужой пешки. У последней горизонтали выберите ферзя, ладью, слона или коня. Отдельные карты меняют перемещение по собственным правилам.', 'Castle with an unmoved rook if your king has not moved, the path is clear and the king does not start, cross or finish in check. En passant is available immediately after an enemy pawn’s normal double step. At the last rank, promote to a queen, rook, bishop or knight. Individual cards describe their movement exceptions.'),
    ]},
    { title: t('Шах, заморозка и конец партии', 'Check, freezing and the end of the game'), lines: [
      t('Шах требует ответа ходом или картой. Замороженная фигура занимает клетку, но сама не ходит и не атакует. «Карантин» закрывает вход для соперника, луч атаки проходит через пустую клетку. Если в конце вашего хода эффект истечёт и откроет шах вашему королю, такой ход недоступен.', 'Answer check with a move or card that makes the king safe. A frozen piece occupies its square but cannot move or attack. Quarantine stops the opponent entering a square, while attack lines pass through it. A move is illegal if an effect expiring at its end would expose your king.'),
      t('Если ни один ход и ни одна карта не спасают короля от шаха, это мат. Если ходов нет и шах откроется при ближайшем оттаивании, это тоже поражение. Если шаха нет в обоих случаях, это пат. Два оставшихся короля дают ничью.', 'If no legal move or card gets your king out of check, it is checkmate. With no legal action, a check that appears at the next thaw also loses. If neither check applies, it is stalemate. Bare kings draw.'),
      t('При третьем повторении позиции или после 50 ходов каждой стороны без взятия и хода пешкой можно заявить ничью. Пятое повторение или 75 таких ходов заканчивают партию автоматически. Для повторения учитываются также карты и действующие эффекты. Партию можно завершить сдачей или соглашением о ничьей.', 'Claim a draw on the third repetition or after 50 moves by each side without a capture or pawn move. A fifth repetition or 75 such moves draws automatically. Repetition includes the cards and active effects. A player may resign, or both players may agree to a draw.'),
    ]},
  ];
  return <RulesText language={lang} intro={t('Поставьте мат королю соперника. Карты меняют позицию и позволяют защищаться даже тогда, когда обычные шахматные ходы исчерпаны.', 'Checkmate the opposing king. Cards change the position and can provide a defence when ordinary chess moves run out.')} sections={sections}/>;
}

export function CardCatalogue({ lang, composition }: { lang: Language; composition: Partial<Record<CardType, number>> }) {
  const t = (ru: string, en: string) => tr(lang, ru, en);
  const sections = (Object.keys(CARD_TEXT) as CardType[]).map(id => {
    const card = CARD_TEXT[id], [title, description, cost] = card[lang];
    const copies = composition[id] ?? 0;
    return { title, lines: [RARITIES[lang][card.rarity] + ' · ' + cost + ' · ' + (copies ? t('В вашей колоде ×', 'Copies per side ×') + copies : t('Отсутствует в этой версии колоды', 'Outside this deck version')), description, cardTactic(id, lang)] };
  });
  return <RulesText language={lang} intro={t('Цвет карты обозначает её редкость. Число экземпляров дано на одного игрока в начале этой партии. Сила карты зависит от позиции.', 'Color indicates rarity. The copy count is how many each player starts with in this game. A card’s strength depends on the position.')} sections={sections}/>;
}
