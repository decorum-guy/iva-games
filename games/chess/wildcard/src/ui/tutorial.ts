import {
  actionKey, applyCommand, createInitialState, createPosition, inCheck, legalActions,
  positionKey, PREVIOUS_DECK, PROMOTIONS,
} from "../core";
import type { Action, CardAction, CardType, GameState, PieceInput, Promotion, Square } from "../core";
import type { Language } from "./text";

type Pair = [string, string];
interface Deal {
  card: CardType;
  pieces: PieceInput[];
  task: Pair;
  after: Pair;
  retry: Pair;
}
const common: PieceInput[] = [
  { id: "wk", side: "white", type: "king", square: "a1" },
  { id: "bk", side: "black", type: "king", square: "h8" },
];
const blackRook: PieceInput = { id: "br", side: "black", type: "rook", square: "a6" };
const knight: PieceInput = { id: "wn", side: "white", type: "knight", square: "c3" };

export const LESSONS: Deal[] = [
  {
    card: "quarantine",
    pieces: [knight, { ...blackRook, square: "g7" }],
    task: ["Не пустите ладью на клетку прямо под ней. «Карантин» закрывает пустое поле для чёрных. Сразу после этого сделайте ход конём.",
      "Keep the rook off the square just below it. Use Quarantine to bar Black from an empty square, then move your knight on the same turn."],
    after: ["Метка на g6 запрещает чёрным там останавливаться до конца их второго хода. Может ли ладья пройти дальше?",
      "The mark bars Black from landing on g6 through the end of Black’s second turn. Can the rook go farther?"],
    retry: ["Ладья стоит на g7. Закройте пустое поле g6, затем выберите коня и его цель.",
      "The rook is on g7. Close the empty square g6, then choose your knight and its destination."],
  },
  {
    card: "reverse",
    pieces: [
      { id: "wp", side: "white", type: "pawn", square: "c4" },
      { id: "bn", side: "black", type: "knight", square: "d3" },
    ],
    task: ["Конь за спиной пешки. Заберите его, пока он не ушёл. «Задний ход» позволяет отступить на клетку прямо или со взятием по диагонали.",
      "The knight is behind your pawn. Take it before it escapes. Reverse lets a pawn step back one square, straight back to retreat or diagonally to capture."],
    after: ["Конь снят. Карта ушла в сброс, и дальше пешка снова пойдёт вперёд. Отступать на свою первую горизонталь нельзя.",
      "The knight is gone. Reverse is in the discard pile and the pawn moves forward again. It can never retreat onto its own back rank."],
    retry: ["На c3 пешка лишь отступит. Чтобы взять коня, после выбора пешки укажите его поле по диагонали назад.",
      "Moving to c3 would leave the knight on the board. Choose the pawn, then take the knight diagonally behind it."],
  },
  {
    card: "cryo",
    pieces: [blackRook, { id: "wp", side: "white", type: "pawn", square: "b2" }],
    task: ["Шах по линии a. Спасите короля на месте. «Криостаз» лишает чужую фигуру и хода, и атаки. На заморозку уйдёт весь ход.",
      "Check down the a-file. Save the king without moving it. Cryostasis takes your whole turn and stops an enemy piece from moving or attacking."],
    after: ["Ладья на льду. Она по-прежнему преграждает путь, но шаха больше нет. Чёрные дважды должны сходить другой фигурой.",
      "The frozen rook still blocks its square but no longer gives check. Black must use a different piece on both of their next two turns."],
    retry: ["Свою пешку заморозить нельзя. Выберите ладью, которая даёт шах.",
      "You can’t freeze your own pawn. Find the rook giving check."],
  },
  {
    card: "front",
    pieces: [
      { id: "wr", side: "white", type: "rook", square: "c3" },
      { id: "bn", side: "black", type: "knight", square: "g3" },
    ],
    task: ["Задержите коня на один ход. «Ледниковый фронт» замораживает целый ряд или вертикаль за весь ход. Выберите ряд коня. Кого ещё заденет лёд?",
      "Hold the knight for a turn. Glacial front spends your whole turn freezing a rank or file. Pick the knight’s rank. Who else will it catch?"],
    after: ["Конь пропустит ход, но и ладья не сможет его взять. Обе фигуры оттают в конце вашего следующего хода. Королей лёд не берёт.",
      "The knight must sit out a turn, but your rook can’t take it either. Both thaw at the end of your next turn. Kings never freeze."],
    retry: ["Нужна третья горизонталь. Выберите любое её поле и посмотрите, какие фигуры выделены.",
      "Choose any square on the third rank and check which pieces light up."],
  },
  {
    card: "debt",
    pieces: [knight, { ...blackRook, square: "c8" }],
    task: ["Ладья целится в коня. Потратьте ход на «Долг крови». Если чёрные возьмут отмеченную фигуру, они потеряют и свою.",
      "The rook has your knight in its sights. Spend your turn on Blood debt. Taking the marked piece will cost Black the attacker too."],
    after: ["Обе стороны видят метку. Она исчезнет в конце вашего следующего хода. Чёрным выгодно выждать. А если всё же взять?",
      "Both sides see the mark. It expires at the end of your next turn. Black could wait it out. What if the rook takes now?"],
    retry: ["Пометьте своего коня. Метку нельзя поставить на короля или на чужую ладью.",
      "Mark your knight. A king or an enemy rook can’t carry your mark."],
  },
  {
    card: "tectonic",
    pieces: [
      { id: "wr", side: "white", type: "rook", square: "c3" },
      { id: "bn", side: "black", type: "knight", square: "d3" },
      { ...blackRook, square: "c7" },
    ],
    task: ["Уведите ладью с линии огня. «Тектоника» за целый ход сдвигает весь ряд на клетку. Сравните стрелки и выберите ряд обеих фигур.",
      "Get your rook out of the line of fire. Tectonics spends your turn shifting a rank one square. Compare directions and pick the rank shared with the knight."],
    after: ["Ладья спасена, а чужой конь сдвинулся вместе с ней. Такой сдвиг короля или ладьи с исходной клетки лишает их права на рокировку.",
      "The rook is safe. The enemy knight moved with it. Shifting a king or rook off its starting square costs it castling rights."],
    retry: ["Сдвигать нужно ряд своей ладьи. За край доски фигуры сдвинуть нельзя.",
      "Pick your rook’s rank. The shift can’t push a piece off the board."],
  },
  {
    card: "fate",
    pieces: [
      { id: "wp", side: "white", type: "pawn", square: "c7" },
      { ...blackRook, square: "c8" },
    ],
    task: ["Ладья мешает превращению. «Перестановка судеб» за целый ход меняет местами две фигуры, кроме королей. Как провести пешку и дать шах?",
      "A rook blocks promotion. Twist of fate spends your turn swapping any two pieces except kings. Can you promote with check?"],
    after: ["Фигуры сохранили цвет. Пешка превратилась с шахом по восьмому ряду. У чёрных уже пять карт, а после их третьего хода пора раздавать.",
      "Both pieces kept their colours. Your promotion gives check along the eighth rank. Black holds five cards already and the next draw is due after Black’s third turn."],
    retry: ["Поменяйте пешку с ладьёй и выберите фигуру, которая бьёт вдоль ряда до h8.",
      "Trade places with the rook. Choose a piece that attacks along the rank to h8."],
  },
];

