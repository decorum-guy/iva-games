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
const geometry = [
  ['', ''], ['по пешечной диагонали','a forward pawn diagonal'], ['прыжком коня','a knight’s leap'],
  ['по диагонали','a diagonal'], ['по прямой','a rank or file'], ['по прямой или диагонали','a straight or diagonal ray'],
  ['на соседнюю клетку','one square in any direction'],
] as const
export function routeName(piece:number,t:L10n) {
  const [ru,en] = geometry[Math.abs(piece)]
  return t(ru,en)
}
export function entryText(entry:Entry,t:L10n) {
  const m = entry.move
  return pieceName(entry.piece,t) + ' ' + name(m.from) + (entry.captured ? ' × ' : ' → ') + name(m.to)
    + (m.promotion ? ' = ' + pieceName(m.promotion,t) : '') + (entry.check ? '+' : '')
    + (entry.borrowed ? ' · ' + t('чужой удар','borrowed strike') + ' ' + routeName(entry.captured,t) : '')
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
