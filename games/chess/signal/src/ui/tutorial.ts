import { createGame, square } from '../core'
import type { GameState, Kind, Side } from '../core'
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
    title: { ru: 'Верните связь', en: 'Restore the connection' },
    text: {
      ru: 'Без связи фигура может идти на свободную клетку, но не брать. Переведите коня c3 на b1 — рядом с королём он снова подключится.',
      en: 'A disconnected piece can move to an empty square, but cannot capture. Move the knight from c3 to b1, beside its king, to reconnect.',
    },
    from: 'c3',
    to: 'b1',
    success: {
      ru: 'Связь восстановлена. Теперь конь может брать и давать шах.',
      en: 'Connection restored. The knight can now capture and give check.',
    },
    state: () =>
      fixture([
        ['white', 'king', 'a1'],
        ['white', 'knight', 'c3'],
        ['black', 'king', 'h8'],
        ['black', 'pawn', 'h7'],
      ]),
  },
  {
    title: { ru: 'Атакуйте по цепочке', en: 'Attack through the chain' },
    text: {
      ru: 'Король связан с ладьёй, ладья — с конём. Возьмите пешку d5 конём c3. Подключение нужно до взятия.',
      en: 'The king links to the rook; the rook links to the knight. Capture d5 with the knight on c3. Connection is needed before the capture.',
    },
    from: 'c3',
    to: 'd5',
    success: {
      ru: 'Взятие законно. На d5 конь потерял связь — следующее взятие потребует её вернуть.',
      en: 'A legal capture. The knight lost contact on d5; it needs a connection before capturing again.',
    },
    state: () =>
      fixture([
        ['white', 'king', 'e1'],
        ['white', 'rook', 'c1'],
        ['white', 'knight', 'c3'],
        ['black', 'king', 'h8'],
        ['black', 'pawn', 'd5'],
      ]),
  },
  {
    title: { ru: 'Отключите шах', en: 'Disconnect a check' },
    text: {
      ru: 'Ладья a5 даёт шах через связного f5. Возьмите слона f5 конём h4: ладья потеряет связь, и шах исчезнет.',
      en: 'The rook on a5 gives check through its relay on f5. Capture that bishop with the knight on h4 to disconnect the rook and escape check.',
    },
    from: 'h4',
    to: 'f5',
    success: {
      ru: 'Шах снят через разрыв сети. Ваша ладья на h1 теперь сама даёт шах.',
      en: 'The broken network removes the check. Your rook on h1 now gives check itself.',
    },
    state: () =>
      fixture([
        ['white', 'king', 'a1'],
        ['white', 'rook', 'h1'],
        ['white', 'knight', 'h4'],
        ['black', 'king', 'h7'],
        ['black', 'rook', 'a5'],
        ['black', 'bishop', 'f5'],
      ]),
  },
  {
    title: { ru: 'Сохраняйте строй', en: 'Keep your formation' },
    text: {
      ru: 'В начале вся армия подключена. Сыграйте e2–e4 и откройте линии своим фигурам. Победа — мат, как в обычных шахматах.',
      en: 'Your entire army starts connected. Play e2–e4 to open lines for your pieces. Checkmate still wins the game.',
    },
    from: 'e2',
    to: 'e4',
    success: {
      ru: 'Готово. Выберите фигуру и включите «Связи», чтобы увидеть её сеть. Можно начинать партию.',
      en: 'Ready. Select a piece and turn on Links to inspect its network. You can start a game.',
    },
    state: () => createGame(),
  },
]
