import { chessArtUrl } from '@iva-games/chess-table/art-url'
import { file, King, name, opposite, Pawn, Rook, sign } from '@chess-2/engine-sdk/geometry'
import type { Side } from '@chess-2/engine-sdk/geometry'
import { colorName } from '@iva-games/chess-table/controls'
import type { L10n } from '@iva-games/chess-table/controls'
import { imageUrl, pieceLabel } from '@iva-games/chess-table/board'
import { agentSquare, margin } from './rules'
import { objects, stories } from './art'
import { pitches, themes } from './themes'
import type { Event, Game, Result, View } from './types'

export function eventName(e: Event) {
  return (e.move.kind === 'reveal' ? '⇄ ' : '') + name(e.move.from) + (e.captured ? '×' : '–') + name(e.move.to) +
    (e.move.promotion ? '=' + ' PNBRQK'[e.move.promotion] : '') + (e.check ? '+' : '') + (e.price ? ' (+' + e.price + ')' : '')
}
export function boardAt(v: View, after: number) {
  const board = [...v.position.board]
  for (let i = v.history.length - 1; i >= after; i--) {
    const e = v.history[i], { from, to } = e.move
    board[from] = e.piece; board[to] = e.captured
    if (Math.abs(e.piece) === Pawn && e.previousEp === to && file(from) !== file(to) && e.captured) {
      board[to] = 0; board[to - sign(e.side) * 8] = e.captured
    }
    if (Math.abs(e.piece) === King && Math.abs(from - to) === 2) {
      const direction = Math.sign(to - from)
      board[from + direction] = 0; board[from + (direction > 0 ? 3 : -4)] = sign(e.side) * Rook
    }
  }
  return board
}
export function endText(r: Result, t: L10n) {
  const reasons = {
    mate: t('Мат','Checkmate'), lead: t('Отрыв удержан','Lead held'),
    stalemate: t('Пат','Stalemate'), kings: t('Остались два короля','Only the kings remain'),
    repeat: t('Третье повторение','Threefold repetition'), fifty: t('50 ходов каждой стороны без взятия и хода пешкой','Fifty moves each without a capture or pawn move'),
    agreement: t('Соглашение игроков','Draw by agreement'), resignation: t('Соперник сдался','Opponent resigned'),
  }
  return (r.winner ? colorName(r.winner, t) + t(' победили',' win') : t('Ничья','Draw')) + ' · ' + reasons[r.reason]
}
export function SeamPreview({ from, rows, t }: { from: number; rows: Map<number, Set<boolean>>; t: L10n }) {
  return <div className="match-sitter">
    {t('Новый шов','New seam')} · {Array.from(rows, ([row, checks]) => {
      const to = name(row * 8 + file(from))
      let label = to + ' → a' + (row + 1) + ' ↔ h' + (row + 1)
      if (checks.has(true)) label += checks.has(false)
        ? t(' (шах зависит от превращения)',' (check depends on promotion)') : t(' (шах)',' (check)')
      return label
    }).join(' · ')}
  </div>
}