export const extras: Deal[] = [
  {
    card: "duplicate",
    pieces: [{ ...knight, square: "f5" }],
    task: ["Дайте шах вторым конём. «Двойник» за ход создаёт рядом со своей пешкой, конём или слоном постоянную копию. Найдите поле для неё.",
      "Give check with a second knight. Double spends your turn making a permanent copy beside your pawn, knight or bishop. Find its square."],
    after: ["Копия на g6 сразу бьёт h8. Первый конь остался на месте. Ладью, ферзя и короля скопировать нельзя.",
      "The copy on g6 attacks h8 at once. The original knight stayed put. Rooks, queens and kings can’t be copied."],
    retry: ["От h8 отсчитайте ход коня. Какое из этих полей соседствует с f5?",
      "Count a knight’s move from h8. Which of those squares is next to f5?"],
  },
  {
    card: "metamorphosis",
    pieces: [{ id: "wp", side: "white", type: "pawn", square: "g6" }],
    task: ["Дайте шах, не сдвигая пешку. «Метаморфоза» тратит ход, чтобы превратить свою пешку в коня прямо на её поле.",
      "Give check without moving the pawn. Spend your turn on Metamorphosis and your pawn becomes a knight on the spot."],
    after: ["Поле то же, а удар новый. Теперь с g6 под боем король h8. Конь останется конём и после ответа.",
      "Same square, new attack. The king on h8 is now in check from g6. The knight stays a knight after the reply."],
    retry: ["Выберите белую пешку. Для обычного превращения ей не хватает двух рядов, а для карты достаточно одного хода.",
      "Choose the white pawn. It’s two ranks short of promotion, but the card works right here."],
  },
  {
    card: "royal_swap",
    pieces: [knight, blackRook],
    task: ["Спаситесь от шаха обменом мест. За ход «Подмена короны» переносит короля на безопасное поле своей незамороженной фигуры. Пешка не подходит.",
      "Escape check by trading places. Royal decoy uses a turn to put the king on a safe square held by an unfrozen ally. A pawn won’t do."],
    after: ["Король в безопасности на c3. Под ударом теперь конь. После такой подмены рокировка невозможна, даже если вернуть короля.",
      "The king is safe on c3. Your knight now faces the rook. You can no longer castle, even if the king goes back."],
    retry: ["Выберите своего коня. Король займёт его место, а конь примет угрозу на себя.",
      "Select your knight. The king takes its square and the knight faces the threat instead."],
  },
  {
    card: "jester_leap",
    pieces: [{ id: "wp", side: "white", type: "pawn", square: "d7" }],
    task: ["Превратите пешку прыжком. С «Прыжком шута» пешка, слон, ладья или ферзь на один ход идёт как конь. Приземлиться можно только на пустое поле.",
      "Promote with a leap. Jester’s leap lets a pawn, bishop, rook or queen jump like a knight for one move. Land on an empty square."],
    after: ["Пешка перескочила на последний ряд. Превращение сработало как обычно, а право прыгать уже потрачено.",
      "The pawn jumped to the last rank. Promotion works as usual. The special leap is spent."],
    retry: ["Найдите пустое поле последнего ряда в одном прыжке коня от d7.",
      "Find an empty square on the last rank a knight’s jump from d7."],
  },
  {
    card: "phase",
    pieces: [
      { id: "wr", side: "white", type: "rook", square: "a3" },
      { id: "wp", side: "white", type: "pawn", square: "c3" },
    ],
    task: ["Дайте шах ладьёй за пешкой. «Сквозной шаг» проводит слона, ладью или ферзя сквозь одну фигуру, кроме короля. Остановитесь на пустом поле.",
      "Give check past the pawn. Phase step lets a bishop, rook or queen cross exactly one piece other than a king. Land on an empty square."],
    after: ["Ладья прошла сквозь пешку и дала шах по линии h. Пешка на месте. Сам удар по королю по-прежнему требует открытой линии.",
      "Your rook passed through the pawn and checks down the h-file. The pawn stayed put. The checking line itself must still be clear."],
    retry: ["За пешкой найдите поле на одной вертикали с чёрным королём. Для взятия карта не годится.",
      "Look beyond the pawn for the black king’s file. You can’t capture with this card."],
  },
  {
    card: "harpoon",
    pieces: [{ id: "wr", side: "white", type: "rook", square: "d6" }, blackRook],
    task: ["Стащите ладью с линии шаха. «Гарпун» за ход подтягивает к слону, ладье или ферзю первую фигуру на луче. Выберите, кто тянет и кого.",
      "Pull the rook off the checking file. Harpoon spends a turn pulling the first piece on a bishop, rook or queen’s line. Pick the puller, then the target."],
    after: ["Ладья с a6 попала на соседнее с вашей ладьёй поле c6. Шаха больше нет. Можно притянуть и свою фигуру. Нельзя тянуть короля.",
      "The rook from a6 landed next to yours on c6. Check is gone. You may pull an ally too, but never a king."],
    retry: ["Сначала укажите свою ладью, затем чёрную. Рядом с белой должно быть свободное место.",
      "Choose your rook first, then Black’s. The square beside yours must be empty."],
  },
  {
    card: "mirror",
    pieces: [knight, { id: "bn", side: "black", type: "knight", square: "f6" }],
    task: ["Старая колода из 31 карты. Чёрный конь ушёл с f6 на d5 и напал на вашего. «Зеркальный ответ» повторяет обычный ход такой же фигурой в обратном направлении.",
      "Older 31-card deck. The knight just went from f6 to d5 and attacks yours. Mirror reply uses the same kind of piece to reverse the last ordinary move."],
    after: ["Чёрные шли на две клетки влево и одну вниз. Белые ушли от удара на две вправо и одну вверх. В новой колоде вместо этой карты есть «Прыжок шута».",
      "Black went two left and one down. White escaped two right and one up. In the new deck Jester’s leap replaces this card."],
    retry: ["Выберите коня c3 и отразите смещение, сохранив обычный ход коня.",
      "Select the knight on c3 and reverse the displacement with a legal knight move."],
  },
];
export const challenge = LESSONS.length;
const rescue: Deal = {
  card: "cryo",
  pieces: [blackRook, { ...blackRook, id: "side", square: "b8" }],
  task: ["Две ладьи заперли короля. У него нет обычного хода. Найдите в руке способ снять шах. Чёрные не знают, какие у вас карты.",
    "Two rooks have boxed your king in. There’s no ordinary move. Use your hand to escape check. Black can’t see which cards you hold."],
  after: ["Ладья перестала атаковать. До конца второго хода чёрных у вас есть время искать выход. Мат только тогда, когда не спасают и карты.",
    "The rook has stopped attacking through the end of Black’s second turn. It’s only mate if even a card can’t save you."],
  retry: ["«Карантин» не прерывает луч. Отнимите у ладьи a6 саму атаку. Есть два способа заморозить её.",
    "Quarantine won’t stop a rook’s attack. Shut down the rook on a6. Two cards can freeze it."],
};
export const deals = [...LESSONS, rescue, ...extras];

