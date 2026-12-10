import { direction, forbidden, frozen, offset, pieceAt, rank } from "../core";
import type { CardType, Piece, PieceType, PlayerView } from "../core";
export type Language = "ru" | "en";
export const RARITIES = {
  ru: ["Обычная", "Редкая", "Эпическая", "Легендарная"],
  en: ["Common", "Rare", "Epic", "Legendary"],
} as const;
export const CARD_TEXT: Record<
  CardType,
  {
    ru: [string, string, string];
    en: [string, string, string];
    rarity: 0 | 1 | 2 | 3;
    mark: string;
  }
> = {
  quarantine: {
    ru: [
      "Карантин",
      "Закройте пустую клетку для соперника и сделайте обычный ход. Запрет действует до конца второго хода соперника.",
      "Карта + ход",
    ],
    en: [
      "Quarantine",
      "Bar an empty square to your opponent, then make an ordinary move. The ban lasts through their second turn.",
      "Card + move",
    ],
    rarity: 0,
    mark: "◇",
  },
  reverse: {
    ru: [
      "Задний ход",
      "Отступите своей пешкой на одну клетку. Прямо — на свободное поле, по диагонали — со взятием. На свою первую горизонталь отступать нельзя.",
      "Карта + ход пешкой",
    ],
    en: [
      "Reverse",
      "Move your pawn back one square, straight onto an empty square or diagonally to capture. It cannot retreat to its own back rank.",
      "Card + pawn move",
    ],
    rarity: 0,
    mark: "↶",
  },
  cryo: {
    ru: [
      "Криостаз",
      "Заморозьте чужую фигуру, кроме короля. Она не ходит и не атакует до конца второго хода соперника.",
      "Весь ход",
    ],
    en: [
      "Cryostasis",
      "Freeze an enemy piece other than the king. It cannot move or attack through the end of your opponent’s second turn.",
      "Whole turn",
    ],
    rarity: 1,
    mark: "❄",
  },
  front: {
    ru: [
      "Ледниковый фронт",
      "Выберите горизонталь или вертикаль. Все фигуры на ней, кроме королей, замрут на ближайший ход соперника и ваш следующий ход.",
      "Весь ход",
    ],
    en: [
      "Glacial front",
      "Freeze every piece except kings on one rank or file for your opponent’s next turn and then yours.",
      "Whole turn",
    ],
    rarity: 1,
    mark: "≋",
  },
  debt: {
    ru: [
      "Долг крови",
      "Пометьте свою фигуру, кроме короля. До конца вашего следующего хода тот, кто её возьмёт, тоже погибнет. Взявший король выживает.",
      "Весь ход",
    ],
    en: [
      "Blood debt",
      "Mark one of your non-king pieces through the end of your next turn. Its captor also falls, unless the captor is a king.",
      "Whole turn",
    ],
    rarity: 1,
    mark: "♠",
  },
  tectonic: {
    ru: [
      "Тектоника",
      "Сдвиньте весь ряд на клетку влево или вправо. Никто не должен выйти за край.",
      "Весь ход",
    ],
    en: [
      "Tectonics",
      "Shift an entire rank one square left or right. No piece may leave the board.",
      "Whole turn",
    ],
    rarity: 2,
    mark: "⇄",
  },
  fate: {
    ru: [
      "Перестановка судеб",
      "Поменяйте местами две любые фигуры, кроме королей. Армии сохраняются.",
      "Весь ход",
    ],
    en: [
      "Twist of fate",
      "Swap any two non-king pieces. Each keeps its allegiance.",
      "Whole turn",
    ],
    rarity: 3,
    mark: "∞",
  },
  royal_swap: {
    ru: ["Подмена короны", "Поменяйте короля местами со своей незамороженной фигурой, кроме пешки. Король должен оказаться в безопасности. Обе фигуры теряют право на рокировку.", "Весь ход"],
    en: ["Royal decoy", "Swap your king with an unfrozen allied non-pawn piece. The king must land safely. Both pieces lose castling rights.", "Whole turn"],
    rarity: 1, mark: "♔",
  },
  jester_leap: {
    ru: ["Прыжок шута", "Прыгните пешкой, слоном, ладьёй или ферзём как конём на пустую клетку. На последней горизонтали пешка превращается.", "Карта + прыжок"],
    en: ["Jester’s leap", "Jump a pawn, bishop, rook or queen like a knight onto an empty square. A pawn promotes on its last rank.", "Card + jump"],
    rarity: 0, mark: "♘",
  },
  phase: {
    ru: ["Сквозной шаг", "Проведите слона, ладью или ферзя по обычной линии сквозь одну фигуру на пустую клетку. Через короля пройти нельзя.", "Карта + ход"],
    en: ["Phase step", "Move a bishop, rook or queen along its usual line through exactly one piece onto an empty square. Kings block the path.", "Card + move"],
    rarity: 0, mark: "⟐",
  },
  harpoon: {
    ru: ["Гарпун", "Выберите своего слона, ладью или ферзя. Оставьте его на месте и подтяните к нему первую фигуру по линии его хода. Соседняя клетка на линии должна быть пуста. Короля притянуть нельзя.", "Весь ход"],
    en: ["Harpoon", "Choose your bishop, rook or queen. It stays put and pulls the first piece along its line of movement onto the empty square next to it. Kings cannot be pulled.", "Whole turn"],
    rarity: 1, mark: "⇤",
  },
  mirror: {
    ru: ["Зеркальный ответ", "Повторите последний обычный ход соперника своей фигурой того же типа, развернув направление на 180°. Ход должен быть законным.", "Карта + ход"],
    en: ["Mirror reply", "Echo the opponent’s last ordinary move with your piece of the same type, reversing its direction by 180°. The move must be legal.", "Card + move"],
    rarity: 1, mark: "◈",
  },
  duplicate: {
    ru: ["Двойник", "Поставьте копию своей пешки, коня или слона на свободную соседнюю клетку.", "Весь ход"],
    en: ["Double", "Put a copy of your pawn, knight or bishop on an empty neighboring square.", "Whole turn"],
    rarity: 2, mark: "✥",
  },
  metamorphosis: {
    ru: ["Метаморфоза", "Превратите свою пешку в коня на той же клетке. Король после превращения должен остаться в безопасности.", "Весь ход"],
    en: ["Metamorphosis", "Turn your pawn into a knight on the same square. Your king must remain safe after the transformation.", "Whole turn"],
    rarity: 1, mark: "♞",
  },
};
export const PIECES: Record<Language, Record<PieceType, string>> = {
  ru: {
    pawn: "пешка",
    knight: "конь",
    bishop: "слон",
    rook: "ладья",
    queen: "ферзь",
    king: "король",
  },
  en: {
    pawn: "pawn",
    knight: "knight",
    bishop: "bishop",
    rook: "rook",
    queen: "queen",
    king: "king",
  },
};
export const tr = (lang: Language, ru: string, en: string) =>
  lang === "ru" ? ru : en;
