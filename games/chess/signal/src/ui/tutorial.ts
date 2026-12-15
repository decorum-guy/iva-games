import { applyMove, createGame, geometricallyAttacks, legalMoves, network, pieceAt, square, squareName } from '../core'
import type { GameState, Kind, Move, Side } from '../core'
function fixture(pieces: [Side, Kind, string][]): GameState {
  const s = createGame()
  s.pieces = pieces.map(([color, kind, cell], i) => ({
    id: 'lesson-' + i,
    color,
    kind,
    square: square(cell),
    virgin: false,
  }))
  s.repetition = {}
  return s
}
export const lessons = [
  {
    title: {ru:'Конь не слышит короля',en:'Out of reach'},
    text: {
      ru:'Конь видит пешку d5. Почему её нельзя взять? Проверьте. Затем верните коня под защиту короля. Точки показывают свободные поля для хода.',
      en:'Your knight can reach the d5 pawn. Try taking it. Why can’t you? Move the knight back under the king’s protection. Dots show quiet moves.',
    },
    from:'c3', to:'b1',
    retry: {
      ru:'Без связи конь не может взять пешку. На пустое поле прыгать можно. Найдите поле рядом с королём a1.',
      en:'The knight is cut off, so it can’t capture. It can still jump to an empty square next to the king on a1.',
    },
    success: {
      ru:'У белых 2/2 на связи. Король защищает коня, этого достаточно. Теперь конь снова может брать и давать шах.',
      en:'Both white pieces are online. The king guards the knight, so the knight can capture and give check again.',
    },
    state: () => fixture([
      ['white','king','a1'],['white','knight','c3'],['black','king','h8'],['black','pawn','d5'],
    ]),
  },
  {
    title: {ru:'Ладья передаёт сигнал',en:'The rook relays the signal'},
    text: {
      ru:'Новый пример с той же пешкой. Ладья на c1 видит и короля, и коня. Проверьте, может ли конь взять пешку, даже если на новом поле связь пропадёт.',
      en:'New position, same pawn. The c1 rook sees both king and knight. Can the knight take the pawn even if the jump breaks its link?',
    },
    from:'c3', to:'d5',
    retry: {
      ru:'Перед взятием есть цепь e1–c1–c3. Коню хватит этой связи, чтобы взять пешку d5.',
      en:'The e1–c1–c3 chain exists before the capture. That’s enough for the knight to take the d5 pawn.',
    },
    success: {
      ru:'Взятие прошло. Связь нужна до прыжка. Теперь конь на d5 отрезан. А как со связью у чёрной ладьи на d8?',
      en:'The capture worked. Only the link before the jump mattered. Now the knight on d5 is isolated. What about the black rook on d8?',
    },
    state: () => fixture([
      ['white','king','e1'],['white','rook','c1'],['white','knight','c3'],
      ['black','king','h8'],['black','rook','d8'],['black','pawn','d5'],
    ]),
  },
  {
    title: {ru:'Кто даёт шах?',en:'Who powers the check?'},
    text: {
      ru:'Новая позиция. Ладья a5 бьёт по королю. Выберите её и проследите цепь до чёрного короля. Какой удар конём оборвёт связь?',
      en:'New position. The a5 rook gives check. Select it to trace its path to the black king. Which knight capture cuts that path?',
    },
    from:'h4', to:'f5',
    retry: {
      ru:'Ладья видит слона f5, а слон — короля h7. Ваш конь на связи через ладью h1. Уберите им слона.',
      en:'The rook sees the f5 bishop, which sees the h7 king. The h1 rook connects your knight. Use the knight to take the bishop.',
    },
    success: {
      ru:'Ладья a5 всё ещё смотрит на короля, но без слона не даёт шах. Конь освободил линию h1–h7. Теперь шах у чёрных.',
      en:'The rook on a5 still faces your king, but losing the bishop broke its link. The knight also cleared the way for your rook on h1 to give check on h7.',
    },
    state: () => fixture([
      ['white','king','a1'],['white','rook','h1'],['white','knight','h4'],
      ['black','king','h7'],['black','rook','a5'],['black','bishop','f5'],
    ]),
  },
  {
    title: {ru:'Вся армия на связи',en:'Keep everyone connected'},
    text: {
      ru:'Начало партии. У белых 16/16 на связи. Откройте дорогу любому слону, сохранив все 16. Нажмите на фигуру, чтобы увидеть её связи.',
      en:'It’s move one. All 16 white pieces are connected. Open a path for either bishop without losing a single link to the king. Select a piece to inspect it.',
    },
    from:'b2', to:'b3',
    retry: {
      ru:'На один шаг продвиньте пешку перед конём. Она останется под защитой соседних пешек и освободит диагональ слона.',
      en:'Advance a knight’s pawn one square. Its neighbours still guard it and a bishop gains an open diagonal.',
    },
    success: {
      ru:'Слон может выйти, все 16 фигур на связи. Теперь попробуйте сохранить строй в партии. Победа по-прежнему за тем, кто поставит мат.',
      en:'A bishop has room and all 16 pieces are connected. Try it in a game. Checkmate still wins.',
    },
    state: () => createGame(),
  },
]

export interface SignalFrame {
  index: number
  selected?: number
  move?: Move
  reply?: boolean
  flipped?: boolean
  hidden?: boolean
  retry?: boolean
  hint?: boolean
}
export const firstSignal: SignalFrame = {index:0, selected:square('c3')}
export function signalBoard(frame: SignalFrame) {
  const state = lessons[frame.index].state()
  if (!frame.move) return state
  const moved = applyMove(state,frame.move)
  return frame.reply ? applyMove(moved,{from:square('d8'),to:square('d5')}) : moved
}
export function fitsTask(index: number, move: Move) {
  if (index === 3) return true
  const {from,to} = lessons[index]
  return move.from === square(from) && (move.to === square(to) || (index === 0 && move.to === square('a2')))
}

export function openingReport(state: GameState) {
  const connected = network(state,'white').connected
  const white = state.pieces.filter(p => p.color === 'white')
  const lost = white.filter(p => !connected.includes(p.id)).map(p => squareName(p.square))
  const open = white.some(p => p.kind === 'bishop' && [7,9].some(delta =>
    !pieceAt(state,p.square+delta) && geometricallyAttacks(state,p,p.square+delta)))
  return {lost,open,solved: open && !lost.length}
}
export function readSignalFrame(value: unknown): SignalFrame | null {
  if (typeof value !== 'object' || value === null) return null
  const {index,selected,move,reply,flipped,hidden,retry,hint} = value as SignalFrame
  if (!Number.isInteger(index) || !lessons[index] ||
    [reply,flipped,hidden,retry,hint].some(v => v !== undefined && typeof v !== 'boolean') ||
    (reply && (index !== 1 || !move))) return null
  const frame: SignalFrame = {index,selected,reply,flipped,hidden,retry,hint}
  if (move !== undefined) {
    if (!move || typeof move !== 'object') return null
    const legal = legalMoves(lessons[index].state()).find(m => m.from === move.from && m.to === move.to)
    if (!legal || !fitsTask(index,legal)) return null
    frame.move = legal
  }
  if (selected !== undefined && !pieceAt(signalBoard(frame),selected)) return null
  return frame
}