export function Mechanic({ v, viewer, t, ru }: { v: View; viewer: Side; t: L10n; ru: boolean }) {
  const d = v.special
  if (d.game === 'market') return <div className="match-market">
    <div className="match-quotes" aria-label={t('Цены взятия','Capture prices')}>{d.prices.slice(1).map((price,i) =>
      <span key={i} title={pieceLabel(i+1,ru)}><img alt={pieceLabel(i+1,ru)} src={imageUrl(themes[d.game],i+1)} /><b>{price}</b></span>)}</div>
    {d.lead && !v.result && <p className="match-call">{colorName(d.lead,t)} · {t('отрыв','lead')} {margin(d,d.lead)}. {t('У соперника один ответ.','One reply remains.')}</p>}
  </div>
  if (d.game === 'seam') return <div className="match-thread"><i aria-hidden="true"/>{d.row === null ?
    t('Края пока разомкнуты','Edges are closed') : t('Открыт проход','Edges joined') + ' · a' + (d.row+1) + ' ↔ h' + (d.row+1)}</div>
  if (v.result) return <p>{t('Агенты по выбору белых и чёрных','White’s and Black’s recruits')} · {(['white','black'] as const).map(s => d.picks[s] === null ? '—' : name(d.picks[s]!)).join(' / ')}</p>
  const origin = d.picks[viewer]
  if (origin === null) return <p>{d.ready[opposite(viewer)] ? t('Соперник сделал тайный выбор.','The other player has sealed a choice.') : t('Выбор агента скрыт от соперника.','Your recruit is hidden from the opponent.')}</p>
  const at = agentSquare(d, viewer)
  return <div className="match-agent">{d.revealed[viewer] ? t('Ваш агент раскрылся','Your agent has defected') :
    at < 0 ? t('Ваш агент взят','Your agent was captured') : t('Ваш агент','Your agent') + ' · ' + name(at)}</div>
}
export function RulePanel({ game,t }: {game:Game;t:L10n}) {
  const paragraphs = {
    market: [
      t('Начальные цены — пешка 1, конь и слон по 3, ладья 5, ферзь 9. Заберите текущую цену снятой фигуры. Затем поднимите цену этого типа на 1 для обоих игроков.','Prices start at pawn 1, knight and bishop 3 each, rook 5, queen 9. Collect the victim’s current price. Its type then costs one more for both players.'),
      t('Когда вы опережаете на 8 или больше, соперник получает один ответ. Сохранившийся отрыв приносит победу. Мат выигрывает сразу, включая мат в ответ на отрыв.','A lead of at least eight gives your opponent one reply. Holding the lead wins. Checkmate always wins immediately, including on the reply.'),
      t('При превращении со взятием очки даёт снятая фигура. Взятие на проходе оплачивается как одна пешка.','A capture-promotion pays for the captured piece. En passant pays the price of one pawn.'),
    ],
    seam: [
      t('Шов появляется на ряду, где пешка закончила ход без взятия. Старый проход закрывается. Это действует при двойном шаге и превращении без взятия. При взятии шов остаётся на месте.','A pawn move without capture opens its destination rank and closes the old one, including on a double push or a promotion. A capture preserves the open rank.'),
      t('На открытом ряду ладья или ферзь может идти через край в одном направлении до первой преграды. Этим пользуются оба цвета. Шов участвует в шахе и проверке рокировки.','On the open rank either side’s rooks and queens can cross the edge in one direction, up to the first blocker. The seam counts for check and castling safety.'),
    ],
    impostor: [
      t('Каждый тайно выбирает одного из четырёх исходных чужих коней и слонов. Пока тот скрыт, им распоряжается прежний владелец.','Each side secretly chooses an original enemy knight or bishop. Its original owner controls it until defection.'),
      t('Один раз вместо обычного хода переместите агента по его правилам на пустую клетку под защитой другой вашей фигуры. Он сразу становится вашим. Если его взяли до раскрытия, право утрачено.','Once, in place of a normal move, move your agent to an empty square guarded by another of your pieces. It changes colour immediately. If it is captured first the right expires.'),
      t('Переход может снять или дать шах. Для мата и пата учитываются законные переходы действительно выбранного агента.','A defection can answer or give check. Mate and stalemate include every legal defection by the chosen recruit.'),
    ],
  }
  const book = t(game.toUpperCase() + '.md', 'THREE_CHESS_RULES_EN.md#' + game)
  return <><h2>{t('Правила','Rules')}</h2><p>{t(pitches[game][0],pitches[game][1])}</p>
    {paragraphs[game].map(p => <p key={p}>{p}</p>)}
    <p>{t('Белые начинают. Мат приносит победу. Обычные взятия, рокировка, взятие на проходе и выбор при превращении доступны. Пат, третье повторение, 50 ходов каждой стороны без взятия и хода пешкой или соглашение дают ничью.','White starts. Checkmate wins. Ordinary captures, castling, en passant and promotion choices apply. Stalemate, threefold repetition, 100 plies without a capture or pawn move, or agreement draw the game.')}</p>
    <details className="ct-details match-company"><summary>{t('История и фигуры','Story and pieces')}</summary>
      <p>{t(stories[game][0],stories[game][1])}</p>
      <img className="match-cast" src={chessArtUrl('/assets/'+game+'/cast.webp')} alt={t('Шесть фигур по порядку списка','Six figures in the order listed below')}/>
      <dl>{objects[game].map(([ru,en],i)=><div key={en}><dt><img src={imageUrl(themes[game],i+1)} alt=""/>{t(['Пешка','Конь','Слон','Ладья','Ферзь','Король'][i],['Pawn','Knight','Bishop','Rook','Queen','King'][i])}</dt><dd>{t(ru,en)}</dd></div>)}</dl>
    </details>
    <a className="ct-text" href={'https://github.com/decorum-guy/iva-games/blob/main/docs/ideas/' + book} target="_blank" rel="noreferrer">{t('Полные правила и позиции','Full rulebook and studies')}</a></>
}