export function lessonState(index: number) {
  const { card: type, pieces } = deals[index];
  const mirror = type === "mirror";
  const deck = createInitialState(1, mirror ? PREVIOUS_DECK : undefined);
  const state = createPosition([...common, ...pieces], {
    turnSerial: mirror ? 1 : type === "fate" ? 4 : 0,
    side: mirror ? "black" : "white",
  });
  const hand: CardType[] = index === challenge ? ["quarantine", "front", "cryo"] : [type];
  for (const side of ["white", "black"] as const) {
    const all = [...deck.hands[side], ...deck.decks[side]];
    state.hands[side] = side === "white" ? hand.map(name => {
      const i = all.findIndex(c => c.type === name);
      if (i < 0) throw new Error("Missing lesson card " + name);
      return all.splice(i, 1)[0];
    }) : type === "fate" ? all.splice(0, 5) : [];
    state.decks[side] = all;
  }
  state.repetition = { [positionKey(state)]: 1 };
  return mirror ? applyCommand(state, { type: "move", pieceId: "bn", to: "d5" }).state : state;
}

export function matchesLesson(index: number, action: CardAction) {
  switch (index) {
    case 0: return action.move?.pieceId === "wn";
    case 1: return action.move?.pieceId === "wp" && action.move.to === "d3";
    case 2: return action.targetId === "br";
    case 3: return action.axis === "rank" && action.line === 2;
    case 4: return action.targetId === "wn";
    case 5: return action.line === 2;
    case 6: return [action.targetId, action.secondId].includes("wp") &&
      [action.targetId, action.secondId].includes("br");
    default: return index >= challenge && index < deals.length;
  }
}