export const sideName = (lang: Language, side: "white" | "black") =>
  side === "white" ? tr(lang, "Белые", "White") : tr(lang, "Чёрные", "Black");

export function turnsLabel(lang: Language, count: number): string {
  if (lang === "en") return `${count} ${count === 1 ? "turn" : "turns"}`;
  const last = count % 10,
    ten = count % 100;
  return `${count} ${last === 1 && ten !== 11 ? "ход" : last >= 2 && last <= 4 && (ten < 12 || ten > 14) ? "хода" : "ходов"}`;
}
export function effectDeadline(
  lang: Language,
  expires: number,
  serial: number,
): string {
  const side = expires % 2 ? "white" : "black",
    second = expires - serial > 2;
  if (lang === "en")
    return `Through ${side === "white" ? "White" : "Black"}’s ${second ? "second" : "next"} turn`;
  return `До конца ${second ? "второго" : "ближайшего"} хода ${side === "white" ? "белых" : "чёрных"}`;
}

const tactics: Record<CardType, [string, string]> = {
  quarantine: [
    "Закройте поле отхода короля или поле развития коня. При рокировке нельзя провести короля через запрет или поставить на него ладью. Лучи атак проходят сквозь пустую клетку.",
    "Deny the king an escape or a knight its developing square. Castling cannot take the king through the ban or land the rook on it. Attack lines still pass through the empty square.",
  ],
  reverse: [
    "Отступление по диагонали позволяет взять фигуру, которая считала себя в безопасности позади пешки.",
    "A retreating pawn can capture a piece that thought it was safe behind the pawn.",
  ],
  cryo: [
    "Заморозьте шахующую фигуру или снимите защиту с её соседа. Между двумя ходами соперника вы успеете сходить один раз. Даже замороженная фигура перекрывает линию.",
    "Freeze the checking piece or disable a defender. You get one turn between the opponent’s two turns. A frozen piece still blocks its line.",
  ],
  front: [
    "Выберите линию, с которой соперник собирается развивать фигуры. Проверьте, какие ваши фигуры уже стоят на этой линии. Они тоже пропустят ход.",
    "Delay development along a rank or file. Check which of your pieces are on that line, since they will miss a turn too.",
  ],
  debt: [
    "Пометьте фигуру под боем, чтобы сопернику пришлось заплатить за размен. Он видит метку.",
    "Mark a piece under attack to make the exchange costly for your opponent. They can see the mark.",
  ],
  tectonic: [
    "Сдвиг короля или ладьи лишает их права на рокировку. Право теряется и при вынужденном сдвиге, даже если позже вернуть фигуру обратно.",
    "A king or rook displaced by this card loses its castling rights, even if another card later moves it back.",
  ],
  fate: [
    "Уберите защитника с важного поля или отправьте пешку на превращение. Для своей пешки фигуру выбираете вы, чужая становится ферзём.",
    "Displace a defender or send a pawn to promote. You choose the promotion for your own pawn. An enemy pawn becomes a queen.",
  ],
  royal_swap: [
    "Так можно вывести короля из-под шаха. Перед обменом проверьте, кто защитит фигуру, которая займёт его место.",
    "Use the swap to escape check. Before swapping, see who will defend the piece that takes your king’s place.",
  ],
  jester_leap: [
    "Прыгните из-за своей цепи пешек, чтобы быстрее ввести фигуру в игру.",
    "Jump over your pawn chain to bring a piece into play sooner.",
  ],
  phase: [
    "Выведите слона из-за пешки или проведите ладью за заслон, пока соперник ещё рассчитывает на него.",
    "Develop a bishop through a pawn or move a rook beyond a blocker the opponent is relying on.",
  ],
  harpoon: [
    "Оттяните чужого защитника или приблизьте свою фигуру. Например, ладья на a1 может подтянуть фигуру с a5 на a2, если a2, a3 и a4 пусты.",
    "Displace an enemy defender or bring an ally closer. A rook on a1 can pull a piece from a5 to a2 if a2, a3 and a4 are empty.",
  ],
  mirror: [
    "После обычного двойного шага чужой пешки ответьте таким же ходом своей, если она ещё может сделать двойной шаг.",
    "Answer an enemy pawn’s ordinary double step with one of your own if your pawn still has that right.",
  ],
  duplicate: [
    "Скопируйте слона на поле другого цвета, чтобы контролировать и белые, и чёрные поля. У копии пешки нет начального двойного шага. Её нельзя поставить на крайние горизонтали. Карта доступна, пока на доске меньше 38 фигур.",
    "Copy a bishop onto the opposite color to cover both square colors. A pawn copy cannot double-step or start on either back rank. The card requires fewer than 38 pieces on the board.",
  ],
  metamorphosis: [
    "Посмотрите, какие фигуры новый конь атакует прямо с поля пешки. Он вступает в игру без отдельного хода на развитие.",
    "Check what the knight will attack from the pawn’s square. It enters play without a separate developing move.",
  ],
};

