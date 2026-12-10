import { name } from '@chess-2/engine-sdk/geometry'
import type { L10n } from '@iva-games/chess-table/controls'
import type { Entry, State } from '../core/rules'

const labels = [
  ['', ''], ['Пешка', 'Pawn'], ['Конь', 'Knight'], ['Слон', 'Bishop'],
  ['Ладья', 'Rook'], ['Ферзь', 'Queen'], ['Король', 'King'],
] as const
const descriptions = [
  [['', ''], ['', '']],
  [['Ход вперёд, взятие по диагонали.', 'Advance straight, capture diagonally.'], ['Ход по диагонали, взятие прямо.', 'Advance diagonally, capture straight.']],
  [['Прыжок коня.', 'Knight’s leap.'], ['Дальние прямые, как у ладьи.', 'Long straight rays, like a rook.']],
  [['Дальние диагонали. Тихий шаг по прямой.', 'Long diagonals. One quiet step straight.'], ['Прыжок коня.', 'Knight’s leap.']],
  [['Дальние прямые.', 'Long straight rays.'], ['Шаг по прямой или до двух клеток по диагонали.', 'One square straight or up to two diagonally.']],
  [['Дальние прямые и диагонали.', 'Long straight and diagonal rays.'], ['Лучи до двух клеток и прыжок коня.', 'Rays of up to two squares and a knight’s leap.']],
  [['Один шаг в любом направлении.', 'One step in any direction.'], ['Один шаг в любом направлении.', 'One step in any direction.']],
] as const
export const pieceName = (piece: number, t: L10n) => {
  const [ru, en] = labels[Math.abs(piece)]
  return t(ru, en)
}
export function formText(piece: number, light: boolean, t: L10n) {
  const words = descriptions[Math.abs(piece)][light ? 0 : 1]
  return t(words[0], words[1])
}
export function entryText(entry: Entry, t: L10n) {
  const move = entry.move
  return pieceName(entry.piece, t) + ' ' + name(move.from) + (entry.captured ? ' × ' : ' → ') + name(move.to)
    + (move.promotion ? ' = ' + pieceName(move.promotion, t) : '') + (entry.check ? '+' : '')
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
