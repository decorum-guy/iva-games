import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  actionKey,
  acceptDraw,
  applyAction,
  createGame,
  inCheck,
  legalActions,
  material,
  offerDraw,
  opposite,
  resign,
  square,
  squareName,
  validateState,
} from "../core";
import type { Action, Color, Kind, Move, State } from "../core";
import {
  createRoom,
  joinRoom,
  makeToken,
  readRoom,
  sendCommand,
} from "../online/client";
import type { RoomSession, RoomSnapshot } from "../online/protocol";
import { adoptSnapshot } from "../online/snapshot";
import { Board } from "./Board";
import { PieceIcon } from "./PieceIcon";
import { playCue } from "./audio";
import { levels } from "../engine/search";
import { lessons, lessonAccepts, lessonOffers, lessonState } from "./tutorial";
import "./chimera.css";
type Lang = "ru" | "en";
type Mode = "bot" | "hotseat" | "online";
interface Settings {
  lang: Lang;
  view: "2d" | "3d";
  volume: number;
  level: number;
  color: Color;
  reduced: boolean;
}
const SAVE = "chimera.match.v1",
  SETTINGS = "chimera.settings.v1",
  ROOM = "chimera.room.v1";
const names: Record<Kind, { ru: string; en: string }> = {
  P: { ru: "Пешка", en: "Pawn" },
  N: { ru: "Конь", en: "Knight" },
  B: { ru: "Слон", en: "Bishop" },
  R: { ru: "Ладья", en: "Rook" },
  Q: { ru: "Ферзь", en: "Queen" },
  K: { ru: "Король", en: "King" },
};
function readLocal() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE) ?? "null") as {
      state: State;
      mode: Mode;
      past: State[];
    } | null;
    return raw &&
      validateState(raw.state) &&
      ["bot", "hotseat"].includes(raw.mode)
      ? {
          state: raw.state,
          mode: raw.mode,
          past: Array.isArray(raw.past)
            ? raw.past.filter(validateState).slice(-12)
            : [],
        }
      : null;
  } catch {
    return null;
  }
}
function readSettings(): Settings {
  const defaults: Settings = {
    lang: "ru",
    view: "3d",
    volume: 0.55,
    level: 4,
    color: "white",
    reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
  };
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS) ?? "{}");
    return {
      lang: s.lang === "en" ? "en" : "ru",
      view: s.view === "2d" ? "2d" : "3d",
      volume:
        typeof s.volume === "number"
          ? Math.max(0, Math.min(1, s.volume))
          : 0.55,
      level: Number.isInteger(s.level) ? Math.max(1, Math.min(10, s.level)) : 4,
      color: s.color === "black" ? "black" : "white",
      reduced: typeof s.reduced === "boolean" ? s.reduced : defaults.reduced,
    };
  } catch {
    return defaults;
  }
}
function readSession(): RoomSession | null {
  try {
    const s = JSON.parse(localStorage.getItem(ROOM) ?? "null");
    return s &&
      typeof s.roomId === "string" &&
      typeof s.token === "string" &&
      ["white", "black"].includes(s.side)
      ? s
      : null;
  } catch {
    return null;
  }
}
function storedMode(fallback: Mode): Mode {
  try {
    return localStorage.getItem("chimera.active-mode.v1") === "online" &&
      readSession()
      ? "online"
      : fallback;
  } catch {
    return fallback;
  }
}
export function App() {
  const initial = useRef(readLocal()),
    [settings, setSettings] = useState<Settings>(readSettings),
    [state, setState] = useState(initial.current?.state ?? createGame()),
    [past, setPast] = useState<State[]>(initial.current?.past ?? []),
    [saved, setSaved] = useState(!!initial.current),
    [mode, setMode] = useState<Mode>(
      storedMode(initial.current?.mode ?? "bot"),
    ),
    [localMode, setLocalMode] = useState<Mode>(initial.current?.mode ?? "bot"),
    [screen, setScreen] = useState<"home" | "play">("home");
  const [modal, setModal] = useState<
      "settings" | "friends" | "rules" | "history" | "replace" | null
    >(
      new URLSearchParams(location.search).get("room") &&
        new URLSearchParams(location.search).get("room") !==
          readSession()?.roomId
        ? "friends"
        : null,
    ),
    [selected, setSelected] = useState<number | null>(null),
    [operation, setOperation] = useState<Move["kind"]>("move"),
    [componentId, setComponentId] = useState<string | null>(null),
    [choices, setChoices] = useState<Move[]>([]),
    [thinking, setThinking] = useState(false),
    [error, setError] = useState(""),
    [expanded, setExpanded] = useState(false),
    [hint, setHint] = useState<Move | null>(null);
  const [lesson, setLesson] = useState<number | null>(null),
    [training, setTraining] = useState<State | null>(null),
    [lessonDone, setLessonDone] = useState(false);
  const [session, setSession] = useState<RoomSession | null>(readSession),
    [room, setRoom] = useState<RoomSnapshot | null>(null),
    [roomId, setRoomId] = useState(
      new URLSearchParams(location.search).get("room") ?? "",
    ),
    [name, setName] = useState(""),
    [connecting, setConnecting] = useState(false),
    [connected, setConnected] = useState(true);
  const [pendingMode, setPendingMode] = useState<Mode>("bot"),
    [flipped, setFlipped] = useState(
      storedMode("bot") === "online" && readSession()?.side === "black",
    );
  const worker = useRef<Worker | null>(null),
    engineRequest = useRef(""),
    remoteBusy = useRef(false);
  useEffect(() => {
    if (screen === "play" && !training) {
      try {
        localStorage.setItem("chimera.active-mode.v1", mode);
      } catch {
        /* In-memory play remains available. */
      }
    }
  }, [screen, training, mode]);
  const activeRoom = useRef<string | null>(session?.roomId ?? null);
  const latestRoom = useRef<RoomSnapshot | null>(null);
  const receiveSnapshot = useCallback((incoming: RoomSnapshot) => {
    const next = adoptSnapshot(
      latestRoom.current,
      incoming,
      activeRoom.current,
    );
    if (next === latestRoom.current) return false;
    latestRoom.current = next;
    setRoom(next);
    return true;
  }, []);
  const lang = settings.lang,
    t = (ru: string, en: string) => (lang === "ru" ? ru : en);
  const current = training ?? (mode === "online" && room ? room.state : state),
    turnName =
      current.turn === "white" ? t("Белые", "White") : t("Чёрные", "Black");
  const playerColor =
    mode === "online" ? (session?.side ?? "white") : settings.color;
  const canAct =
    screen === "play" &&
    !current.result &&
    !thinking &&
    !(training && lessonDone) &&
    (training !== null ||
      mode === "hotseat" ||
      (mode === "bot" && current.turn === settings.color) ||
      (mode === "online" &&
        room?.status !== "waiting" &&
        current.turn === session?.side &&
        connected));
  const actions = useMemo(() => legalActions(current), [current]);
  const activeLesson =
    training && lesson !== null && !lessonDone ? lessons[lesson] : null;
  const lessonGuide = activeLesson
    ? { from: square(activeLesson.from), to: square(activeLesson.to) }
    : undefined;
  const selectedUnit = selected === null ? null : current.board[selected];
  const available = actions.filter(
    (a): a is Move =>
      "from" in a &&
      a.from === selected &&
      (!training ||
        (!lessonDone && lesson !== null && lessonOffers(lesson, current, a))),
  );
  const selectedMoves = available.filter(
    (a) =>
      a.kind === operation &&
      (operation !== "split" ||
        a.componentId === (componentId ?? selectedUnit?.components[0].id)),
  );
  const targets = [...new Set(selectedMoves.map((a) => a.to))];
  const fusionTargets = operation === "fuse" ? targets : [];
  const lessonPrompt = activeLesson
    ? selected !== lessonGuide?.from
      ? t(
          `Выбери клетку 1: ${activeLesson.from}.`,
          `Select square 1: ${activeLesson.from}.`,
        )
      : operation !== activeLesson.kind
        ? t(
            `Выбери «${activeLesson.kind === "fuse" ? "Соединить" : "Разделить"}».`,
            `Choose ${activeLesson.kind === "fuse" ? "Fuse" : "Split"}.`,
          )
        : activeLesson.component && !selectedMoves.length
          ? t(
              `Выбери часть: ${names[activeLesson.component].ru}.`,
              `Choose the ${names[activeLesson.component].en.toLowerCase()} component.`,
            )
          : t(
              `Теперь выбери клетку 2: ${activeLesson.to}.`,
              `Now select square 2: ${activeLesson.to}.`,
            )
    : "";
  const resetSelection = useCallback(() => {
    setSelected(null);
    setOperation("move");
    setComponentId(null);
    setChoices([]);
    setHint(null);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS, JSON.stringify(settings));
    } catch {
      /* Settings remain usable without storage. */
    }
    document.documentElement.lang = settings.lang;
  }, [settings]);
  useEffect(() => {
    if (!saved || mode === "online") return;
    try {
      localStorage.setItem(SAVE, JSON.stringify({ state, mode, past }));
    } catch {
      setError(
        lang === "ru"
          ? "Не удалось сохранить партию на этом устройстве. Можно скачать её из меню."
          : "Could not save on this device. Download the game from the menu.",
      );
    }
  }, [state, past, saved, mode, lang]);
  useEffect(() => {
    activeRoom.current = session?.roomId ?? null;
    if (!session) return;
    let cancelled = false;
    async function poll() {
      try {
        const next = await readRoom(session!);
        if (cancelled) return;
        receiveSnapshot(next);
        setConnected(true);
      } catch {
        if (!cancelled) setConnected(false);
      }
    }
    void poll();
    const timer = setInterval(() => void poll(), 1500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [session]);
  useEffect(() => () => worker.current?.terminate(), []);
  const cue = (before: State, after: State, action: Action) => {
    if (after.result) playCue("result", settings.volume);
    else if (inCheck(after, after.turn)) playCue("check", settings.volume);
    else if (action.kind === "fuse" || action.kind === "split")
      playCue(action.kind, settings.volume);
    else
      playCue(
        after.history.at(-1)?.captured.length ? "capture" : "move",
        settings.volume,
      );
  };
  const lastAudibleRoom = useRef<RoomSnapshot | null>(null);
  useEffect(() => {
    const previous = lastAudibleRoom.current;
    lastAudibleRoom.current = room;
    if (
      !room ||
      previous?.roomId !== room.roomId ||
      room.revision <= previous.revision
    )
      return;
    const last = room.state.history.at(-1);
    if (room.state.ply > previous.state.ply && last)
      cue(previous.state, room.state, last.action);
    else if (room.state.result && !previous.state.result)
      playCue("result", settings.volume);
  }, [room]);
  const commit = useCallback(
    (action: Action) => {
      setError("");
      if (training && lesson !== null) {
        if (!("from" in action) || !lessonAccepts(lesson, training, action)) {
          setError(
            lang === "ru"
              ? "Попробуй действие из подсказки над доской."
              : "Try the action described above the board.",
          );
          return;
        }
        const next = applyAction(training, action);
        cue(training, next, action);
        setTraining(next);
        setLessonDone(true);
        resetSelection();
        return;
      }
      if (mode === "online" && session && room) {
        if (remoteBusy.current) return;
        remoteBusy.current = true;
        void sendCommand(session, room.revision, action)
          .then((next) => {
            if (activeRoom.current !== session.roomId) return;
            if (receiveSnapshot(next)) resetSelection();
            setConnected(true);
          })
          .catch(() => {
            setError(
              lang === "ru"
                ? "Не удалось подтвердить ход. Дождись восстановления соединения."
                : "Could not confirm the move. Wait for the connection to recover.",
            );
          })
          .finally(() => {
            remoteBusy.current = false;
          });
        return;
      }
      try {
        const next = applyAction(state, action);
        cue(state, next, action);
        setPast((p) => [...p, state].slice(-12));
        setState(next);
        setSaved(true);
        resetSelection();
      } catch {
        setError(
          lang === "ru"
            ? "Этот ход недоступен. Выбери подсвеченную клетку."
            : "This move is not available. Choose a highlighted square.",
        );
      }
    },
    [
      training,
      lesson,
      lang,
      mode,
      session,
      room,
      state,
      settings.volume,
      resetSelection,
    ],
  );
  useEffect(() => {
    worker.current?.terminate();
    worker.current = null;
    setThinking(false);
    if (
      screen !== "play" ||
      training ||
      mode !== "bot" ||
      state.result ||
      state.turn === settings.color
    )
      return;
    const id = crypto.randomUUID();
    engineRequest.current = id;
    const w = new Worker(
      new URL("../engine/search.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.current = w;
    setThinking(true);
    w.onmessage = (e) => {
      if (engineRequest.current !== id) return;
      setThinking(false);
      w.terminate();
      if (e.data.result?.action) commit(e.data.result.action);
      else
        setError(
          lang === "ru"
            ? "Движок остановился. Открой меню и продолжи партию."
            : "The engine stopped. Open the menu and continue.",
        );
    };
    w.onerror = () => {
      setThinking(false);
      setError(
        lang === "ru"
          ? "Не удалось запустить движок. Перезапусти партию через «Продолжить»."
          : "Could not start the engine. Reopen the game with Continue.",
      );
    };
    w.postMessage({ id, state, level: settings.level });
    return () => {
      engineRequest.current = "";
      w.terminate();
    };
  }, [screen, training, mode, state, settings.color, settings.level]);
  function select(at: number) {
    if (!canAct) return;
    setError("");
    const possible = selectedMoves.filter((a) => a.to === at);
    if (possible.length === 1) {
      commit(possible[0]);
      return;
    }
    if (possible.length > 1) {
      setChoices(possible);
      return;
    }
    if (activeLesson && (at !== lessonGuide?.from || at === selected)) {
      resetSelection();
      return;
    }
    if (current.board[at]?.color === current.turn) {
      setSelected(at);
      setComponentId(current.board[at]?.components[0].id ?? null);
      setChoices([]);
      setHint(null);
      if (at === selected) setOperation("move");
    } else resetSelection();
  }
  function start(nextMode: Mode) {
    setLocalMode(nextMode);
    setState(createGame());
    setPast([]);
    setMode(nextMode);
    setSaved(true);
    setTraining(null);
    setLesson(null);
    setLessonDone(false);
    setScreen("play");
    setModal(null);
    setFlipped(settings.color === "black" && nextMode === "bot");
    resetSelection();
  }
  function requestStart(nextMode: Mode) {
    if (saved && !state.result) {
      setPendingMode(nextMode);
      setModal("replace");
    } else start(nextMode);
  }
  function startLesson() {
    setError("");
    setLesson(0);
    setTraining(lessonState(0));
    setLessonDone(false);
    setScreen("play");
    setModal(null);
    setFlipped(false);
    resetSelection();
  }
  function finishLesson() {
    setError("");
    setTraining(null);
    setLesson(null);
    setLessonDone(false);
    setScreen("home");
    resetSelection();
  }
  async function connect(join: boolean) {
    setConnecting(true);
    setError("");
    try {
      const key = "chimera.pending." + (join ? roomId.trim() : "create");
      let token = localStorage.getItem(key);
      if (!token) {
        token = makeToken();
        localStorage.setItem(key, token);
      }
      const next = await (join
        ? joinRoom(roomId.trim(), name, token)
        : createRoom(name, token));
      const s: RoomSession = {
        roomId: next.roomId,
        token: next.token ?? token,
        side: next.side,
      };
      if (session && room?.state.result)
        localStorage.setItem(
          "chimera.previous-room.v1",
          JSON.stringify(session),
        );
      localStorage.setItem(ROOM, JSON.stringify(s));
      localStorage.removeItem(key);
      window.history.replaceState(null, "", location.pathname);
      activeRoom.current = s.roomId;
      setSession(s);
      latestRoom.current = next;
      setRoom(next);
      setMode("online");
      setScreen("play");
      setModal(null);
      setFlipped(s.side === "black");
      setTraining(null);
      setLesson(null);
      resetSelection();
    } catch {
      setError(
        t(
          "Не удалось открыть комнату. Проверь её код и соединение.",
          "Could not open the room. Check its code and your connection.",
        ),
      );
    } finally {
      setConnecting(false);
    }
  }
  function exportGame() {
    const blob = new Blob([JSON.stringify(current, null, 2)], {
        type: "application/json",
      }),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = "chimera-game.json";
    a.click();
    URL.revokeObjectURL(url);
  }
  function askHint() {
    if (thinking || !canAct || training || mode === "online") return;
    const id = crypto.randomUUID(),
      w = new Worker(new URL("../engine/search.worker.ts", import.meta.url), {
        type: "module",
      });
    worker.current?.terminate();
    worker.current = w;
    setThinking(true);
    w.onmessage = (e) => {
      setThinking(false);
      w.terminate();
      const a = e.data.result?.action as Action | undefined;
      if (a && "from" in a) {
        setHint(a);
        setSelected(a.from);
        setOperation(a.kind);
        setComponentId(a.componentId ?? null);
      }
    };
    w.onerror = () => {
      setThinking(false);
      w.terminate();
    };
    w.postMessage({ id, state: current, level: 6 });
  }
  const resultText = current.result
    ? current.result.winner
      ? current.result.winner === "white"
        ? t("Белые победили", "White wins")
        : t("Чёрные победили", "Black wins")
      : t("Ничья", "Draw")
    : "";
  const reasonText: Record<string, string> = {
    checkmate: t("Мат", "Checkmate"),
    stalemate: t("Пат", "Stalemate"),
    kings: t("Остались только короли", "Only kings remain"),
    repetition: t("Повторение позиции", "Repeated position"),
    quiet: t("Предел тихих ходов", "Quiet-move limit"),
    resignation: t("Сдача", "Resignation"),
    agreement: t("По соглашению", "By agreement"),
  };
  useEffect(() => {
    if (!modal && !choices.length) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>("[role=dialog]");
    const focusables = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input,select,[tabindex="0"]',
        ) ?? [],
      );
    focusables()[0]?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setModal(null);
        setChoices([]);
      }
      if (event.key === "Tab") {
        const list = focusables(),
          first = list[0],
          last = list.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, [modal, choices.length]);
  function playerStrip(color: Color, controls = false) {
    const captured = current.history.flatMap((h, i) =>
      i % 2 === (color === "white" ? 0 : 1) ? h.captured : [],
    );
    const advantage =
      material(current, color) - material(current, opposite(color));
    const displayName = training
      ? color === "white"
        ? t("Белые", "White")
        : t("Чёрные", "Black")
      : mode === "online"
        ? (room?.players[color]?.name ?? t("Ждём друга", "Waiting for friend"))
        : mode === "bot" && color !== settings.color
          ? t("Мастерская", "Atelier") + " " + settings.level
          : color === "white"
            ? t("Белые", "White")
            : t("Чёрные", "Black");
    return (
      <div className="player-strip" data-player={color}>
        <div className={"player-dot " + color} />
        <strong>{displayName}</strong>
        <span
          className="captures"
          aria-label={t("Взятые фигуры", "Captured pieces")}
        >
          {captured.map((kind, i) => (
            <PieceIcon
              key={i}
              size={18}
              unit={{
                color: opposite(color),
                components: [
                  { id: "captured" + i, kind, moved: true, origin: 0 },
                ],
              }}
            />
          ))}
        </span>
        <span>{advantage > 0 ? "+" + (advantage / 100).toFixed(1) : ""}</span>
        {controls ? (
          <>
            <button
              className="view-toggle"
              onClick={() =>
                setSettings((s) => ({
                  ...s,
                  view: s.view === "3d" ? "2d" : "3d",
                }))
              }
            >
              {settings.view === "3d" ? "2D" : "3D"}
            </button>
            <button
              aria-label={t("Повернуть доску", "Flip board")}
              onClick={() => setFlipped(!flipped)}
            >
              ↻
            </button>
          </>
        ) : null}
      </div>
    );
  }
  const onlineUnfinished =
    mode === "online" && session && (!room || !room.state.result);
  const showBoard = screen === "play";
  return (
    <main className="chimera-app">
      <header className="topbar">
        <a
          href="/"
          className="back-link"
          aria-label={t("Все шахматы", "All chess games")}
        >
          Iva Games
        </a>
        <button className="wordmark" onClick={finishLesson}>
          {t("Химера", "Chimera")}
          <span>♜ + ♞</span>
        </button>
        <div className="top-actions">
          <button
            aria-label={t("Сменить язык", "Change language")}
            onClick={() =>
              setSettings((s) => ({
                ...s,
                lang: s.lang === "ru" ? "en" : "ru",
              }))
            }
          >
            {lang === "ru" ? "EN" : "RU"}
          </button>
          <button onClick={() => setModal("settings")}>
            {t("Настройки", "Settings")}
          </button>
          {showBoard ? (
            <button onClick={finishLesson}>{t("Меню", "Menu")}</button>
          ) : null}
        </div>
      </header>
      {error ? (
        <div className="notice" role="alert">
          {error}
          <button
            onClick={() => setError("")}
            aria-label={t("Закрыть", "Close")}
          >
            ×
          </button>
        </div>
      ) : null}
      {!showBoard ? (
        <section className="home">
          <div className="home-copy">
            <div className="chimera-emblem">
              <PieceIcon
                unit={{
                  color: "white",
                  components: [
                    { id: "hero-r", kind: "R", moved: true, origin: 0 },
                    { id: "hero-n", kind: "N", moved: true, origin: 1 },
                  ],
                }}
                size={138}
              />
            </div>
            <h1>{t("Сила — в сочетании.", "Strength in combination.")}</h1>
            <p>
              {t(
                "Соединяй фигуры. Переноси их через заслоны. Разделяй в нужный момент.",
                "Fuse pieces. Carry them past obstacles. Split at the right moment.",
              )}
            </p>
            <div className="home-buttons">
              {onlineUnfinished || (saved && !state.result) ? (
                <>
                  <button
                    className="primary"
                    onClick={() => {
                      setMode(onlineUnfinished ? "online" : localMode);
                      if (onlineUnfinished && session)
                        setFlipped(session.side === "black");
                      setTraining(null);
                      setLesson(null);
                      setLessonDone(false);
                      resetSelection();
                      setError("");
                      setScreen("play");
                    }}
                  >
                    {t("Продолжить", "Continue")}
                    <span>
                      {t("Ход", "Move")}{" "}
                      {Math.floor(
                        (onlineUnfinished
                          ? (room?.state.ply ?? 0)
                          : state.ply) / 2,
                      ) + 1}
                    </span>
                  </button>
                  <button onClick={() => requestStart("bot")}>
                    {t("Новая партия", "New game")}
                  </button>
                </>
              ) : (
                <button className="primary" onClick={() => requestStart("bot")}>
                  {t("Начать партию", "Start game")}
                </button>
              )}
              <div className="home-secondary">
                <button onClick={startLesson}>
                  {t("Обучение", "Tutorial")}
                  <small>{t("7 коротких действий", "7 short actions")}</small>
                </button>
                <button onClick={() => setModal("friends")}>
                  {t("С другом", "With a friend")}
                  <small>{t("Рядом или по сети", "Local or online")}</small>
                </button>
              </div>
            </div>
            <div className="difficulty">
              <label htmlFor="level">
                {t("Сложность", "Difficulty")} <b>{settings.level} / 10</b>
              </label>
              <input
                id="level"
                type="range"
                min="1"
                max="10"
                value={settings.level}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, level: Number(e.target.value) }))
                }
              />
              <span>≈{levels[settings.level - 1].elo} {t("Elo Химеры", "Chimera Elo")} · {t("условная шкала, не FIDE", "provisional scale, not FIDE")}</span>
            </div>
            <button
              className="text-button"
              onClick={() => setExpanded(!expanded)}
              aria-expanded={expanded}
            >
              {t("Другие параметры", "More options")} {expanded ? "−" : "+"}
            </button>
            {expanded ? (
              <div className="options">
                <label>
                  {t("Твой цвет", "Your color")}
                  <select
                    value={settings.color}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        color: e.target.value as Color,
                      }))
                    }
                  >
                    <option value="white">{t("Белые", "White")}</option>
                    <option value="black">{t("Чёрные", "Black")}</option>
                  </select>
                </label>
                <button onClick={() => setModal("rules")}>
                  {t("Правила", "Rules")}
                </button>
                <button onClick={exportGame}>
                  {t("Скачать партию", "Download game")}
                </button>
                <label className="import-label">
                  {t("Загрузить партию", "Import game")}
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        if (f.size > 4 * 1024 * 1024) throw new Error();
                        const imported = JSON.parse(await f.text());
                        if (!validateState(imported)) throw new Error();
                        if (saved && !state.result) {
                          setError(
                            t(
                              "Сначала закончи текущую партию или скачай её и начни новую.",
                              "Finish the current game, or download it and start a new one first.",
                            ),
                          );
                          return;
                        }
                        setState(imported);
                        setMode("hotseat");
                        setLocalMode("hotseat");
                        setPast([]);
                        setSaved(true);
                        setScreen("play");
                      } catch {
                        setError(
                          t(
                            "Этот файл не содержит партию Химеры.",
                            "This file does not contain a Chimera game.",
                          ),
                        );
                      }
                    }}
                  />
                </label>
              </div>
            ) : null}
          </div>
          <div className="home-board">
            <Board
              state={createGame()}
              selected={null}
              targets={[]}
              fusionTargets={[]}
              onSelect={() => undefined}
              view="3d"
              flipped={false}
              reduced={settings.reduced}
              lang={lang}
            />
            <div className="home-caption">
              <span>♜</span>
              <span>+</span>
              <span>♞</span>
              <p>
                {t(
                  "Два способа движения. Один точный замысел.",
                  "Two ways to move. One precise idea.",
                )}
              </p>
            </div>
          </div>
        </section>
      ) : (
        <section className="play-layout">
          <div className="match-main">
            {playerStrip(flipped ? "white" : "black")}
            {training && lesson !== null ? (
              <div className="lesson-box">
                <div className="lesson-progress">
                  {lesson + 1} / {lessons.length}
                  <button onClick={finishLesson}>{t("Выйти", "Exit")}</button>
                </div>
                <h2>{lessons[lesson].title[lang]}</h2>
                <p>
                  {lessonDone
                    ? t(
                        "Получилось. Посмотри, как изменилось поле.",
                        "Done. Look at how the board changed.",
                      )
                    : lessons[lesson].text[lang]}
                </p>
                {!lessonDone ? (
                  <p className="lesson-step" aria-live="polite">
                    {lessonPrompt}
                  </p>
                ) : null}
                {lessonDone ? (
                  <button
                    className="primary"
                    onClick={() => {
                      setError("");
                      if (lesson === lessons.length - 1) finishLesson();
                      else {
                        setLesson(lesson + 1);
                        setTraining(lessonState(lesson + 1));
                        setLessonDone(false);
                        resetSelection();
                      }
                    }}
                  >
                    {lesson === lessons.length - 1
                      ? t("Закончить обучение", "Finish tutorial")
                      : t("Дальше", "Next")}
                  </button>
                ) : null}
              </div>
            ) : null}
            <Board
              state={current}
              selected={selected}
              targets={targets}
              fusionTargets={fusionTargets}
              lessonGuide={lessonGuide}
              onSelect={select}
              view={settings.view}
              flipped={flipped}
              reduced={settings.reduced}
              lang={lang}
            />
            {playerStrip(flipped ? "black" : "white", true)}
          </div>
          <aside className="action-rail">
            <div className="turn-state" aria-live="polite">
              <span className="status-stroke" />
              <h2>
                {training && lessonDone
                  ? t("Получилось", "Done")
                  : current.result
                    ? resultText
                    : thinking
                      ? t("Обдумывает ход…", "Thinking…")
                      : turnName}
              </h2>
              <p>
                {training
                  ? lessonDone
                    ? t(
                        "Продолжи обучение кнопкой над доской.",
                        "Continue with the button above the board.",
                      )
                    : lessonPrompt
                  : current.result
                    ? reasonText[current.result.reason]
                    : mode === "online" && !connected
                      ? t("Восстанавливаем соединение…", "Reconnecting…")
                      : mode === "online" && room?.status === "waiting"
                        ? t(
                            "Отправь другу ссылку на комнату",
                            "Send your friend the room link",
                          )
                        : inCheck(current, current.turn)
                          ? t(
                              "Шах. Защити короля.",
                              "Check. Protect your king.",
                            )
                          : t(
                              "Выбери фигуру на поле",
                              "Choose a piece on the board",
                            )}
              </p>
            </div>
            {mode === "online" && session ? (
              <div className="room-share">
                <small>
                  {t("Комната", "Room")} {session.roomId}
                </small>
                <button
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(
                        location.origin + "/chimera/?room=" + session.roomId,
                      )
                      .then(() =>
                        setError(t("Ссылка скопирована", "Link copied")),
                      )
                      .catch(() =>
                        setError(
                          location.origin + "/chimera/?room=" + session.roomId,
                        ),
                      )
                  }
                >
                  {t("Скопировать ссылку", "Copy link")}
                </button>
              </div>
            ) : null}
            <div className="inspector">
              {selectedUnit ? (
                <>
                  <div className="unit-heading">
                    <PieceIcon unit={selectedUnit} size={72} />
                    <div>
                      <h3>
                        {selectedUnit.components
                          .map((c) => names[c.kind][lang])
                          .join(" + ")}
                      </h3>
                      <span>
                        {squareName(selected!)}{" "}
                        {selectedUnit.components.length === 2
                          ? t("· Химера", "· Chimera")
                          : ""}
                      </span>
                    </div>
                  </div>
                  <div className="operations">
                    {(["move", "fuse", "split"] as const).map((kind) => (
                      <button
                        key={kind}
                        disabled={!available.some((a) => a.kind === kind)}
                        className={
                          operation === kind &&
                          available.some((a) => a.kind === kind)
                            ? "active"
                            : ""
                        }
                        onClick={() => {
                          setError("");
                          setOperation(kind);
                          setChoices([]);
                          setHint(null);
                        }}
                      >
                        {kind === "move"
                          ? t("Ходить", "Move")
                          : kind === "fuse"
                            ? t("Соединить", "Fuse")
                            : t("Разделить", "Split")}
                      </button>
                    ))}
                  </div>
                  {operation === "split" ? (
                    <div className="split-parts">
                      <p>
                        {t(
                          "Кто уходит? Вторая часть остаётся.",
                          "Which part moves? The other stays.",
                        )}
                      </p>
                      {selectedUnit.components.map((c, i) => (
                        <button
                          key={c.id}
                          disabled={
                            !!training &&
                            !available.some(
                              (a) =>
                                a.kind === "split" && a.componentId === c.id,
                            )
                          }
                          className={
                            available.some(
                              (a) =>
                                a.kind === "split" && a.componentId === c.id,
                            ) &&
                            (componentId ?? selectedUnit.components[0].id) ===
                              c.id
                              ? "active"
                              : ""
                          }
                          onClick={() => {
                            setError("");
                            setComponentId(c.id);
                          }}
                        >
                          {names[c.kind][lang]}{" "}
                          {selectedUnit.components[0].kind ===
                          selectedUnit.components[1]?.kind
                            ? i + 1
                            : ""}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="operation-help">
                      {activeLesson
                        ? lessonPrompt
                        : operation === "fuse"
                          ? t(
                              "Выбери подсвеченного союзника. Король, ферзь и пешка не соединяются.",
                              "Choose a highlighted ally. Kings, queens and pawns cannot fuse.",
                            )
                          : selectedUnit.components.length === 2
                            ? t(
                                "Обе части перемещаются вместе.",
                                "Both parts travel together.",
                              )
                            : t(
                                "Выбери подсвеченную клетку.",
                                "Choose a highlighted square.",
                              )}
                    </p>
                  )}
                </>
              ) : (
                <div className="empty-inspector">
                  <span className="fusion-symbol">⊕</span>
                  <h3>
                    {t(
                      "У каждой пары свой замысел",
                      "Every pair has a purpose",
                    )}
                  </h3>
                  <p>
                    {t(
                      "Ладья и конь проходят там, где ладья одна не пройдёт. Но при взятии теряются обе части.",
                      "A rook and knight reach places a lone rook cannot. But a capture loses both components.",
                    )}
                  </p>
                </div>
              )}
            </div>
            {hint ? (
              <p className="hint">
                {t("Попробуй", "Try")} {squareName(hint.from)} →{" "}
                {squareName(hint.to)} ·{" "}
                {hint.kind === "fuse"
                  ? t("Соединить", "Fuse")
                  : hint.kind === "split"
                    ? t("Разделить", "Split")
                    : t("Ходить", "Move")}
              </p>
            ) : null}
            {!training ? (
              <div className="rail-tools">
                {current.result ? (
                  <button
                    className="primary"
                    onClick={() =>
                      mode === "online"
                        ? void connect(false)
                        : requestStart(mode)
                    }
                  >
                    {t("Ещё партия", "Play again")}
                  </button>
                ) : null}
                {mode !== "online" ? (
                  <>
                    <button
                      disabled={!past.length || thinking}
                      onClick={() => {
                        const count =
                          mode === "bot" && state.turn === settings.color
                            ? Math.min(2, past.length)
                            : 1;
                        setState(past[past.length - count]);
                        setPast((p) => p.slice(0, -count));
                        resetSelection();
                      }}
                    >
                      {t("Отменить ход", "Undo")}
                    </button>
                    <button disabled={!canAct} onClick={askHint}>
                      {t("Подсказка", "Hint")}
                    </button>
                  </>
                ) : null}
                <button onClick={() => setModal("history")}>
                  {t("Ходы", "Moves")}
                </button>
                <button onClick={() => setModal("rules")}>
                  {t("Правила", "Rules")}
                </button>
                {!current.result ? (
                  <button
                    onClick={() => {
                      if (mode === "online") commit({ kind: "resign" });
                      else {
                        setState(
                          resign(
                            state,
                            mode === "bot" ? settings.color : state.turn,
                          ),
                        );
                        resetSelection();
                      }
                    }}
                  >
                    {t("Сдаться", "Resign")}
                  </button>
                ) : null}
                {actions.some((a) => a.kind === "claim-draw") ? (
                  <button onClick={() => commit({ kind: "claim-draw" })}>
                    {t("Заявить ничью", "Claim draw")}
                  </button>
                ) : null}
                {!current.result ? (
                  <button
                    onClick={() => {
                      if (mode === "online")
                        commit({
                          kind:
                            current.drawOffer === opposite(playerColor)
                              ? "accept-draw"
                              : "offer-draw",
                        });
                      else if (mode === "hotseat")
                        setState(
                          current.drawOffer === opposite(current.turn)
                            ? acceptDraw(state, current.turn)
                            : offerDraw(state, current.turn),
                        );
                      else if (
                        state.ply >= 40 &&
                        Math.abs(
                          material(state, "white") - material(state, "black"),
                        ) < 150
                      )
                        setState({
                          ...state,
                          result: { winner: null, reason: "agreement" },
                        });
                      else
                        setError(
                          t(
                            "Соперник хочет продолжить партию.",
                            "Your opponent wants to keep playing.",
                          ),
                        );
                    }}
                  >
                    {current.drawOffer ===
                    opposite(mode === "hotseat" ? current.turn : playerColor)
                      ? t("Принять ничью", "Accept draw")
                      : current.drawOffer
                        ? t("Ничья предложена", "Draw offered")
                        : t("Предложить ничью", "Offer draw")}
                  </button>
                ) : null}
              </div>
            ) : null}
          </aside>
        </section>
      )}
      {choices.length ? (
        <div className="modal-backdrop">
          <section
            className="modal small"
            role="dialog"
            aria-modal="true"
            aria-label={t("Превращение", "Promotion")}
          >
            <h2>{t("Кем станет пешка?", "Choose the promotion")}</h2>
            <div className="promotion-options">
              {choices.map((a) => (
                <button
                  key={actionKey(a)}
                  disabled={
                    !!training &&
                    lesson !== null &&
                    !lessonAccepts(lesson, current, a)
                  }
                  onClick={() => commit(a)}
                >
                  <PieceIcon
                    unit={{
                      color: current.turn,
                      components: [
                        {
                          id: "promotion",
                          kind: a.promotion ?? "Q",
                          moved: true,
                          origin: a.from,
                        },
                      ],
                    }}
                    size={64}
                  />
                  {names[a.promotion ?? "Q"][lang]}
                </button>
              ))}
            </div>
            <button onClick={() => setChoices([])}>
              {t("Отмена", "Cancel")}
            </button>
          </section>
        </div>
      ) : null}
      {modal ? (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label={modal}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setModal(null)}
              aria-label={t("Закрыть", "Close")}
            >
              ×
            </button>
            {modal === "replace" ? (
              <>
                <h2>{t("Начать новую партию?", "Start a new game?")}</h2>
                <p>
                  {t(
                    "Текущая незаконченная партия будет заменена. Скачай её, если хочешь сохранить.",
                    "The unfinished game will be replaced. Download it if you want to keep it.",
                  )}
                </p>
                <button onClick={exportGame}>
                  {t("Скачать текущую", "Download current game")}
                </button>
                <button className="primary" onClick={() => start(pendingMode)}>
                  {t("Начать новую", "Start new game")}
                </button>
                <button onClick={() => setModal(null)}>
                  {t("Остаться", "Keep playing")}
                </button>
              </>
            ) : null}
            {modal === "settings" ? (
              <>
                <h2>{t("Настройки", "Settings")}</h2>
                <label>
                  {t("Вид доски", "Board view")}
                  <select
                    value={settings.view}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        view: e.target.value as "2d" | "3d",
                      }))
                    }
                  >
                    <option value="3d">3D</option>
                    <option value="2d">2D</option>
                  </select>
                </label>
                <label>
                  {t("Громкость", "Volume")}
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={settings.volume}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        volume: Number(e.target.value),
                      }))
                    }
                  />
                </label>
                <button onClick={() => playCue("fuse", settings.volume)}>
                  {t("Проверить звук", "Test sound")}
                </button>
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={settings.reduced}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, reduced: e.target.checked }))
                    }
                  />
                  {t("Меньше движения", "Reduced motion")}
                </label>
                <p className="muted">
                  {t(
                    "Звук: Kenney, CC0. Модели и оформление созданы для Химеры.",
                    "Audio: Kenney, CC0. Models and artwork created for Chimera.",
                  )}
                </p>
              </>
            ) : null}
            {modal === "friends" ? (
              <>
                <h2>{t("С другом", "With a friend")}</h2>
                <button
                  className="primary"
                  onClick={() => requestStart("hotseat")}
                >
                  {t("На одном устройстве", "On one device")}
                </button>
                <div className="divider" />
                <h3>{t("По сети", "Online")}</h3>
                <label>
                  {t("Твоё имя", "Your name")}
                  <input
                    maxLength={32}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t("Игрок", "Player")}
                  />
                </label>
                <button
                  disabled={connecting}
                  onClick={() => void connect(false)}
                >
                  {t("Создать комнату", "Create room")}
                </button>
                <label>
                  {t("Код комнаты", "Room code")}
                  <input
                    value={roomId}
                    onChange={(e) => setRoomId(e.target.value)}
                    maxLength={64}
                  />
                </label>
                <button
                  disabled={connecting || !roomId.trim()}
                  onClick={() => void connect(true)}
                >
                  {t("Присоединиться", "Join")}
                </button>
                <button
                  onClick={async () => {
                    try {
                      const previous = JSON.parse(
                        localStorage.getItem("chimera.previous-room.v1") ??
                          "null",
                      ) as RoomSession | null;
                      if (!previous) {
                        setError(
                          t(
                            "Предыдущей сетевой партии пока нет.",
                            "There is no previous online game yet.",
                          ),
                        );
                        return;
                      }
                      const snapshot = await readRoom(previous);
                      activeRoom.current = previous.roomId;
                      setSession(previous);
                      latestRoom.current = snapshot;
                      setRoom(snapshot);
                      setMode("online");
                      setScreen("play");
                      setModal(null);
                      setFlipped(previous.side === "black");
                      // Browsing an old result never replaces the active room credential.
                    } catch {
                      setError(
                        t(
                          "Не удалось открыть предыдущую партию.",
                          "Could not open the previous game.",
                        ),
                      );
                    }
                  }}
                >
                  {t("Предыдущая сетевая партия", "Previous online game")}
                </button>
                {session ? (
                  <button
                    onClick={async () => {
                      const savedRoom = readSession();
                      if (!savedRoom) return;
                      try {
                        const snapshot = await readRoom(savedRoom);
                        activeRoom.current = savedRoom.roomId;
                        latestRoom.current = snapshot;
                        setSession(savedRoom);
                        setRoom(snapshot);
                        setMode("online");
                        setScreen("play");
                        setModal(null);
                        setTraining(null);
                        setLesson(null);
                        setFlipped(savedRoom.side === "black");
                      } catch {
                        setError(
                          t(
                            "Не удалось восстановить комнату. Попробуй снова.",
                            "Could not restore the room. Try again.",
                          ),
                        );
                      }
                    }}
                  >
                    {t("Вернуться в комнату", "Return to room")}
                  </button>
                ) : null}
              </>
            ) : null}
            {modal === "history" ? (
              <>
                <h2>{t("Ходы партии", "Game moves")}</h2>
                <ol className="move-list">
                  {current.history.map((h) => (
                    <li key={h.ply}>
                      {h.notation}
                      {h.captured.length === 2 ? (
                        <small>
                          {t("Потеряны обе части", "Both components lost")}
                        </small>
                      ) : null}
                    </li>
                  ))}
                </ol>
                <button onClick={exportGame}>
                  {t("Скачать партию", "Download game")}
                </button>
              </>
            ) : null}
            {modal === "rules" ? (
              <>
                <h2>{t("Как играть", "How to play")}</h2>
                <p>
                  {t(
                    "Побеждай матом. Короля нельзя оставлять под шахом, даже ради соединения.",
                    "Win by checkmate. Never leave your king in check, including after fusion.",
                  )}
                </p>
                <dl>
                  <dt>{t("Соединение", "Fusion")}</dt>
                  <dd>
                    {t(
                      "Свои одиночные ладьи, слоны и кони соединяются ходом одной фигуры на клетку другой. Допустимы и одинаковые пары. Это весь ход.",
                      "Your single rooks, bishops and knights fuse by moving one onto another. Identical pairs are allowed. Fusion takes the entire turn.",
                    )}
                  </dd>
                  <dt>{t("Химера", "Chimera")}</dt>
                  <dd>
                    {t(
                      "Имеет оба способа движения, но использует один за ход. Максимум две части. При взятии исчезают обе.",
                      "Has both movement patterns, using one per turn. At most two components. A capture removes both.",
                    )}
                  </dd>
                  <dt>{t("Разделение", "Splitting")}</dt>
                  <dd>
                    {t(
                      "Одна часть делает свой обычный ход или взятие. Вторая остаётся. Это тоже весь ход.",
                      "One component makes its own ordinary move or capture. The other stays. This also takes the whole turn.",
                    )}
                  </dd>
                  <dt>{t("Обычные правила", "Ordinary rules")}</dt>
                  <dd>
                    {t(
                      "Рокировка, взятие на проходе и выбор превращения сохраняются. Ладья после соединения навсегда теряет право рокировки. Третье повторение или 50 тихих ходов позволяют заявить ничью; пятое повторение или 75 ходов завершают её автоматически.",
                      "Castling, en passant and promotion choices remain. A rook permanently loses castling rights after fusion. Claim a draw after three repetitions or 50 quiet moves; five repetitions or 75 moves draw automatically.",
                    )}
                  </dd>
                </dl>
                <button className="primary" onClick={startLesson}>
                  {t("Попробовать в обучении", "Try the tutorial")}
                </button>
                <p className="muted">
                  {t(
                    "Уровни ботов — внутренние ориентиры, не рейтинг FIDE.",
                    "Bot levels are internal estimates, not FIDE ratings.",
                  )}
                </p>
              </>
            ) : null}
          </section>
        </div>
      ) : null}
    </main>
  );
}