const targetHints: Record<CardType, [string, string]> = {
  quarantine: ["Нужны пустая клетка и законный обычный ход.", "You need an empty square and a legal ordinary move."],
  reverse: ["Пешке нужен свободный шаг назад или взятие назад по диагонали. Отступать на свою первую горизонталь нельзя.", "A pawn needs an empty square directly behind it or a backward diagonal capture. Your own back rank is off limits."],
  cryo: ["Нужна чужая фигура, кроме короля.", "Choose an enemy piece other than the king."],
  front: ["Нужна горизонталь или вертикаль хотя бы с одной фигурой, кроме короля.", "Choose a rank or file with at least one non-king piece."],
  debt: ["Нужна своя фигура, кроме короля.", "Choose one of your non-king pieces."],
  tectonic: ["Нужен непустой ряд со свободной крайней клеткой в сторону сдвига.", "Choose an occupied rank with its edge square empty in the direction of the shift."],
  fate: ["Нужны две фигуры, кроме королей, которые могут встать на поля друг друга.", "Two non-king pieces must be able to land on each other’s squares."],
  royal_swap: ["Королю нужна своя незамороженная фигура, кроме пешки, на безопасном для обмена поле.", "The king needs an unfrozen allied non-pawn piece on a safe destination square."],
  jester_leap: ["Нужна пешка, слон, ладья или ферзь со свободным полем на расстоянии хода коня.", "A pawn, bishop, rook or queen needs an empty square a knight’s jump away."],
  phase: ["На линии слона, ладьи или ферзя нужна ровно одна фигура перед свободным полем. Короля пройти нельзя.", "A bishop, rook or queen needs exactly one piece before an empty landing square. Kings block this move."],
  harpoon: ["Нужна свободная клетка рядом со слоном, ладьёй или ферзём. Дальше на той же линии должна стоять фигура, кроме короля.", "Your bishop, rook or queen needs an empty adjacent square on its line, then a non-king piece farther along it."],
  mirror: ["Нужен обычный ход соперника и своя фигура того же типа, которая может его отразить.", "The opponent’s last action must be an ordinary move that an allied piece of the same type can mirror."],
  duplicate: ["Рядом со своей пешкой, конём или слоном нужна свободная клетка. На доске должно быть меньше 38 фигур.", "An allied pawn, knight or bishop needs an empty neighboring square, with fewer than 38 pieces on the board."],
  metamorphosis: ["Для превращения нужна своя пешка.", "You need one of your pawns to transform."],
};