export interface DealFrame {
  index: number;
  selected: string | null;
  cardId: string | null;
  target: Square | null;
  firstId: string | null;
  axis: "file" | "rank";
  shift: -1 | 1;
  pending: Action[] | null;
  promotion: Promotion;
  hint?: boolean;
  miss?: boolean;
  played?: CardAction;
  step?: number;
  library?: boolean;
}
export function deal(index = 0): DealFrame {
  return { index, selected: null, cardId: null, target: null, firstId: null,
    axis: "rank", shift: 1, pending: null, promotion: "queen" };
}

type Variation = {
  label: Pair;
  text: Pair;
  action: Action;
  fromStart?: boolean;
};
export function followUps({ index, played }: DealFrame): Variation[] {
  if (!played) return [];
  const move = (pieceId: string, to: Square): Action => ({ type: "move", pieceId, to });
  switch (index) {
    case 0: return [
      ...(played.target === "g6" ? [] : [{
        label: ["А если закрыть g6?", "Try closing g6"] as Pair,
        action: { ...played, target: "g6" }, fromStart: true,
        text: LESSONS[0].after,
      }]),
      {
        label: ["Ответ ладьёй", "Rook’s reply"], action: move("br", "g5"),
        text: ["Ладья прошла сквозь g6 на g5. Метка запрещает останавливаться, но не закрывает линию. От шаха по ней «Карантин» не спасёт.",
          "The rook crossed g6 to reach g5. The ban only stops a piece landing there. Quarantine can’t block a line of check."],
      },
    ];
    case 2: return [
      {
        label: ["Ход чёрных", "Black’s move"], action: move("bk", "g8"),
        text: ["Чёрные отвели короля. Ладья ещё заморожена. У белых один ход, чтобы уйти с линии. Что будет, если потратить его на пешку?",
          "Black moved the king. The rook is still frozen. White has one move to get off the file. What if you spend it on a pawn?"],
      },
      {
        label: ["Двинуть пешку", "Push the pawn"], action: move("wp", "b3"),
        text: ["Пешка ушла вперёд. Ладья ещё не может ходить. Проверьте, когда она снова даст шах.",
          "The pawn advanced. The rook still can’t move. Watch when its attack comes back."],
      },
      {
        label: ["Второй ход чёрных", "Black’s second move"], action: move("bk", "h8"),
        text: ["Чёрный король вернулся, лёд растаял. Снова шах. Пока ладья молчала, стоило увести короля на b1.",
          "Black’s king returned and the ice melted. Check again. White could have moved the king to b1 while the rook was frozen."],
      },
    ];
    case 3: return [{
      label: ["А без карты?", "Without the card?"], action: move("wr", "g3"), fromStart: true,
      text: ["Та же позиция до заморозки. Ладья сразу взяла коня. Карта осталась в руке. Перед общей заморозкой проверьте свои взятия.",
        "Same start, no freeze. Your rook took the knight outright and kept the card. Check your captures before freezing a whole line."],
    }];
    case 4: return [{
      label: ["Взять коня", "Take the knight"], action: move("br", "c3"),
      text: ["Конь взят, метка забрала ладью. Остались два короля, ничья. Король пережил бы такое взятие. Если и на ладье была метка, она не сработает.",
        "The rook took the knight and the mark took the rook. Bare kings, a draw. A king could survive taking a marked piece. The effect can’t trigger a chain."],
    }];
    case 6: return [{
      label: ["Ответ и раздача", "Reply and draw"], action: move("bk", "g7"),
      text: ["Король ушёл на g7. После каждого третьего хода чёрных оба берут карту. Белым она пришла в руку. У чёрных уже пять, шестая ушла в открытый сброс. Пустая колода карт не даёт.",
        "The king moved to g7. Both draw after every third Black turn. White kept the card. Black held five, so the sixth went to the public discard. An empty deck gives no cards."],
    }];
    default: return [];
  }
}

