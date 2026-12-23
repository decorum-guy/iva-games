import { Chess, type Move } from 'chess.js'
import { code, play } from './core.ts'
import { type Assessment, type Grade } from './review.ts'
import { soundDefence, targets, type Trap } from './tactics.ts'
import { worth } from './human.ts'
import type { Line } from './engine.ts'
export const marks: Record<Grade, string> = {
  Brilliant: '!!',
  Great: '!',
  Best: '★',
  Excellent: '✓',
  Good: '+',
  Inaccuracy: '?!',
  Mistake: '?',
  Blunder: '??',
  Miss: '×',
}
export const names: Record<Grade, string> = {
  Brilliant: 'Блестящий',
  Great: 'Сильный',
  Best: 'Лучший',
  Excellent: 'Отличный',
  Good: 'Хороший',
  Inaccuracy: 'Неточность',
  Mistake: 'Ошибка',
  Blunder: 'Зевок',
  Miss: 'Упущен шанс',
}
export const keyMove = (a: Assessment) =>
  a &&
  (a.trap ||
    a.grade === 'Brilliant' ||
    a.grade === 'Great' ||
    a.grade === 'Blunder' ||
    a.grade === 'Miss' ||
    a.grade === 'Mistake')
export function run(fen: string, pv: string[]) {
  const b = new Chess(fen),
    moves: Move[] = []
  for (const u of pv) {
    try {
      moves.push(play(b, u))
    } catch {
      break
    }
  }
  return moves
}
export function score(l: Line, white: boolean) {
  if (l.mate) return (l.mate > 0 === white ? '+' : '−') + 'M' + Math.abs(l.mate)
  const n = l.cp * (white ? 1 : -1)
  return (n > 0 ? '+' : n < 0 ? '−' : '') + (Math.abs(n) * 0.01).toFixed(2)
}
export function accuracy(rows: Assessment[]) {
  if (!rows.length) return '—'
  return Math.round((rows.reduce((sum, a) => sum + Math.exp(-5.4 * a.loss), 0) * 100) / rows.length) + '%'
}
export function turningPoint(moves: Move[], ass: Assessment[]) {
  const traps = ass.findIndex((a) => a?.trap)
  if (traps !== -1) return traps
  return ass.reduce(
    (best, a, i) => (a.loss > (ass[best]?.loss || 0) ? i : best),
    Math.max(0, moves.length - 1),
  )
}
type Translator = (ru: string, en: string) => string
export function reveal(m: Move, trap: Trap, t: Translator) {
  const [bait, counter, ...line] = run(m.after, trap.bait.pv)
  if (!bait || !counter) return ''
  const board = new Chess(bait.after)
  const hit = [...targets(bait)].sort((a, b) => worth[board.get(b)!.type] - worth[board.get(a)!.type])
  const target = hit[0] && board.get(hit[0])?.type
  const reason = bait.captured
    ? t(
        bait.san + ' забирает ' + victims[bait.captured][0] + '.',
        bait.san + ' takes the ' + victims[bait.captured][1] + '.',
      )
    : target
      ? t(
          bait.san + ' нападает на ' + victims[target][0] + ' на ' + hit[0] + '.',
          bait.san + ' attacks the ' + victims[target][1] + ' on ' + hit[0] + '.',
        )
      : bait.san.includes('+')
        ? t(bait.san + ' даёт шах.', bait.san + ' gives check.')
        : t('Если сыграть ' + bait.san + '…', 'After ' + bait.san + '…')
  const board2 = new Chess(counter.after)
  for (const sq of targets(counter)) {
    const victim = board2.get(sq)!
    if (victim.type === 'k' || !['b', 'r', 'q'].includes(counter.piece)) continue
    const x = new Chess(counter.after)
    x.remove(sq)
    const king = x
      .board()
      .flat()
      .find((p) => p && p.color !== counter.color && p.type === 'k')
    if (
      king &&
      x.attackers(king.square, counter.color).includes(counter.to) &&
      !board2.attackers(king.square, counter.color).includes(counter.to)
    ) {
      return (
        reason +
        t(
          ' Но ' + counter.san + ' связывает ' + victims[victim.type][0] + ' на ' + sq + ' с королём.',
          ' But ' + counter.san + ' pins the ' + victims[victim.type][1] + ' on ' + sq + ' to the king.',
        )
      )
    }
  }
  const mate = [counter, ...line].find((v) => v.san.endsWith('#'))
  if (mate)
    return (
      reason +
      t(' В этом варианте ' + mate.san + ' ставит мат.', ' The line ends in mate with ' + mate.san + '.')
    )
  return reason + ' ' + idea([counter, ...line], t)
}
export function trapStory(moves: Move[], rows: Assessment[], i: number, t: Translator) {
  const trap = rows[i]?.trap
  const next = moves[i + 1]
  if (!trap || !next) return ''
  const played = code(next),
    best = trap.defences[0]
  if (soundDefence(trap, played, rows[i + 1]?.actual.cp)) {
    return t(next.san + ' — точная защита.', next.san + ' avoids the trap.')
  }
  const bad = trap.bait.pv
  const punish = run(next.after, [bad[1]])[0]
  const also = rows[i + 1]?.actual.pv[1] === bad[1] && rows[i + 1].actual.cp < best.cp - 140
  if (played !== bad[0] && !also)
    return rows[i + 1]
      ? t('В партии сыграно иначе — ', 'A different reply was played, ') + next.san + '.'
      : ''
  const start = next.san + t(' попался в ловушку. ', ' fell for the trap. ')
  const follow = moves[i + 2]
  if (!follow || !punish) return start
  if (code(follow) === bad[1]) return start + t('Последовало ', 'Then came ') + follow.san + '.'
  if (rows[i + 2]?.deep && rows[i + 2].loss > 0.08)
    return (
      start +
      t(
        'Вместо ' + follow.san + ' сильнее было ',
        'The chance was missed. Stronger than ' + follow.san + ' was ',
      ) +
      punish.san +
      '.'
    )
  return start + t('Ответ в партии — ', 'The reply was ') + follow.san + '.'
}
const victims = {
  q: ['ферзя', 'queen'],
  r: ['ладью', 'rook'],
  b: ['слона', 'bishop'],
  n: ['коня', 'knight'],
  p: ['пешку', 'pawn'],
  k: ['короля', 'king'],
}
function idea(l: Move[], t: Translator) {
  const m = l[0]
  if (!m) return ''
  if (m.san.includes('#')) return m.san + t(' ставит мат.', ' is checkmate.')
  if (m.promotion)
    return t('После ' + m.san + ' пешка превращается.', 'The pawn promotes with ' + m.san + '.')
  if (m.san.startsWith('O-O'))
    return t('После рокировки ладья выходит в игру.', 'Castling brings the rook into play.')
  if (m.captured) {
    const v = victims[m.captured],
      again = l[1]?.to === m.to && l[1]?.captured
    if (again)
      return t(m.san + ' ведёт к размену на ' + m.to + '.', m.san + ' leads to a trade on ' + m.to + '.')
    return t(m.san + ' забирает ' + v[0] + '.', m.san + ' takes the ' + v[1] + '.')
  }
  const b = new Chess(m.after)
  const hit = [...targets(m)].sort((a, c) => worth[b.get(c)!.type] - worth[b.get(a)!.type])
  if (hit.length >= 2)
    return t(
      m.san + ' атакует сразу ' + hit.slice(0, 2).join(' и ') + '.',
      m.san + ' attacks both ' + hit.slice(0, 2).join(' and ') + '.',
    )
  if (m.san.includes('+'))
    return t(m.san + ' даёт шах. На шах нужно ответить.', m.san + ' gives check and forces a reply.')
  if (hit.length) return t(m.san + ' нападает на ' + hit[0] + '.', m.san + ' attacks ' + hit[0] + '.')
  if (new Chess(m.before).isAttacked(m.from, b.turn()) && !b.isAttacked(m.to, b.turn()))
    return t(m.san + ' уводит фигуру из-под удара.', m.san + ' moves out of danger.')
  const central = 'cdef'.includes(m.to[0]) && '3456'.includes(m.to[1])
  if (central)
    return t(m.san + ' усиливает присутствие в центре.', m.san + ' builds a presence in the centre.')
  if (m.piece === 'p') {
    const files = ['abcdefgh'[m.to.charCodeAt(0) - 98], 'abcdefgh'[m.to.charCodeAt(0) - 96]]
      .filter(Boolean)
      .map((f) => f + (Number(m.to[1]) + (m.color === 'w' ? 1 : -1)))
    return t(
      m.san + ' берёт под контроль ' + files.join(' и ') + '.',
      m.san + ' controls ' + files.join(' and ') + '.',
    )
  }
  if (l[2])
    return t(
      'После ' + m.san + ' на ' + l[1].san + ' можно ответить ' + l[2].san + '.',
      'After ' + m.san + ' and ' + l[1].san + ' there is ' + l[2].san + '.',
    )
  return t('Сравните позицию до и после ' + m.san + '.', 'Compare the board before and after ' + m.san + '.')
}
export function explain(m: Move, a: Assessment, t: Translator) {
  const best = run(m.before, a.best.pv),
    played = run(m.before, a.actual.pv)
  if (!best.length) return ''
  if (a.offer) {
    const [bait, counter] = run(m.after, a.offer.pv)
    if (bait && counter)
      return t(
        'Жертва работает. На ' + bait.san + ' есть ' + counter.san + '.',
        'The sacrifice works. Answer ' + bait.san + ' with ' + counter.san + '.',
      )
  }
  if (a.actual.mate && a.actual.mate > 0 && a.actual.mate === 1)
    return t('Королю некуда уйти. Мат.', 'The king has no escape. Checkmate.')
  if (a.trap) return reveal(m, a.trap, t)
  if (a.loss >= 0.04 && played[1]) {
    const why = idea(played.slice(1), t)
    if (best[0].captured && !played[1].captured)
      return t(
        'Лучше ' +
          best[0].san +
          ' — так можно забрать ' +
          victims[best[0].captured][0] +
          ' на ' +
          best[0].to +
          '.',
        'Better was ' +
          best[0].san +
          ', taking the ' +
          victims[best[0].captured][1] +
          ' on ' +
          best[0].to +
          '.',
      )
    return t('Сильнее ' + best[0].san + '. ' + why, 'Better was ' + best[0].san + '. ' + why)
  }
  return idea(played, t)
}