export function cardTactic(type: CardType, lang: Language): string {
  return tr(lang, ...tactics[type]);
}

export function cardTargetHint(type: CardType, lang: Language, kingInCheck = false): string {
  const reason = kingInCheck
    ? tr(lang, "Этой картой шах не снять.", "This card cannot answer the check.")
    : tr(lang, "Сейчас нет допустимых целей.", "No legal targets right now.");
  return reason + " " + tr(lang, ...targetHints[type]);
}

/** Explains an attempted pawn selection once the rules have rejected its retreat. */
export function reversePawnHint(view: PlayerView, pawn: Piece, lang: Language): string {
  if (frozen(view, pawn.id))
    return tr(lang, "Эта пешка заморожена и до оттаивания не может отступить.", "This pawn is frozen. It can retreat only after it thaws.");
  if (rank(pawn.square) === (pawn.side === "white" ? 1 : 6))
    return tr(lang, "За этой пешкой своя первая горизонталь. Пешкам нельзя на неё отступать.", "This pawn would land on its own back rank. Pawns cannot retreat there.");

  const behind = -direction(pawn.side);
  const destinations = [-1, 0, 1].flatMap(dx => {
    const square = offset(pawn.square, dx, behind);
    if (!square) return [];
    const occupant = pieceAt(view, square);
    const canLand = dx === 0 ? !occupant : occupant && occupant.side !== pawn.side && occupant.type !== "king";
    return canLand ? [square] : [];
  });
  if (!destinations.length)
    return tr(lang, "Позади пешки занято. На задних диагоналях нет фигуры, которую можно взять.", "The square behind this pawn is occupied. There is no capture on either backward diagonal.");
  if (destinations.every(square => forbidden(view, pawn.side, square)))
    return tr(lang, "Карантин закрывает этой пешке все поля для отступления.", "Quarantine bars every retreat square for this pawn.");
  return tr(lang, "После отступления ваш король оказался бы под шахом.", "Retreating this pawn would leave your king in check.");
}