export function replayDeal(frame: DealFrame) {
  const start = lessonState(frame.index);
  let state = frame.played ? applyCommand(start, frame.played).state : start;
  for (const item of followUps(frame).slice(0, frame.step ?? 0)) {
    state = applyCommand(item.fromStart ? start : state, item.action).state;
  }
  return state;
}

export function lessonText(frame: DealFrame, state: GameState, lang: Language) {
  const { index, miss, hint, played, step } = frame;
  const n = lang === "ru" ? 0 : 1;
  const l = deals[index];
  if (!played) {
    if (miss && !frame.cardId && index !== challenge)
      return ["Сначала выберите карту урока. Обычный ход оставит карту в руке и передаст очередь чёрным.",
        "Choose the lesson card first. A normal move keeps the card in hand but passes the turn to Black."][n];
    return (miss || hint ? l.retry : l.task)[n];
  }
  if (step) return followUps(frame)[step - 1].text[n];
  if (index === 0 && played.target !== "g6")
    return n === 0 ? "Закрыто поле " + played.target + ". Ладья всё ещё может встать на g6. Сравните с запретом прямо под ней."
      : "You closed " + played.target + ". The rook can still land on g6. Compare a ban directly below it.";
  if (index === challenge && state.lastTurn?.cardType === "front")
    return ["Шах снят. Но лёд растает в конце хода белых. «Криостаз» продержал бы ладью до конца второго хода чёрных. Сравните через «Назад».",
      "Check is gone. This ice melts at the end of White’s next turn. Cryostasis would last through Black’s second turn. Go back to compare."][n];
  if (index === 6 && !inCheck(state, "black"))
    return ["Пешка превратилась, но шаха нет. Слон и конь с c8 не достают до h8. Через «Назад» можно изменить выбор.",
      "You promoted without check. Neither a bishop nor a knight on c8 attacks h8. Go back to try a different promotion."][n];
  if (l.card === "duplicate" && !inCheck(state, "black"))
    return ["Два коня на доске, но король в безопасности. Вернитесь и поставьте копию на поле, с которого конь бьёт h8.",
      "Two knights, but the king is safe. Go back and place the copy a knight’s jump from h8."][n];
  if (l.card === "phase" && !inCheck(state, "black"))
    return ["Ладья прошла сквозь пешку, но не дала шах. Вернитесь и найдите поле на вертикали короля.",
      "You passed the pawn without giving check. Go back and land on the king’s file."][n];
  if (l.card === "jester_leap" && !played.move?.promotion)
    return ["Прыжок получился, но пешка осталась пешкой. Попробуйте допрыгнуть до последнего ряда.",
      "You made the leap but the pawn is still a pawn. Try reaching the last rank."][n];
  return l.after[n];
}

