import { createInitialState, createPosition, isInCheck } from '../core'
import type { GameState, Piece, Square } from '../core/types'
import { fixed, move } from './lessonTypes'
import type { Copy, Lesson } from './lessonTypes'
import { bishopPromotionReaction, TEACHING_BEATS } from './teachingCopy'

const copy = (ru: string, en: string): Copy => ({ ru, en })
const at = (state: GameState, square: Square): Piece | undefined =>
  state.pieces.find(piece => piece.square === square)
const kings = [
  { side: 'white', type: 'king', square: 'h1' },
  { side: 'black', type: 'king', square: 'a8' },
] as const

const lessonPositions: readonly Lesson[] = [
  {
    id: 'first-capture',
    title: copy('Первое взятие', 'First capture'),
    positions: [{
      setup: createInitialState,
      steps: [
        {
          id: 'open-with-e4', kind: 'move', moves: [move('e2', 'e4')],
          text: copy(
            'Вы играете белыми. Цель — мат. Займите центр пешкой в два шага. Метки показывают пешку и цель.',
            'You have White. Win by checkmate. Claim the centre with a two-square pawn move. The markers show the pawn and its destination.',
          ),
        },
        {
          id: 'black-pawn-d5', kind: 'script', move: move('d7', 'd5'),
          text: copy(
            'Чёрные тоже хотят центр. С d5 их пешка нападёт на вашу. Можно ли будет её взять?',
            'Black wants the centre too. From d5 their pawn will attack yours. Can you take it first?',
          ),
        },
        {
          id: 'capture-and-roll', kind: 'move', moves: [move('e4', 'd5')], roll: fixed(4, 'e4', 'd5'),
          expect: events => events.some(event => event.type === 'reaction' && event.face === 4),
          text: copy(
            'Пешки напали друг на друга. Возьмите чёрную пешку по диагонали. После первого взятия кубик покажет, как ваша пешка его пережила.',
            'The pawns attack each other. Capture diagonally. After this first capture, a die roll shows how your pawn reacts.',
          ),
        },
        {
          id: 'faces-and-material', kind: 'read',
          hud: 'captures',
          text: copy(
            'Под вашим именем появилась взятая пешка. Знак +1 означает, что на доске у вас на пешку больше. Для победы всё ещё нужен мат.',
            'The pawn you took appears below your name. The +1 means you have an extra pawn on the board. You still need checkmate to win.',
          ),
          detail: copy(
            'Значки показывают взятые вами вражеские фигуры. Число рядом показывает перевес. Пешка стоит 1, конь и слон по 3, ладья 5, ферзь 9. Их состояния и расположение в этот подсчёт не входят.',
            'The icons show enemy pieces you have captured. The number compares what’s still on the board. A pawn is worth 1, a knight or bishop 3, a rook 5 and a queen 9. It does not account for their states or positions.',
          ),
        },
      ],
    }],
  },
  {
    id: 'guilt',
    title: copy('Вина', 'Guilt'),
    positions: [{
      setup: () => createPosition({ pieces: [
        { side: 'white', type: 'king', square: 'h1' },
        { side: 'black', type: 'king', square: 'c8' },
        { side: 'white', type: 'rook', square: 'c3' },
        { side: 'white', type: 'rook', square: 'c1' },
        { side: 'black', type: 'pawn', square: 'c4' },
        { side: 'black', type: 'pawn', square: 'd4' },
      ] }),
      steps: [
        {
          id: 'guilt-roll', kind: 'move', moves: [move('c3', 'c4')], roll: fixed(2, 'c3', 'c4'),
          expect: (_, state) => at(state, 'c4')?.affliction === 'guilt' && !isInCheck(state, 'black'),
          text: copy(
            'Передняя ладья может взять пешку и выйти на одну линию с королём. Возьмите пешку. Получится ли шах?',
            'Your front rook can capture a pawn and face the king down the file. Take the pawn. Will that give check?',
          ),
        },
        {
          id: 'guilty-still-blocks', kind: 'script', move: move('c8', 'c7'),
          text: copy(
            'Чёрный король смело идёт по линии двух ладей. Передняя не бьёт, а задней она заслоняет путь.',
            'Black’s king can walk down a file with two rooks. The front one cannot attack and it blocks the one behind it.',
          ),
          detail: copy(
            'Ладья c4 не даёт шаха, но закрывает линию другой белой ладье на c1. Поэтому король может подойти по той же вертикали.',
            'The rook on c4 gives no check but still blocks the other white rook on c1. The king can therefore approach along the same file.',
          ),
        },
        {
          id: 'guilt-forbids-capture', kind: 'illegal', move: move('c4', 'd4'), reason: 'guiltCapture',
          text: copy(
            'Рядом с ладьёй есть ещё одна чёрная пешка. Проверьте, может ли ладья с виной её взять.',
            'Another black pawn is right beside your rook. Try to take it while the rook feels guilty.',
          ),
        },
        {
          id: 'guilt-quiet-move', kind: 'move', moves: [move('c4', 'c5')],
          expect: (_, state) => at(state, 'c5')?.affliction === 'guilt',
          text: copy(
            'Ладья всё ещё может перекрывать путь королю. Подвиньте её на пустую клетку вперёд. Шаха не будет.',
            'The rook can still stand in the king’s way. Move it one square forward onto an empty square. The king stays out of check.',
          ),
        },
      ],
    }],
  },
  {
    id: 'devastation-mercy',
    title: copy('Опустошение и милосердие', 'Devastation and mercy'),
    positions: [
      {
        setup: () => createPosition({ pieces: [
          ...kings, { side: 'white', type: 'rook', square: 'c3' },
          { side: 'black', type: 'pawn', square: 'c4' },
        ] }),
        steps: [
          {
            id: 'devastation-roll', kind: 'move', moves: [move('c3', 'c4')], roll: fixed(1, 'c3', 'c4'),
            expect: (_, state) => at(state, 'c4')?.devastationDue === state.turnSerial + 6,
            text: copy(
              'Снова ладья берёт пешку. Сможет ли она потом хотя бы сдвинуться, если выпадет единица? Сделайте взятие.',
              'Try the same rook capture. If you roll a one, will your rook even be able to move afterwards?',
            ),
          },
          {
            id: 'inspect-countdown', kind: 'inspect', square: 'c4',
            focus: { square: 'c4', subject: 'countdown' },
            text: copy(
              'У синей ладьи появился счётчик. Нажмите на неё, чтобы узнать, сколько ходов есть на спасение.',
              'A countdown has appeared on the blue rook. Select it to see how much time you have to rescue it.',
            ),
            detail: copy(
              'Цикл — по одному следующему ходу каждой стороны. Ход, в котором ладья получила опустошение, не считается. До исчезновения — 3 цикла, то есть 6 ходов игроков. Это не время на часах.',
              'A cycle is one subsequent turn by each side. The turn that caused devastation does not count. Removal takes three cycles, or six turns. Only turns count.',
            ),
          },
          {
            id: 'one-turn-half-cycle', kind: 'script', move: move('a8', 'b8'),
            expect: (_, state) => at(state, 'c4')?.devastationDue === state.turnSerial + 5,
            text: copy(
              'Чёрные передвинут короля. Это только половина пары. Посмотрим, почему на ладье всё ещё будет 3.',
              'Black will move the king. That is only half a pair of turns. Watch why the rook’s counter will still show 3.',
            ),
          },
          {
            id: 'devastated-immobile', kind: 'illegal', move: move('c4', 'c5'), reason: 'devastated',
            text: copy(
              'В прошлый раз ладья могла уйти на пустое поле. Попробуйте тот же шаг вперёд при опустошении.',
              'The guilty rook could move to an empty square. Try that same step forward with a devastated rook.',
            ),
          },
        ],
      },
      {
        setup: () => createPosition({ pieces: [
          ...kings, { side: 'white', type: 'rook', square: 'c3' },
          { side: 'black', type: 'knight', square: 'c4', affliction: 'devastated', devastationDue: 6 },
        ] }),
        steps: [
          {
            id: 'mercy-capture', kind: 'move', moves: [move('c3', 'c4')],
            expect: (events, state) => events.some(event => event.type === 'capture' && event.kind === 'mercy')
              && at(state, 'c4')?.captureReaction === 'unassigned'
              && !events.some(event => event.type === 'reaction'),
            text: copy(
              'Теперь замерла чужая фигура. Возьмите синего коня ладьёй. Такое взятие называют милосердным.',
              'Now it’s an enemy piece that has frozen. Take the blue knight with your rook. This is called a mercy capture.',
            ),
            detail: copy(
              'При милосердном взятии текущее состояние не меняется, а взятие засчитывается. Так конь тоже расходует своё первое взятие без броска. Опустошённого слона брать по-прежнему опасно.',
              'A mercy capture leaves the current state unchanged but still counts as a capture. This matters for a knight’s first capture and the bloodlust threshold. A devastated bishop follows the bishop-capture rule instead.',
            ),
          },
        ],
      },
      {
        setup: () => createPosition({ turnSerial: 4, pieces: [
          ...kings, { side: 'white', type: 'pawn', square: 'g2' },
          { side: 'white', type: 'rook', square: 'c4', affliction: 'devastated', devastationDue: 6 },
          { side: 'black', type: 'pawn', square: 'b7' },
        ] }),
        steps: [
          {
            id: 'near-expiry', kind: 'move', moves: [move('g2', 'g3')],
            expect: (_, state) => at(state, 'c4')?.devastationDue === state.turnSerial + 1,
            text: copy(
              'У ладьи осталась одна пара ходов. Сыграйте пешкой вместо спасения ладьи и проследите за перевесом +5.',
              'The rook has one pair of turns left. Push the pawn instead of rescuing the rook and watch your +5 advantage.',
            ),
          },
          {
            id: 'self-removal', kind: 'script', move: move('a8', 'b8'),
            expect: events => events.some(event => event.type === 'remove' && event.piece.square === 'c4')
              && !events.some(event => event.type === 'capture'),
            text: copy(
              'Король чёрных далеко от ладьи. Его ход исчерпает срок её спасения. Проверьте, кому засчитают взятие.',
              'Black’s king is far away from the rook. Its move will use up the last turn. Who will get credit for the rook?',
            ),
          },
          {
            id: 'removal-material-only', kind: 'read',
            hud: 'material',
            text: copy(
              'Ладья исчезла сама. Перевес +5 пропал. Чёрные ничего не брали, поэтому в их ряду ладьи нет.',
              'The rook disappeared on its own. Your +5 is gone. Black captured nothing, so there’s no rook in their row.',
            ),
          },
        ],
      },
    ],
  },
  {
    id: 'bishop-help',
    title: copy('Помощь слона', 'Help from a bishop'),
    positions: [
      {
        setup: () => createPosition({ pieces: [
          ...kings, { side: 'white', type: 'bishop', square: 'c1' },
          { side: 'white', type: 'rook', square: 'e4', affliction: 'guilt',
            captureReaction: 'guilt', capturesSinceRebirth: 1 },
          { side: 'white', type: 'knight', square: 'f4', affliction: 'devastated', devastationDue: 6 },
          { side: 'black', type: 'pawn', square: 'e6' },
          { side: 'black', type: 'pawn', square: 'c5' },
        ] }),
        steps: [
          {
            id: 'start-two-cures', kind: 'move', moves: [move('c1', 'e3')],
            expect: (_, state) => at(state, 'e4')?.cureArmedAt === state.turnSerial
              && at(state, 'f4')?.cureArmedAt === state.turnSerial,
            text: copy(
              'Ваш слон — лекарь. Он помогает на восьми соседних полях. Поставьте его рядом и с ладьёй, и с замершим конём.',
              'Your bishop is a healer. It helps allies on all eight neighbouring squares. Move it next to both the rook and the frozen knight.',
            ),
            detail: copy(
              'Слон помогает всем своим фигурам на восьми соседних клетках, включая диагональные. Пока он их лечит, вы можете ходить другими фигурами.',
              'A bishop helps every allied piece on the eight adjacent squares, including diagonals. You may move other pieces while it heals them.',
            ),
          },
          {
            id: 'cure-opposing-turn', kind: 'script', move: move('a8', 'b8'),
            text: copy(
              'Чёрный король отходит. Слон остаётся рядом с обоими. Сейчас пройдёт первая половина лечения.',
              'Black’s king moves away. The bishop stays beside both patients for the first half of their recovery.',
            ),
          },
          {
            id: 'cure-two-pieces', kind: 'move', moves: [move('h1', 'g1')],
            expect: events => events.filter(event => event.type === 'cure' && event.cause === 'bishop').length === 2,
            text: copy(
              'Завершите лечение ходом своего короля. Если увести слона от подопечного, тому придётся ждать заново.',
              'Move your king to finish the cure. If the bishop leaves a patient’s side, that patient loses all progress.',
            ),
          },
          {
            id: 'cure-complete', kind: 'script', move: move('b8', 'a8'),
            text: copy(
              'Ладья и конь снова в строю. Чёрный король вернётся в угол и оставит пешку на диагонали слона.',
              'The rook and knight are back in action. Black’s king returns to the corner, leaving a pawn on your bishop’s diagonal.',
            ),
          },
          {
            id: 'bishop-pacifism', kind: 'illegal', move: move('e3', 'c5'), reason: 'bishopCapture',
            text: copy(
              'На диагонали слона стоит чёрная пешка. Проверьте, может ли лекарь сам взять её.',
              'A black pawn is on the bishop’s diagonal. Try to capture it with your healer.',
            ),
          },
          {
            id: 'remembered-guilt', kind: 'move', moves: [move('e4', 'e6')],
            expect: events => events.some(event => event.type === 'reaction' && event.cause === 'memory'
              && event.affliction === 'guilt'),
            text: copy(
              'После лечения ладья снова может брать. Возьмите дальнюю пешку. Вспомнит ли ладья прежнюю вину?',
              'Your rook can capture again after treatment. Take the pawn further up the file. Will the old guilt return?',
            ),
          },
        ],
      },
      {
        setup: () => createPosition({ pieces: [
          ...kings, { side: 'white', type: 'knight', square: 'f3' },
          { side: 'black', type: 'bishop', square: 'e5' },
        ] }),
        steps: [
          {
            id: 'bishop-capture-cost', kind: 'move', moves: [move('f3', 'e5')],
            expect: (events, state) => events.some(event => event.type === 'reaction' && event.cause === 'bishop')
              && at(state, 'e5')?.affliction === 'devastated' && at(state, 'e5')?.captureReaction === 'unassigned',
            text: copy(
              'Обычно конь берёт первый раз без броска. Проверьте цену исключения. Возьмите чужого слона.',
              'A knight usually gets its first capture without a roll. Take the enemy bishop to see the cost of the exception.',
            ),
            detail: copy(
              'Взятие слона вызывает опустошение без броска. Даже если слон сам опустошён, милосердным такое взятие не считается. Исключения — король и фигуры с яростью или жаждой крови.',
              'Taking a bishop causes devastation without a roll. Even if the bishop is devastated, taking it is not a mercy capture. Kings and pieces with berserk or bloodlust are exempt.',
            ),
          },
        ],
      },
    ],
  },
  {
    id: 'shame-conversion',
    title: copy('Стыд и обращение', 'Shame and conversion'),
    positions: [
      {
        setup: () => createPosition({ pieces: [
          ...kings, { side: 'white', type: 'bishop', square: 'c1' },
          { side: 'white', type: 'bishop', square: 'g4' },
          { side: 'white', type: 'pawn', square: 'h2' },
          { side: 'black', type: 'rook', square: 'e4', captureReaction: 'guilt', capturesSinceRebirth: 1 },
          { side: 'black', type: 'knight', square: 'd4', affliction: 'berserk',
            captureReaction: 'berserk', capturesSinceRebirth: 1 },
          { side: 'black', type: 'pawn', square: 'e6' },
        ] }),
        steps: [
          {
            id: 'start-shame', kind: 'move', moves: [move('c1', 'e3')],
            expect: (_, state) => at(state, 'e4')?.shameArmedAt === state.turnSerial
              && at(state, 'd4')?.shameArmedAt === null,
            text: copy(
              'Слон может переманить чужую ладью. Встаньте рядом с ней. Так начинается стыд — первый шаг к смене стороны.',
              'A bishop can win over an enemy rook. Move next to it to start causing shame. Keep it up and the rook will change sides.',
            ),
            detail: copy(
              'Стыд меняет состояние, но не память о кубике. Даже результат 4–5 не защищает от стыда. Король, ярость и жажда крови невосприимчивы.',
              'Shame changes the current state, not the remembered die result. Even a 4 or 5 does not protect against shame. Kings, berserk, and bloodlust are immune.',
            ),
          },
          {
            id: 'shame-half-cycle', kind: 'script', move: move('a8', 'b8'),
            text: copy(
              'Чёрные уводят короля и оставляют ладью рядом со слоном. Так пройдёт полцикла.',
              'Black moves the king and leaves the rook beside your bishop. That uses half of the first cycle.',
            ),
          },
          {
            id: 'shame-does-not-stack', kind: 'move', moves: [move('g4', 'f3')],
            expect: (_, state) => at(state, 'e4')?.affliction === 'guilt' && at(state, 'd4')?.affliction === 'berserk',
            text: copy(
              'Добавьте второго слона рядом с ладьёй. Прошла одна пара ходов. Ускорит ли это смену стороны?',
              'Bring a second bishop next to the rook. That completes one pair of turns. Can two bishops speed things up?',
            ),
          },
          {
            id: 'shame-second-cycle', kind: 'script', move: move('b8', 'a8'),
            text: copy(
              'Чёрные снова ходят королём. Пока ладья ещё может спастись от стыда, если уйдёт от обоих слонов.',
              'The rook could still escape further shame by moving clear of both bishops. Black chooses to move the king instead.',
            ),
            detail: copy(
              'Слоны остаются рядом, поэтому отсчёт продолжается. Если соседство прервётся, незавершённый цикл придётся начать заново, но уже возникшая вина останется.',
              'The bishops stay nearby, so the countdown continues. Breaking contact resets an unfinished cycle, but does not clear guilt that has already taken hold.',
            ),
          },
          {
            id: 'shame-devastation', kind: 'move', moves: [move('h2', 'h3')],
            expect: (_, state) => at(state, 'e4')?.affliction === 'devastated',
            text: copy(
              'Оставьте слонов на месте. Продвиньте пешку, чтобы закончить вторую пару ходов. Теперь ладья замрёт.',
              'Keep the bishops in place. Push your pawn to complete the second pair of turns. Now the rook will freeze.',
            ),
          },
          {
            id: 'shame-third-cycle', kind: 'script', move: move('a8', 'b8'),
            text: copy(
              'Ладья уже не может уйти сама. Король чёрных по-прежнему далеко. После его хода останется ваш ход.',
              'The rook can no longer escape on its own. Black’s king stays too far away to help. One more White move will finish the job.',
            ),
          },
          {
            id: 'convert-rook', kind: 'move', moves: [move('h3', 'h4')],
            expect: (events, state) => events.some(event => event.type === 'convert' && event.piece.square === 'e4')
              && at(state, 'e4')?.side === 'white' && at(state, 'e4')?.captureReaction === 'unassigned'
              && at(state, 'e4')?.capturesSinceRebirth === 0,
            text: copy(
              'Сделайте ещё один шаг пешкой. Это третья пара ходов без перерыва. Следите за цветом ладьи.',
              'Push the pawn again. That makes three uninterrupted pairs of turns. Watch the rook change colour.',
            ),
            detail: copy(
              'Ладья перейдёт к белым на той же клетке. Если фигура испытывала вину или опустошение ещё до соседства со слоном, цепочка начинается с этого состояния — заново проходить все три этапа не нужно.',
              'The rook will join White on the same square. If a piece was already guilty or devastated before meeting the bishop, shame starts from that state. It does not repeat all three stages.',
            ),
          },
          {
            id: 'converted-piece-ready', kind: 'script', move: move('b8', 'a8'),
            text: copy(
              'Ладья стала вашей, но дополнительного хода за это нет. Король чёрных вернётся в угол.',
              'The rook is yours now. A change of sides grants no extra move, so Black gets to return the king to the corner.',
            ),
          },
          {
            id: 'rebirth-new-roll', kind: 'move', moves: [move('e4', 'e6')], roll: fixed(4, 'e4', 'e6'),
            expect: events => events.some(event => event.type === 'reaction' && event.face === 4),
            text: copy(
              'До перехода к белым ладья помнила вину. Возьмите пешку и проверьте, что стало с памятью после смены стороны.',
              'This rook used to remember guilt. Capture the pawn to find out what switching sides did to that memory.',
            ),
          },
        ],
      },
      {
        setup: () => createPosition({ pieces: [
          ...kings, { side: 'white', type: 'bishop', square: 'c1' },
          { side: 'white', type: 'rook', square: 'e4', affliction: 'guilt', captureReaction: 'guilt',
            capturesSinceRebirth: 1 },
          { side: 'black', type: 'bishop', square: 'f5' },
        ] }),
        steps: [
          {
            id: 'parry-shame', kind: 'move', moves: [move('c1', 'e3')],
            expect: (_, state) => at(state, 'e4')?.shameArmedAt === null
              && at(state, 'e4')?.affliction === 'guilt' && at(state, 'e4')?.cureArmedAt === state.turnSerial,
            text: copy(
              'Теперь чёрный слон вызывает стыд у вашей ладьи. Она уже чувствует вину. Подведите своего слона, пока она может ходить.',
              'Now Black’s bishop is causing shame in your own rook. It already feels guilty. Bring your bishop to its side while the rook can still move.',
            ),
          },
          {
            id: 'protected-but-still-guilty', kind: 'script', move: move('a8', 'b8'),
            expect: (_, state) => at(state, 'e4')?.affliction === 'guilt',
            text: copy(
              'Чёрный король отходит. Свой слон уже остановил стыд, а лечение займёт ещё и ваш следующий ход.',
              'Black moves the king. Your bishop has stopped further shame, but the cure still needs your next turn.',
            ),
          },
          {
            id: 'protected-cure-matures', kind: 'move', moves: [move('h1', 'g1')],
            expect: events => events.some(event => event.type === 'cure'
              && event.piece.square === 'e4' && event.cause === 'bishop'),
            text: copy(
              'Оставьте слона рядом с ладьёй. Сходите королём и посмотрите, останется ли вина при чужом слоне по соседству.',
              'Keep your bishop beside the rook and move your king. Will guilt lift even with an enemy bishop still nearby?',
            ),
          },
        ],
      },
    ],
  },
  {
    id: 'king-rally',
    title: copy('Король собирает войска', 'The king rallies the troops'),
    positions: [{
      setup: () => createPosition({ pieces: [
        ...kings, { side: 'white', type: 'rook', square: 'f2', affliction: 'guilt' },
        { side: 'white', type: 'knight', square: 'f3', affliction: 'devastated', devastationDue: 6 },
        { side: 'white', type: 'knight', square: 'h3', affliction: 'berserk', captureReaction: 'berserk',
          capturesSinceRebirth: 1 },
        { side: 'black', type: 'bishop', square: 'h2' },
        { side: 'black', type: 'rook', square: 'f1', affliction: 'guilt' },
      ] }),
      steps: [
        {
          id: 'rally-two-pieces', kind: 'move', moves: [move('h1', 'g2')],
          expect: (events, state) => events.filter(event => event.type === 'cure' && event.cause === 'rally').length === 2
            && at(state, 'h3')?.affliction === 'berserk' && at(state, 'f1')?.affliction === 'guilt',
          text: copy(
            'Замерший конь не может ждать. Сам король воодушевляет соседей сразу. Поставьте его рядом с конём и ладьёй.',
            'The frozen knight needs help fast. The king rallies nearby allies as soon as he arrives. Move him beside both the knight and the rook.',
          ),
          detail: copy(
            'Помощь короля действует на восемь соседних клеток, как у слона, но ждать цикл не нужно. Можно подвести короля к фигуре или саму фигуру к королю. Чужие фигуры и ярость остаются без изменений.',
            'The king helps allies on the eight adjacent squares, like a bishop, but without waiting a cycle. Move the king beside a piece or the piece beside its king. Enemy pieces and berserk remain unchanged.',
          ),
        },
        {
          id: 'king-response', kind: 'script', move: move('a8', 'b8'),
          text: copy(
            'Король чёрных отойдёт от угла. Обратите внимание на слона возле вашего короля. Сам слон ему шаха не даёт.',
            'Black’s king steps out of the corner. Notice the bishop next to your king. That bishop cannot give check.',
          ),
          detail: copy(
            'После любого действия свой король должен быть вне шаха. Если эффекты в конце хода создадут шах, дополнительное действие может помочь это предотвратить.',
            'Your king must be safe after every action. If effects at the end of the turn would expose it to check, an extra action may let you prevent that.',
          ),
        },
        {
          id: 'king-captures-without-roll', kind: 'move', moves: [move('g2', 'h2')],
          expect: (events, state) => events.some(event => event.type === 'capture' && event.victim.type === 'bishop')
            && !events.some(event => event.type === 'reaction') && at(state, 'h2')?.affliction === 'neutral',
          text: copy(
            'За взятие слона конь поплатился опустошением. Проверьте, рискует ли тем же король. Возьмите слона.',
            'The knight froze after taking a bishop. Does the king run the same risk? Capture the bishop.',
          ),
          detail: copy(
            'Король не получает вину, опустошение, ярость или жажду крови и не может перейти к сопернику. При этом его нельзя оставлять под шахом. Победу приносит мат. Королей не берут.',
            'A king cannot gain guilt, devastation, berserk, or bloodlust, and cannot change sides. It must still stay out of check. Checkmate wins. Kings are never captured.',
          ),
        },
      ],
    }],
  },
  {
    id: 'knight-berserk-bloodlust',
    title: copy('Конь, ярость и жажда крови', 'Knight, berserk, and bloodlust'),
    positions: [{
      setup: () => createPosition({ pieces: [
        ...kings, { side: 'white', type: 'knight', square: 'b1' },
        { side: 'white', type: 'rook', square: 'f5' },
        { side: 'black', type: 'pawn', square: 'd2' },
        { side: 'black', type: 'pawn', square: 'f3' },
        { side: 'black', type: 'bishop', square: 'h4' },
        { side: 'black', type: 'pawn', square: 'g7' },
      ] }),
      steps: [
        {
          id: 'knight-free-capture', kind: 'move', moves: [move('b1', 'd2')],
          expect: (events, state) => at(state, 'd2')?.capturesSinceRebirth === 1
            && !events.some(event => event.type === 'reaction'),
          text: copy(
            'У коня есть одно обычное взятие без риска. Начните охоту с ближней чёрной пешки.',
            'A knight gets one ordinary capture without risking a reaction. Start with the nearer black pawn.',
          ),
          detail: copy(
            'Льгота действует только на первое взятие коня. Милосердное тоже засчитывается первым. Взятие слона всё равно вызывает опустошение, как в уроке о слонах.',
            'The exemption applies only to a knight’s first capture. A mercy capture also counts as its first. Taking a bishop still causes devastation, as in the bishop lesson.',
          ),
        },
        {
          id: 'knight-between-captures', kind: 'script', move: move('a8', 'b8'),
          text: copy(
            'Чёрные сдвинут короля. Конь останется в прыжке от второй пешки. Первое бесплатное взятие уже потрачено.',
            'Black moves the king, leaving the next pawn within reach. The knight has already used up its free capture.',
          ),
        },
        {
          id: 'knight-second-capture-six', kind: 'move', moves: [move('d2', 'f3')], roll: fixed(6, 'd2', 'f3'),
          expect: (events, state) => events.some(event => event.type === 'reaction' && event.face === 6)
            && at(state, 'f3')?.affliction === 'berserk' && state.phase === 'bonus' && state.turnSerial === 2,
          text: copy(
            'Возьмите вторую пешку. Теперь конь бросит кубик. Если выпадет шесть, он сразу сможет прыгнуть ещё раз.',
            'Take the second pawn. Now the knight must roll. A six would let it jump again straight away.',
          ),
          detail: copy(
            'При шестёрке конь впадёт в ярость и получит второе действие в этот же ход. Оно необязательно, если ход можно безопасно завершить.',
            'A 6 makes the knight go berserk and earns it a second action this turn. That action is optional if ending the turn is safe.',
          ),
        },
        {
          id: 'bonus-bishop-and-third-capture', kind: 'move', moves: [move('f3', 'h4')],
          expect: (events, state) => state.turnSerial === 3 && state.phase === 'primary' && state.side === 'black'
            && at(state, 'h4')?.affliction === 'bloodlust' && at(state, 'h4')?.capturesSinceRebirth === 3
            && events.some(event => event.type === 'capture' && event.victim.type === 'bishop')
            && !events.some(event => event.type === 'reaction' || event.type === 'bonus'),
          text: copy(
            'Конь в ярости и может безнаказанно взять слона. Используйте второй прыжок. Сколько теперь у коня взятий за всю партию?',
            'In a rage the knight can take a bishop without freezing. Use the extra jump. How many captures has the knight made in total?',
          ),
        },
        {
          id: 'only-one-bonus', kind: 'script', move: move('b8', 'a8'),
          text: copy(
            'После двух прыжков очередь перешла к чёрным. Их король отходит в угол. Теперь проверьте, куда конь может прыгнуть.',
            'After two jumps it’s Black’s turn. Their king retreats to the corner. Now look for somewhere the knight can land.',
          ),
        },
        {
          id: 'bloodlust-forbids-quiet', kind: 'illegal', move: move('h4', 'g2'), reason: 'bloodlustMove',
          text: copy(
            'После третьего взятия конь жаждет крови. Попробуйте спрыгнуть на пустое поле. Что мешает?',
            'After three captures the knight is bloodthirsty. Try jumping to an empty square. What stops you?',
          ),
        },
        {
          id: 'friendly-capture', kind: 'move', moves: [move('h4', 'f5')],
          expect: (events, state) => events.some(event => event.type === 'capture' && event.friendly)
            && state.phase === 'bonus',
          text: copy(
            'Конь может взять даже свою ладью. Попробуйте и посмотрите, как изменится перевес. В партии можно ходить другой фигурой.',
            'The knight can even take your own rook. Try it and watch the material balance. In a game you could move another piece instead.',
          ),
        },
        {
          id: 'decline-optional-bonus', kind: 'move', moves: [{ type: 'endTurn' }],
          expect: (_, state) => state.phase === 'primary' && state.side === 'black',
          text: copy(
            'Доступен ещё прыжок на чёрную пешку. Ваш король в безопасности, поэтому можно остановиться. Завершите ход.',
            'You could jump again to take the black pawn. Your king is safe, so you can stop here. End the turn.',
          ),
          detail: copy(
            'Конь может взять пешку на g7, но теперь нажмите «Завершить ход». Дополнительное действие можно пропустить, если король после расчёта эффектов в безопасности.',
            'The knight could capture the pawn on g7. This time press “End turn.” You can skip the bonus if your king stays safe after end-of-turn effects.',
          ),
        },
      ],
    }],
  },
  {
    id: 'promotion',
    title: copy('Превращение', 'Promotion'),
    positions: [
      {
        setup: () => createPosition({ pieces: [
          ...kings, { side: 'white', type: 'pawn', square: 'g7', affliction: 'guilt',
            captureReaction: 'guilt', capturesSinceRebirth: 2 },
          { side: 'black', type: 'pawn', square: 'b7' },
        ] }),
        steps: [
          {
            id: 'promote-inherit', kind: 'move',
            moves: [move('g7', 'g8', 'queen'), move('g7', 'g8', 'rook'), move('g7', 'g8', 'knight')],
            expect: (events, state) => events.some(event => event.type === 'promotion')
              && at(state, 'g8')?.affliction === 'guilt' && at(state, 'g8')?.captureReaction === 'guilt'
              && at(state, 'g8')?.capturesSinceRebirth === 2,
            text: copy(
              'Пешка уже чувствует вину. Избавит ли её от вины превращение? Дойдите до края и попробуйте ферзя, ладью или коня.',
              'Your pawn already feels guilty. Can promotion cure it? Reach the last rank and try a queen, rook or knight.',
            ),
            detail: copy(
              'Эта пешка уже взяла две фигуры и запомнила вину. Ферзь, ладья и конь сохранят её состояние, реакцию и число взятий. У коня первое взятие бывает без броска только при нулевом счёте и ещё не определённой реакции.',
              'This pawn has already taken two pieces and remembers guilt. A queen, rook, or knight keeps its state, reaction, and capture count. A knight only gets a first capture without rolling if its count is zero and its reaction is still unassigned.',
            ),
          },
          {
            id: 'promoted-material', kind: 'read',
            hud: 'material',
            text: copy(
              'Перевес вырос без взятия. Новая фигура стоит дороже пешки, даже если ей пока недоступны взятия.',
              'Your lead grew without a capture. The new piece is worth more than a pawn even though it cannot capture yet.',
            ),
            detail: copy(
              'Превращение изменило стоимость фигур на доске. Белую пешку никто не взял, поэтому среди трофеев её нет.',
              'Promotion changed the value of the pieces on the board. Nobody took the pawn, so it stays out of both capture lists.',
            ),
          },
        ],
      },
      {
        setup: () => createPosition({ pieces: [
          { side: 'white', type: 'king', square: 'd1' }, { side: 'black', type: 'king', square: 'a8' },
          { side: 'white', type: 'pawn', square: 'g7', capturesSinceRebirth: 1 },
          { side: 'black', type: 'rook', square: 'h8' },
          { side: 'black', type: 'pawn', square: 'e6' },
        ] }),
        steps: [
          {
            id: 'bishop-promotion-rebirth', kind: 'move',
            moves: [move('g7', 'h8', 'bishop')], roll: fixed(6, 'g7', 'h8'),
            beforePromotion: bishopPromotionReaction,
            expect: (events, state) => events.some(event => event.type === 'reaction' && event.face === 6
              && event.piece.type === 'pawn' && event.affliction === 'berserk')
              && events.some(event => event.type === 'promotion' && event.promotion === 'bishop')
              && at(state, 'h8')?.captureReaction === 'unassigned' && at(state, 'h8')?.affliction === 'neutral'
              && at(state, 'h8')?.capturesSinceRebirth === 0 && state.phase === 'primary',
            text: copy(
              'На этот раз выберите слона. Возьмите пешкой ладью. Сначала увидите реакцию пешки, затем — что стало с ней после превращения.',
              'Try a bishop this time. Take the rook with your pawn. Watch how the pawn reacts, then see what survives promotion.',
            ),
            detail: copy(
              'Сначала выберите слона. Затем пешка отреагирует на взятие, а превращение снимет это состояние. Слон также забудет прежнюю реакцию и начнёт с нулевым числом взятий.',
              'Choose the bishop first. The pawn then reacts to the capture, and promotion clears that state. The bishop also forgets the old reaction and resets its capture count.',
            ),
          },
          {
            id: 'promotion-clears-bonus', kind: 'read',
            text: copy(
              'У слона своя роль. Он забывает реакцию и все взятия пешки, поэтому лишнего действия нет. Ферзь, ладья и конь сохранили бы ярость.',
              'A bishop starts fresh, with no memory of the pawn’s captures or reaction. The extra action is gone. A queen, rook or knight would have kept the rage.',
            ),
            detail: copy(
              'Превращение в слона снимает даже ярость и жажду крови. Вместе с яростью исчезает и дополнительное действие. Сам слон не берёт фигуры.',
              'Becoming a bishop clears even berserk and bloodlust. Clearing berserk also removes the extra action. The bishop itself cannot capture.',
            ),
          },
        ],
      },
    ],
  },
  {
    id: 'final-decision',
    title: copy('Успеть спасти коня', 'Rescue the knight in time'),
    positions: [{
      setup: () => createPosition({ pieces: [
        { side: 'white', type: 'king', square: 'g1' },
        { side: 'white', type: 'rook', square: 'a1', affliction: 'guilt',
          captureReaction: 'guilt', capturesSinceRebirth: 1 },
        { side: 'white', type: 'knight', square: 'c3', affliction: 'devastated', devastationDue: 6 },
        { side: 'white', type: 'bishop', square: 'f1' },
        { side: 'white', type: 'rook', square: 'e1' },
        { side: 'white', type: 'pawn', square: 'd4' },
        { side: 'white', type: 'pawn', square: 'e4' },
        { side: 'white', type: 'pawn', square: 'h3' },
        { side: 'black', type: 'king', square: 'g8' },
        { side: 'black', type: 'bishop', square: 'f8' },
        { side: 'black', type: 'rook', square: 'd8' },
        { side: 'black', type: 'knight', square: 'b8' },
        { side: 'black', type: 'pawn', square: 'c5' },
        { side: 'black', type: 'pawn', square: 'c6' },
        { side: 'black', type: 'pawn', square: 'h7' },
        { side: 'black', type: 'pawn', square: 'g4' },
      ] }),
      steps: [
        {
          id: 'final-lesson-capture', kind: 'move', moves: [move('d4', 'c5')], roll: fixed(4, 'd4', 'c5'),
          expect: events => events.some(event => event.type === 'capture' && event.victim.square === 'c5'),
          text: copy(
            'Чёрная пешка напала на вашу. Возьмите её. На спасение замершего коня c3 с каждым ходом остаётся меньше времени.',
            'A black pawn attacks yours. Take it. Each turn leaves you less time to save the frozen knight on c3.',
          ),
        },
        {
          id: 'open-defense', kind: 'script', move: move('b8', 'a6'),
          text: copy(
            'Чёрный конь нападёт на вашу пешку с края доски. Что важнее для белых сейчас — пешка или время на спасение коня?',
            'Black’s knight will attack your pawn from the rim. What matters more now, the pawn or the time left to save your knight?',
          ),
        },
        {
          id: 'open-quiet-choice', kind: 'move', moves: 'open',
          text: copy(
            'Спасите коня на c3 ходом без взятия. Можно попробовать и другой план. После ответа чёрных проверьте, хватит ли времени.',
            'Find a quiet move that saves the knight on c3. You can try another plan too. After Black replies, check how much time is left.',
          ),
          detail: copy(
            'Слон на f1 лечит на всех восьми соседних полях. Попробуйте поставить его на d3 или c4. Оставьте рядом ещё на ход чёрных и ход белых.',
            'The bishop on f1 heals on all eight neighbouring squares. Try placing it on d3 or c4. Keep them together through Black’s turn and White’s next turn.',
          ),
        },
        {
          id: 'open-legal-reply', kind: 'script', move: 'reply',
          expect: (_, state) => state.phase === 'primary' && state.side === 'white' && state.outcome === null,
          text: copy(
            'Чёрные ответят без взятия. Их ход тоже засчитывается в срок спасения. Проверьте, появился ли у коня помощник.',
            'Black will reply without capturing. That uses another turn on the countdown. Has anyone come to the knight’s rescue?',
          ),
        },
        {
          id: 'practice-ready', kind: 'read',
          text: copy(
            'Дальше можно доиграть эту позицию с компьютером или начать новую партию.',
            'Play on from here against the computer or start a fresh game.',
          ),
          detail: copy(
            'В продолжении фигуры сохранят свои состояния и запомненные реакции. Тренировка не влияет на рейтинг.',
            'If you continue, the pieces keep their states and remembered reactions. This is a practice game and does not affect your rating.',
          ),
        },
      ],
    }],
  },
]

// Append acknowledged explanations without inserting/reordering saved steps.
export const LESSONS: readonly Lesson[] = lessonPositions.map(lesson => ({
  ...lesson,
  positions: lesson.positions.map(position => ({
    ...position,
    steps: position.steps.map(step => TEACHING_BEATS[step.id]
      ? { ...step, after: TEACHING_BEATS[step.id] }
      : step),
  })),
}))
