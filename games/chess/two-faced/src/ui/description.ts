import { King, name, opposite, sign } from '@chess-2/engine-sdk/geometry'
import type { L10n } from '@iva-games/chess-table/controls'
import { checked, isLight, play, pseudoFrom, reach } from '../core/rules'
import type { Entry, Position, State } from '../core/rules'

const labels = [
  ['', ''], ['Пешка', 'Pawn'], ['Конь', 'Knight'], ['Слон', 'Bishop'],
  ['Ладья', 'Rook'], ['Ферзь', 'Queen'], ['Король', 'King'],
] as const
const leap = ['Прыжок буквой Г. Две клетки по прямой и одна вбок. Фигуры по пути можно перепрыгнуть.', 'Leap in an L shape, two squares in one direction and one across. Pieces in between do not block the leap.'] as const
const straight = ['По горизонтали или вертикали на любую дальность.', 'Any distance horizontally or vertically.'] as const
const kingStep = ['На одну соседнюю клетку, если король останется в безопасности.', 'One square in any direction where the king will be safe.'] as const
const descriptions = [
  [['', ''], ['', '']],
  [['Шаг на одну пустую клетку прямо вперёд. Берёт на одну клетку по передней диагонали.', 'Step one square straight forward into an empty square. Capture one square diagonally forward.'], ['Шаг на одну пустую клетку по передней диагонали. Берёт на одну клетку прямо вперёд.', 'Step into an empty square one square diagonally forward. Capture one square straight forward.']],
  [leap, straight],
  [['По диагонали на любую дальность. Ещё можно шагнуть по горизонтали или вертикали на соседнюю пустую клетку, без взятия.', 'Any distance diagonally. You can also take one step horizontally or vertically into an empty square, without capturing.'], leap],
  [straight, ['Одна клетка по горизонтали или вертикали либо до двух клеток по диагонали.', 'One square horizontally or vertically, or up to two squares diagonally.']],
  [['По горизонтали, вертикали или диагонали на любую дальность.', 'Any distance horizontally, vertically or diagonally.'], ['До двух клеток по горизонтали, вертикали или диагонали. Ещё можно прыгнуть буквой Г через другие фигуры.', 'Up to two squares horizontally, vertically or diagonally. You can also leap in an L shape over other pieces.']],
  [kingStep, kingStep],
] as const
export const pieceName = (piece: number, t: L10n) => {
  const [ru, en] = labels[Math.abs(piece)]
  return t(ru, en)
}
export function formText(piece: number, light: boolean, t: L10n) {
  const words = descriptions[Math.abs(piece)][light ? 0 : 1]
  return t(words[0], words[1])
}
export const formMark = (light: boolean) => light ? '⚪' : '⚫'
export const formName = (light: boolean, t: L10n) => light ? t('Светлая клетка', 'Light square') : t('Тёмная клетка', 'Dark square')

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
    case 'quiet': return t('Сто полуходов без взятия или движения пешки.', 'One hundred plies without a capture or pawn move.')
    case 'resign': return t('Соперник сдался.', 'The opponent resigned.')
    case 'agreement': return t('Ничья по соглашению.', 'Draw by agreement.')
  }
}

function attackers(board: number[], target: number, side: Position['turn']) {
  return board.flatMap((piece, at) => piece * sign(side) > 0 && reach(board, at).includes(target) ? [at] : [])
}
function figures(board: number[], squares: number[], t: L10n) {
  return squares.map(at => pieceName(board[at], t).toLowerCase() + ' ' + name(at)).join(', ')
}
export function noMoveReason(position: Position, from: number, t: L10n) {
  const { board, turn } = position
  const king = board.indexOf(sign(turn) * King)
  const candidates = pseudoFrom(position, from)
  if (!candidates.length) return t('В этой форме у фигуры нет доступной цели.', 'This piece has no available destination in its current form.')
  if (checked(position)) return t('Король под шахом. Ни один ход этой фигуры не снимает шах.', 'The king is in check. None of this piece’s moves resolves the check.')
  if (from !== king) {
    const lifted = board.slice()
    lifted[from] = 0
    const [pinner] = attackers(lifted, king, opposite(turn))
    if (pinner !== undefined) {
      const p = pieceName(board[pinner], t) + ' ' + name(pinner)
      return t(`Связка. ${p} даст шах королю ${name(king)}, если освободить ${name(from)}.`, `Pinned. Moving off ${name(from)} exposes the king on ${name(king)} to the ${p.toLowerCase()}.`)
    }
  }
  return t('После каждого возможного хода король окажется под шахом.', 'Every possible move would leave the king in check.')
}
export function mateExplanation(position: Position, t: L10n) {
  const { board, turn } = position, enemy = opposite(turn)
  const king = board.indexOf(sign(turn) * King)
  const checks = attackers(board, king, enemy)
  const intro = t(`Король ${name(king)} под шахом.`, `The king on ${name(king)} is in check.`)
  const checking = checks.map(at => `${pieceName(board[at], t)} ${name(at)} · ${formMark(isLight(at))} ${formName(isLight(at), t).toLowerCase()}. ${formText(board[at], isLight(at), t)}`)
  const blocked: string[] = []
  const threats = new Map<string, string[]>()
  for (const to of reach(board, king)) {
    if (board[to] * sign(turn) > 0) { blocked.push(name(to)); continue }
    const next = play(position, { from: king, to }).board
    const defended = figures(next, attackers(next, to, enemy), t)
    if (!defended) continue
    const group = threats.get(defended) ?? []
    group.push(name(to)); threats.set(defended, group)
  }
  return { intro, checking, blocked: blocked.sort(), threats: Array.from(threats, ([pieces, squares]) => ({ pieces, squares: squares.sort() })) }
}