// Never trust a position, a reply or a previously offered command from storage.
// Every accepted hand and preview comes from the same legal set as the board.
const validDeals = new Map<number, { ids: string[]; cards: string[]; plays: Set<string> }>();
function validChoices(index: number) {
  const cached = validDeals.get(index);
  if (cached) return cached;
  const start = lessonState(index);
  const choices = {
    ids: start.pieces.map(p => p.id),
    cards: start.hands.white.map(c => c.id),
    plays: new Set(legalActions(start).filter(a => a.type === "play" && matchesLesson(index, a)).map(actionKey)),
  };
  validDeals.set(index, choices);
  return choices;
}

export function readDeal(raw: unknown): DealFrame | null {
  if (!raw || typeof raw !== "object") return null;
  const f = raw as DealFrame;
  if (!Number.isInteger(f.index) || f.index < 0 || f.index >= deals.length ||
      !PROMOTIONS.includes(f.promotion) || !["file", "rank"].includes(f.axis) ||
      ![-1, 1].includes(f.shift) || (f.target !== null && !/^[a-h][1-8]$/.test(f.target)) ||
      [f.miss, f.hint, f.library].some(x => x !== undefined && typeof x !== "boolean")) return null;
  const valid = validChoices(f.index);
  if ([f.selected, f.firstId].some(id => id !== null && !valid.ids.includes(id)) ||
      (f.cardId !== null && !valid.cards.includes(f.cardId)) ||
      (f.pending !== null && (!Array.isArray(f.pending) || !f.pending.length || f.pending.length > 4 ||
        f.pending.some(a => !a || a.type !== "play" || a.cardId !== f.cardId || !valid.plays.has(actionKey(a))))) ||
      (f.played !== undefined && (!valid.plays.has(actionKey(f.played)) || f.pending || f.cardId)) ||
      (f.step !== undefined && (!Number.isInteger(f.step) || f.step < 1 || f.step > followUps(f).length))) return null;
  return f;
}
