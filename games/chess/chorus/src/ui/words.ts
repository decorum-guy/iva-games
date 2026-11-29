import type { Action, PieceType, State } from "../core";
export type Language = "ru" | "en";
export const text = {
  ru: {
    title: "Хор",
    tagline: "Один приказ. Вся армия.",
    intro:
      "Управляй не фигурой, а целой группой. Найди ход, в котором все голоса звучат вместе.",
    newGame: "Новая партия",
    lastGame: "Последняя партия",
    newOnline: "Новая партия по сети",
    start: "Начать партию",
    continue: "Продолжить",
    tutorial: "Обучение",
    friend: "С другом",
    settings: "Настройки",
    back: "Назад",
    menu: "Меню",
    bot: "С компьютером",
    hotseat: "На одном устройстве",
    online: "По сети",
    difficulty: "Сложность",
    white: "Белые",
    black: "Чёрные",
    turn: "Ходят",
    choose: "Выбери фигуру",
    destination: "Выбери клетку для общего приказа",
    preview: "Предпросмотр приказа",
    confirm: "Выполнить приказ",
    cancel: "Отмена",
    moving: "Двигаются",
    waiting: "Остаются",
    thinking: "Соперник выбирает приказ…",
    check: "Шах",
    sound: "Звук",
    view: "Вид доски",
    language: "Язык",
    flip: "Развернуть доску",
    other: "Другие параметры",
    side: "Твой цвет",
    rules: "Как играть",
    close: "Закрыть",
    next: "Дальше",
    lessonDone: "Получилось",
    learned: "Теперь твой ход",
    tutorialDone:
      "Ты знаешь, как управлять хором. Начни партию и найди свою комбинацию.",
    skip: "Выйти из обучения",
    promote: "Выбери новую фигуру для каждой пешки",
    saveQuestion: "Начать новую партию?",
    saveDetail: "Текущая незаконченная партия будет заменена.",
    undo: "Отменить приказ",
    resign: "Сдаться",
    resignQuestion: "Завершить партию сдачей?",
    draw: "Предложить ничью",
    acceptDraw: "Принять ничью",
    claimDraw: "Заявить ничью",
    offered: "Ничья предложена",
    result: "Партия завершена",
    win: "Победа",
    drawResult: "Ничья",
    again: "Сыграть ещё",
    home: "Все шахматы",
    moves: "Последние приказы",
    emptyHistory: "Здесь появится история партии",
    captured: "Взято",
    create: "Создать комнату",
    join: "Войти",
    room: "Код комнаты",
    copy: "Копировать ссылку",
    copied: "Ссылка скопирована",
    waitingFriend: "Ждём второго игрока",
    connecting: "Подключаемся…",
    restoringRoom: "Восстанавливаем позицию комнаты…",
    orderRejected: "Позиция комнаты обновилась. Выбери приказ заново.",
    connection: "Связь прервана. Повторяем подключение.",
    retry: "Повторить",
    networkError: "Не удалось войти. Проверь код комнаты и соединение.",
    savedError:
      "Сохранение повреждено. Новая партия доступна; исходная запись сохранена.",
    localNotice: "Партия сохраняется на этом устройстве",
    approx: "≈ Elo Хора",
    player: "Игрок",
    friendName: "Друг",
    you: "Ты",
    help: "Один приказ двигает все твои фигуры выбранного типа. Заблокированные остаются. Победа — мат.",
    help2:
      "Кликни свою фигуру, затем клетку назначения. Перед подтверждением посмотри, что произойдёт со всей группой.",
    help3:
      "Пешки вместе идут на один или два шага либо берут по одной диагонали. Препятствия проверяются до движения. Король ходит отдельно; рокировка — только с одной ладьёй.",
    help4:
      "Любой приказ обязан оставить короля в безопасности. При превращении выбери фигуру для каждой дошедшей пешки. На проходе можно взять сразу несколько пешек, но только следующим приказом.",
    about: "Хор — шахматы общего сознания",
    hover: "Наведи на клетку, чтобы увидеть всю группу",
    lost: "Поражение",
    cannot: "Этот приказ недоступен",
    ready: "Выбери приказ",
    loading3d: "Готовим сцену…",
    fallback: "Включён вид 2D",
    disconnected: "Комната закрыта",
    returnLocal: "Вернуться к локальной игре",
  },
  en: {
    title: "Chorus",
    tagline: "One order. Every piece.",
    intro:
      "Command a whole group, not a single piece. Find the move that brings every voice together.",
    newGame: "New game",
    lastGame: "Last game",
    newOnline: "New online game",
    start: "Start game",
    continue: "Continue",
    tutorial: "Tutorial",
    friend: "With a friend",
    settings: "Settings",
    back: "Back",
    menu: "Menu",
    bot: "Against computer",
    hotseat: "On one device",
    online: "Online",
    difficulty: "Difficulty",
    white: "White",
    black: "Black",
    turn: "To move",
    choose: "Choose a piece",
    destination: "Choose a destination for the group",
    preview: "Order preview",
    confirm: "Give the order",
    cancel: "Cancel",
    moving: "Moving",
    waiting: "Staying",
    thinking: "Your opponent is choosing an order…",
    check: "Check",
    sound: "Sound",
    view: "Board view",
    language: "Language",
    flip: "Flip board",
    other: "Other options",
    side: "Your colour",
    rules: "How to play",
    close: "Close",
    next: "Next",
    lessonDone: "Well played",
    learned: "Your turn now",
    tutorialDone:
      "You know how to conduct the chorus. Start a game and find your own combination.",
    skip: "Leave tutorial",
    promote: "Choose a new piece for each pawn",
    saveQuestion: "Start a new game?",
    saveDetail: "Your unfinished game will be replaced.",
    undo: "Undo order",
    resign: "Resign",
    resignQuestion: "End the game by resigning?",
    draw: "Offer draw",
    acceptDraw: "Accept draw",
    claimDraw: "Claim draw",
    offered: "Draw offered",
    result: "Game over",
    win: "Victory",
    drawResult: "Draw",
    again: "Play again",
    home: "All chess games",
    moves: "Recent orders",
    emptyHistory: "Your game history appears here",
    captured: "Captured",
    create: "Create room",
    join: "Join",
    room: "Room code",
    copy: "Copy link",
    copied: "Link copied",
    waitingFriend: "Waiting for a second player",
    connecting: "Connecting…",
    restoringRoom: "Restoring the room position…",
    orderRejected: "The room position changed. Choose your order again.",
    connection: "Connection lost. Reconnecting.",
    retry: "Retry",
    networkError: "Could not join. Check the room code and connection.",
    savedError:
      "The save is damaged. You can start a new game; the original record was preserved.",
    localNotice: "Saved on this device",
    approx: "≈ Chorus Elo",
    player: "Player",
    friendName: "Friend",
    you: "You",
    help: "One order moves all your pieces of the chosen type. Blocked pieces stay. Win by checkmate.",
    help2:
      "Choose one of your pieces, then its destination. Review the whole group before confirming.",
    help3:
      "Pawns move one or two steps together, or capture along one diagonal. Paths use the original position. The king moves alone; castling uses only one rook.",
    help4:
      "Every order must keep your king safe. Choose a new type for each pawn reaching the last rank. En passant can capture several pawns, only on the immediately following order.",
    about: "Chorus — chess with one shared mind",
    hover: "Hover a destination to preview the group",
    lost: "Defeat",
    cannot: "This order is unavailable",
    ready: "Choose an order",
    loading3d: "Preparing the scene…",
    fallback: "Using 2D view",
    disconnected: "Room closed",
    returnLocal: "Return to local game",
  },
};
export const pieceNames: Record<Language, Record<PieceType, string>> = {
  ru: {
    P: "Пешки",
    N: "Кони",
    B: "Слоны",
    R: "Ладьи",
    Q: "Ферзи",
    K: "Король",
  },
  en: {
    P: "Pawns",
    N: "Knights",
    B: "Bishops",
    R: "Rooks",
    Q: "Queens",
    K: "King",
  },
};
export const reasons = {
  ru: {
    checkmate: "Мат",
    stalemate: "Пат",
    "bare-kings": "Остались только короли",
    repetition: "Повторение позиции",
    quiet: "Предел тихих ходов",
    resignation: "Сдача",
    agreement: "По соглашению",
  },
  en: {
    checkmate: "Checkmate",
    stalemate: "Stalemate",
    "bare-kings": "Only kings remain",
    repetition: "Repeated position",
    quiet: "Quiet-move limit",
    resignation: "Resignation",
    agreement: "By agreement",
  },
};
export function orderLabel(a: Action, lang: Language): string {
  if (a.kind === "order") {
    if (a.piece === "P")
      return (
        pieceNames[lang].P +
        " " +
        { QUIET_1: "↑", QUIET_2: "↑↑", CAPTURE_LEFT: "↖", CAPTURE_RIGHT: "↗" }[
          a.order
        ]
      );
    return `${pieceNames[lang][a.piece]} ${a.dx > 0 ? "→" : a.dx < 0 ? "←" : ""}${Math.abs(a.dx) || ""}${a.dy > 0 ? "↑" : a.dy < 0 ? "↓" : ""}${Math.abs(a.dy) || ""}`;
  }
  if (a.kind === "castle") return a.wing === "king" ? "O–O" : "O–O–O";
  if (a.kind === "king")
    return (
      pieceNames[lang].K +
      " " +
      String.fromCharCode(97 + (a.to % 8)) +
      (Math.floor(a.to / 8) + 1)
    );
  return a.kind === "claim-draw"
    ? text[lang].claimDraw
    : a.kind === "offer-draw"
      ? text[lang].draw
      : a.kind === "accept-draw"
        ? text[lang].acceptDraw
        : text[lang].resign;
}
export function resultLabel(state: State, lang: Language) {
  if (!state.result) return "";
  return (
    (state.result.winner
      ? text[lang][state.result.winner] + " · " + text[lang].win
      : text[lang].drawResult) +
    " — " +
    reasons[lang][state.result.reason]
  );
}
