import { name } from '@chess-2/engine-sdk/geometry'
import type { L10n } from '@iva-games/chess-table/controls'
import type { Entry, State } from '../core/rules'

const labels = [
  ['', ''], ['Пешка', 'Pawn'], ['Конь', 'Knight'], ['Слон', 'Bishop'],
  ['Ладья', 'Rook'], ['Ферзь', 'Queen'], ['Король', 'King'],
] as const
export const pieceName = (piece: number, t: L10n) => {
  const [ru, en] = labels[Math.abs(piece)]
  return t(ru, en)
}
export function entryText(entry: Entry, t: L10n) {
  const move = entry.move
  const losses = entry.losses.map(loss => pieceName(loss.piece,t) + ' ' + name(loss.at))
  return pieceName(entry.piece, t) + ' ' + name(move.from) + (losses.length ? ' × ' : ' → ') + name(move.to)
    + (move.promotion ? ' = ' + pieceName(move.promotion, t) : '') + (entry.check ? '+' : '')
    + (losses.length ? ' · ' + t('Сняты', 'Removed') + ' ' + losses.join(', ') : '')
}
export function endText(end: NonNullable<State['end']>, t: L10n) {
  switch (end.reason) {
    case 'checkmate': return t('Мат.', 'Checkmate.')
    case 'stalemate': return t('Пат.', 'Stalemate.')
    case 'bare-kings': return t('На доске остались два короля.', 'Only the two kings remain.')
    case 'repetition': return t('Позиция повторилась трижды.', 'The same position occurred three times.')
    case 'quiet': return t('Сто ходов сторон без взятия или движения пешки.', 'One hundred plies without a capture or pawn move.')
    case 'resign': return t('Соперник сдался.', 'The opponent resigned.')
    case 'agreement': return t('Ничья по соглашению.', 'Draw by agreement.')
  }
}
