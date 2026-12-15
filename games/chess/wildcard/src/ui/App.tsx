import { TutorialEntry } from "@iva-games/chess-guide/tutorial";
import { ChessCameraControl } from '@iva-games/chess-table/camera'
import { archivedSeat, rememberSeat, useDirectInvitation, invitationError, InviteAddress } from "@iva-games/chess-guide/invitation";
import { ChessCollectionLink } from '@iva-games/chess-guide/collection-link';
import { WildcardRules, CardCatalogue } from "./Rules";
import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import {
  applyCommand,
  createInitialState,
  deckForSize,
  file,
  frozen,
  legalActions,
  opposite,
  pieceAt,
  projectState,
  rank,
  squareAt,
} from "../core";
import type {
  Action,
  CardAction,
  Command,
  CardType,
  GameState,
  Promotion,
  Square,
} from "../core";
import { LEVELS } from "../engine/search";
import {
  adoptRoomSnapshot,
  createRoom,
  joinRoom,
  newToken,
  readRoom,
  sendCommand,
} from "../online/client";
import type { RoomCredentials, RoomSnapshot } from "../online/protocol";
import { Board2D } from "./Board2D";
import { checkedKing, describeTurn, recoverSavedTurn, TurnReview } from "./LastTurn";
import { CardArt, PlayingCard } from "./Card";
import {
  CARD_TEXT,
  RARITIES,
  PIECES,
  sideName,
  tr,
  effectDeadline,
  cardTargetHint,
  cardTactic,
  reversePawnHint,
} from "./text";
import { playEvents, sound, unlockAudio } from "./audio";
import { LessonNav, useLessonField, useLessonJournal } from "@iva-games/chess-guide/lesson";
import { challenge, deal, deals, extras, followUps, lessonText, matchesLesson, readDeal, replayDeal } from "./tutorial";
import {
  lastSessionIsOnline,
  rememberSession,
  readCredentials,
  readPreferences,
  readSave,
  writeCredentials,
  writePreferences,
  writeSave,
} from "./storage";
import type { Save } from "./storage";
const Board3D = lazy(() => import("./Board3D"));
class SceneBoundary extends Component<
  { children: ReactNode; onError: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
function Modal({
  lang,
  children,
  title,
  onClose,
}: {
  lang: "ru" | "en";
  children: ReactNode;
  title: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="wc-modal"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button onClick={onClose} aria-label={lang === "ru" ? "Закрыть" : "Close"}>
          ×
        </button>
      </header>
      {children}
    </dialog>
  );
}
const firstDeal = deal();
export default function App() {
  const [prefs, setPrefs] = useState(readPreferences),
    [saved, setSaved] = useState<Save | null>(readSave),
    [state, setState] = useState<GameState | null>(
      () => readSave()?.state ?? null,
    ),
    [matchMode, setMode] = useState<"bot" | "hotseat" | "online">(() =>
      lastSessionIsOnline() ? "online" : (readSave()?.mode ?? "bot"),
    ),
    [screen, setScreen] = useState<"home" | "play">("home"),
    [modal, setModal] = useState<
      | "settings"
      | "rules"
      | "deck"
      | "pile"
      | "review"
      | "catalogue"
      | "card-info"
      | "friend"
      | "new"
      | "menu"
      | "replace"
      | "draw"
      | null
    >(() => location.hash === "#wildcard-cards" ? "catalogue" : null),
    [history, setHistory] = useState<GameState[]>(
      () => readSave()?.history ?? [],
    );
  useEffect(() => {
    const navigate = () => {
      if (location.hash === "#wildcard-cards") setModal("catalogue");
      else setModal(previous => previous === "catalogue" ? "rules" : previous);
    };
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  const closeCatalogue = (returnToRules: boolean) => {
    if (location.hash === "#wildcard-cards") window.history.replaceState(window.history.state, "", location.pathname + location.search);
    setModal(returnToRules ? "rules" : null);
  };
  const [credentials, setCredentials] = useState<RoomCredentials | null>(
      readCredentials,
    ),
    [room, setRoom] = useState<RoomSnapshot | null>(null),
    [roomInput, setRoomInput] = useState(
      () => new URLSearchParams(location.search).get("room") ?? "",
    ),
    [networkBusy, setNetworkBusy] = useState(false),
    [networkError, setNetworkError] = useState(""),
    [onlinePending, setOnlinePending] = useState<{
      id: string;
      revision: number;
      command: Command;
    } | null>(null);
  const journal = useLessonJournal("wildcard", firstDeal, readDeal);
  const frame = journal.frame;
  const [tutorial, showTutorial] = useState(false);
  const mode = tutorial ? "hotseat" : matchMode;
  const lesson = tutorial ? frame.index : null;
  const lessonDone = tutorial && !!frame.played;
  const [selected, setSelected] = useLessonField(journal, tutorial, "selected", null),
    [cardId, setCardId] = useLessonField(journal, tutorial, "cardId", null),
    [target, setTarget] = useLessonField(journal, tutorial, "target", null),
    [firstId, setFirstId] = useLessonField(journal, tutorial, "firstId", null),
    [axis, setAxis] = useLessonField(journal, tutorial, "axis", "rank"),
    [shift, setShift] = useLessonField(journal, tutorial, "shift", 1),
    [pending, setPending] = useLessonField(journal, tutorial, "pending", null),
    [promotion, setPromotion] = useLessonField(journal, tutorial, "promotion", "queen"),
    [matchCurtain, setCurtain] = useState(false),
    [hotseatFlipped, setHotseatFlipped] = useState(false),
    [botThinking, setBotThinking] = useState(false),
    [toast, setToast] = useState("");
  const curtain = !tutorial && matchCurtain;
  const activeSession = useRef<RoomCredentials | null>(credentials);
  const adoptRoom = useCallback(
    (next: RoomSnapshot, requested: RoomCredentials) => {
      setRoom((current) =>
        adoptRoomSnapshot(current, next, activeSession.current, requested),
      );
    },
    [],
  );
  const [newMode, setNewMode] = useState<"bot" | "hotseat">("bot");
  const lang = prefs.lang,
    t = (ru: string, en: string) => tr(lang, ru, en);
  const activeState = useMemo(() => tutorial ? replayDeal(frame) : state ?? createInitialState(1),
    [tutorial, state, frame.index, frame.played, frame.step]);
  const view = useMemo(() => {
    if (mode === "online" && room) return room.state;
    const player = projectState(activeState, mode === "bot" || tutorial ? "white" : activeState.side);
    if (!tutorial && !player.lastTurn) {
      const previous = history.findLast(item => item.turnSerial === player.turnSerial - 1);
      if (previous) player.lastTurn = recoverSavedTurn(player, previous);
    }
    return player;
  }, [activeState, mode, room, tutorial, history]);
  const selectedCard = view.hand.find((c) => c.id === cardId),
    cardType = selectedCard?.type,
    cardInfo = cardType ? CARD_TEXT[cardType] : null;
  const lastPlayedId = view.playedCards?.at(-1),
    lastPlayedSide = view.discards.white.some(c => c.id === lastPlayedId) ? "white" : "black",
    lastPlayedCard = view.discards[lastPlayedSide].find(c => c.id === lastPlayedId),
    playedCount = view.playedCards?.length ?? 0;
  const composition = deckForSize(view.handCounts.white + view.deckCounts.white + view.discards.white.length);
  const usesMove = cardType === "reverse" || cardType === "quarantine" || cardType === "mirror" || cardType === "phase" || cardType === "jester_leap";
  const actions = view.legalActions,
    ours = view.viewer === view.side,
    canAct =
      screen === "play" &&
      ours &&
      !view.outcome &&
      !curtain &&
      (tutorial ? !lessonDone && !frame.library : !botThinking && !networkBusy && !onlinePending) &&
      (mode !== "online" || room?.status === "playing");
  const playableCards = useMemo(() => {
    const ids = new Set(actions.flatMap(a => a.type === "play" ? [a.cardId] : []));
    return new Set(view.hand.filter(c => ids.has(c.id)).map(c => c.type));
  }, [actions, view.hand]);
  const checkSquare = checkedKing(view);
  const recentAction = describeTurn(view, lang);
  const lessonConfirm = tutorial && !!pending;
  const clearChoice = useCallback(() => {
    setModal(current => current === "card-info" ? null : current);
    if (tutorial) {
      if (lessonConfirm) journal.back();
      journal.edit({ selected: null, cardId: null, target: null, firstId: null,
        pending: null, promotion: "queen", miss: false });
      return;
    }
    setSelected(null);
    setCardId(null);
    setTarget(null);
    setFirstId(null);
    setPending(null);
    setPromotion("queen");
  }, [tutorial, lessonConfirm]);
  useEffect(() => {
    if (!cardId || modal) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape") clearChoice();
    };
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [cardId, modal, clearChoice]);
  useDirectInvitation(id => {
    setModal("friend");
    if (!id) { setNetworkError("roomMissing"); return; }
    void connect(true, id);
  });
  useEffect(() => {
    document.documentElement.lang = lang;
    writePreferences(prefs);
  }, [prefs, lang]);
  useEffect(() => {
    if (state && !tutorial && mode !== "online") {
      const save: Save = {
        version: 1,
        state,
        mode,
        level: prefs.level,
        history,
      };
      if (!writeSave(save))
        setToast(
          tr(
            prefs.lang,
            "Не удалось сохранить на устройстве. Освободите место.",
            "Could not save on this device. Free some storage.",
          ),
        );
      setSaved(save);
    }
  }, [state, mode, prefs.level, history, tutorial]);
  useEffect(() => {
    const lose = () => {
      setPrefs((p) => ({ ...p, view: "2d" }));
      setToast(
        tr(lang, "Включена плоская доска", "Switched to the flat board"),
      );
    };
    document.addEventListener("wildcard-context-lost", lose);
    return () => document.removeEventListener("wildcard-context-lost", lose);
  }, [lang]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (!credentials || mode !== "online" || screen !== "play") return;
    let disposed = false;
    const poll = async () => {
      try {
        const next = await readRoom(credentials);
        if (!disposed) {
          adoptRoom(next, credentials);
          setNetworkError("");
        }
      } catch {
        if (!disposed) setNetworkError("network");
      }
    };
    void poll();
    const id = setInterval(() => void poll(), 1100);
    return () => {
      disposed = true;
      clearInterval(id);
    };
  }, [credentials, mode, screen]);
  useEffect(() => {
    if (!tutorial) clearChoice();
  }, [view.turnSerial, clearChoice, tutorial]);
  const handleCommandError = useCallback(
    async (error: unknown, requested: RoomCredentials) => {
      if (
        activeSession.current?.token !== requested.token ||
        activeSession.current?.roomId !== requested.roomId
      )
        return;
      if (error instanceof Error && ["conflict","commandConflict","staleRevision"].includes(error.message)) {
        try {
          adoptRoom(await readRoom(requested), requested);
          setOnlinePending(null);
          setNetworkError("");
          setToast(
            tr(
              lang,
              "Позиция обновилась. Выберите ход заново.",
              "The position changed. Choose your move again.",
            ),
          );
          return;
        } catch {
          /* The unacknowledged command remains available for recovery. */
        }
      }
      setNetworkError("network");
    },
    [adoptRoom, lang],
  );
  const commit = useCallback(
    async (command: Command) => {
      unlockAudio();
      if (tutorial) {
        if (command.type !== "play" || !matchesLesson(frame.index, command)) {
          journal.edit({ miss: true });
          return;
        }
        const { events } = applyCommand(activeState, command);
        journal.advance({ ...deal(frame.index), played: command });
        playEvents(events, prefs.volume);
        return;
      }
      clearChoice();
      if (mode === "online" && credentials && room) {
        const item = {
          id: crypto.randomUUID(),
          revision: room.revision,
          command,
        };
        setOnlinePending(item);
        setNetworkBusy(true);
        try {
          const next = await sendCommand(
            credentials,
            item.revision,
            item.command,
            item.id,
          );
          adoptRoom(next, credentials);
          setOnlinePending(null);
          setNetworkError("");
          if (prefs.volume) void sound("chipLay1", prefs.volume * 0.6);
        } catch (error) {
          await handleCommandError(error, credentials);
        } finally {
          setNetworkBusy(false);
        }
        return;
      }
      if (!state) return;
      try {
        const actor =
          mode === "bot" && command.type === "resign" ? "white" : state.side;
        const transition = applyCommand(state, command, actor);
        setHistory((h) => [...h, state].slice(-8));
        setState(transition.state);
        playEvents(transition.events, prefs.volume);
        if (mode === "hotseat" && !transition.state.outcome)
          setCurtain(true);
      } catch {
        setToast(
          tr(
            lang,
            "Этот ход не разрешён. Выберите другой.",
            "That action is not legal. Choose another.",
          ),
        );
      }
    },
    [
      mode,
      credentials,
      room,
      state,
      tutorial,
      activeState,
      frame,
      prefs.volume,
      lang,
      clearChoice,
    ],
  );
  useEffect(() => {
    if (
      mode !== "bot" ||
      tutorial ||
      screen !== "play" ||
      !state ||
      state.side !== "black" ||
      state.outcome ||
      modal
    )
      return;
    setBotThinking(true);
    const worker = new Worker(
        new URL("../engine/search.worker.ts", import.meta.url),
        { type: "module" },
      ),
      id = state.turnSerial;
    let cancelled = false;
    worker.onmessage = (event) => {
      if (cancelled || event.data.id !== id) return;
      setBotThinking(false);
      if (event.data.action) void commit(event.data.action);
    };
    worker.onerror = () => {
      if (!cancelled) {
        setBotThinking(false);
        const fallback = legalActions(state)[0];
        if (fallback) void commit(fallback);
      }
    };
    const timer = setTimeout(
      () =>
        worker.postMessage({
          id,
          view: projectState(state, "black"),
          level: prefs.level,
          seed: state.turnSerial * 7919 + 41,
        }),
      450,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
      worker.terminate();
      setBotThinking(false);
    };
  }, [state, mode, tutorial, screen, prefs.level, modal, commit]);
  function newGame(nextMode: "bot" | "hotseat") {
    rememberSession("local");
    setHotseatFlipped(false);
    setMode(nextMode);
    setState(createInitialState(crypto.getRandomValues(new Uint32Array(1))[0]));
    setHistory([]);
    showTutorial(false);
    setCurtain(nextMode === "hotseat");
    setModal(null);
    setScreen("play");
    if (!tutorial) { clearChoice(); setAxis("rank"); setShift(1); }
    if (prefs.volume) void sound("cardShuffle", prefs.volume * 0.6);
  }
  function startRequest(nextMode: "bot" | "hotseat") {
    if (saved && !saved.state.outcome) {
      setNewMode(nextMode);
      setModal("replace");
    } else newGame(nextMode);
  }
  function leaveTutorial() {
    showTutorial(false);
    setModal(null);
    setScreen(matchMode === "online" ? "play" : "home");
  }
  function startLesson() {
    journal.begin();
    showTutorial(true);
    setToast("");
    setModal(null);
    setScreen("play");
  }
  function continueGame() {
    showTutorial(false);
    if (!tutorial) clearChoice();
    if (mode === "online" && credentials) {
      setMode("online");
    } else if (saved) {
      setState(saved.state);
      setMode(saved.mode);
      setHistory(saved.history);
      setCurtain(saved.mode === "hotseat");
    }
    setScreen("play");
    setModal(null);
  }
  function cardActions(): CardAction[] {
    return actions
      .filter(
        (a): a is CardAction =>
          a.type === "play" &&
          view.hand.find((c) => c.id === a.cardId)?.type === cardType,
      )
      .filter((a) => lesson === null || matchesLesson(lesson, a))
      .map((a) => ({ ...a, cardId: cardId! }));
  }
  function chooseResults(choices: Action[]) {
    if (!choices.length) return false;
    if (tutorial) {
      journal.advance({ ...frame, miss: false, pending: choices, promotion: "queen" });
    } else {
      setPending(choices);
      setPromotion("queen");
    }
    return true;
  }
  function chooseSquare(square: Square) {
    // Confirmation is a stable preview. Back explicitly reopens targeting.
    if (!canAct || pending) return;
    const p = pieceAt(view, square);
    if (tutorial) {
      const wrong = !cardType || (!targets.includes(square) && p?.id !== firstId);
      journal.edit({ miss: wrong });
      if (wrong) return;
    }
    if (cardType) {
      let list = cardActions();
      if (cardType === "quarantine" && !target) {
        if (list.some((a) => a.target === square)) {
          setTarget(square);
          setSelected(null);
        }
        return;
      }
      if (cardType === "cryo") {
        const freeze = list.find(a => a.targetId === p?.id);
        if (freeze) void commit(freeze);
        return;
      }
      if (cardType === "debt" || cardType === "metamorphosis" || cardType === "royal_swap") {
        if (chooseResults(list.filter((a) => a.targetId === p?.id)))
          setFirstId(p?.id ?? null);
        return;
      }
      if (cardType === "front") {
        if (
          chooseResults(
            list.filter(
              (a) =>
                a.axis === axis &&
                a.line === (axis === "file" ? file(square) : rank(square)),
            ),
          )
        )
          setTarget(square);
        return;
      }
      if (cardType === "tectonic") {
        if (
          chooseResults(
            list.filter(
              (a) => a.line === rank(square) && a.direction === shift,
            ),
          )
        )
          setTarget(square);
        return;
      }
      if (cardType === "fate") {
        if (!firstId) {
          if (p && list.some((a) => a.targetId === p.id || a.secondId === p.id))
            setFirstId(p.id);
        } else if (p?.id === firstId) {
          setFirstId(null);
          setPending(null);
        } else
          chooseResults(
            list.filter(
              (a) =>
                (a.targetId === firstId && a.secondId === p?.id) ||
                (a.secondId === firstId && a.targetId === p?.id),
            ),
          );
        return;
      }
      if (cardType === "harpoon") {
        if (!firstId || p?.id === firstId) {
          setFirstId(!firstId && list.some(a => a.targetId === p?.id) ? p!.id : null);
        } else {
          const choices = list.filter(a => a.targetId === firstId && a.secondId === p?.id);
          if (chooseResults(choices)) setTarget(choices[0].target!);
        }
        return;
      }
      if (cardType === "duplicate") {
        if (!firstId) {
          if (p?.side === view.side && list.some(a => a.targetId === p.id)) setFirstId(p.id);
        } else if (p?.id === firstId) setFirstId(null);
        else if (chooseResults(list.filter(a => a.targetId === firstId && a.target === square))) setTarget(square);
        return;
      }
      list = list.filter(
        (a) => cardType !== "quarantine" || a.target === target,
      );
      if (selected) {
        const choices = list.filter(
          (a) => a.move?.pieceId === selected && a.move.to === square,
        );
        if (choices.length) {
          if ((cardType === "reverse" || cardType === "quarantine") && choices.length === 1 && !choices[0].move?.promotion)
            void commit(choices[0]);
          else chooseResults(choices);
          return;
        }
      }
      if (p?.side === view.side && list.some(a => a.move?.pieceId === p.id)) {
        setSelected(p.id);
      } else if (!tutorial && cardType === "reverse" && p?.type === "pawn" && p.side === view.side) {
        setToast(reversePawnHint(view, p, lang));
      }
    } else {
      if (selected) {
        const choices = actions.filter(
          (a) => a.type === "move" && a.pieceId === selected && a.to === square,
        );
        if (choices.length) {
          if (choices.length === 1) void commit(choices[0]);
          else chooseResults(choices);
          return;
        }
      }
      setSelected(p?.side === view.side && !frozen(view, p.id) ? p.id : null);
    }
  }
  const targets = useMemo(() => {
    if (!canAct) return [];
    if (!cardType)
      return actions
        .filter((a) => a.type === "move" && a.pieceId === selected)
        .map((a) => (a.type === "move" ? a.to : ""));
    const list = cardActions();
    const preview = pending?.[0];
    if (preview?.type === "play" && preview.move) return [preview.move.to];
    if (preview?.type === "play" && !preview.move) {
      return view.pieces
        .filter((p) =>
          cardType === "front"
            ? p.type !== "king" &&
              (preview.axis === "file" ? file(p.square) : rank(p.square)) ===
                preview.line
            : cardType === "tectonic"
              ? rank(p.square) === preview.line
              : p.id === preview.targetId || p.id === preview.secondId,
        )
        .map((p) => p.square);
    }
    if (cardType === "quarantine" && !target)
      return [...new Set(list.map((a) => a.target!))];
    if (usesMove) {
      const choices = list.filter(
        (a) => cardType !== "quarantine" || a.target === target,
      );
      // Before choosing a mover, highlight the pieces the next prompt asks for.
      if (!selected)
        return view.pieces
          .filter((p) => choices.some((a) => a.move?.pieceId === p.id))
          .map((p) => p.square);
      return choices
        .filter((a) => a.move?.pieceId === selected)
        .map((a) => a.move!.to);
    }
    if (cardType === "cryo" || cardType === "debt" || cardType === "metamorphosis" || cardType === "royal_swap")
      return list.map(
        (a) => view.pieces.find((p) => p.id === a.targetId)!.square,
      );
    if (cardType === "fate")
      return view.pieces
        .filter(
          (p) =>
            p.id !== firstId &&
            list.some((a) =>
              firstId
                ? (a.targetId === firstId && a.secondId === p.id) ||
                  (a.secondId === firstId && a.targetId === p.id)
                : a.targetId === p.id || a.secondId === p.id,
            ),
        )
        .map((p) => p.square);
    if (cardType === "harpoon")
      return view.pieces.filter(p => list.some(a => firstId
        ? a.targetId === firstId && a.secondId === p.id
        : a.targetId === p.id)).map(p => p.square);
    if (cardType === "duplicate")
      return firstId
        ? [...new Set(list.filter(a => a.targetId === firstId).map(a => a.target!))]
        : view.pieces.filter(p => list.some(a => a.targetId === p.id)).map(p => p.square);
    // A rank/file card accepts every square in its legal lines, including empty
    // squares. Show the line, not just the pieces standing on it.
    return Array.from({ length: 64 }, (_, i) =>
      squareAt(i % 8, Math.floor(i / 8))!,
    ).filter((square) =>
      list.some((a) =>
        cardType === "front"
          ? a.axis === axis &&
            a.line === (axis === "file" ? file(square) : rank(square))
          : a.direction === shift && a.line === rank(square),
      ),
    );
  }, [
    actions,
    selected,
    cardType,
    target,
    firstId,
    axis,
    shift,
    canAct,
    cardId,
    pending,
    lesson,
  ]);
  const pendingAction =
    pending?.find(
      (a) =>
        (a.type === "move"
          ? a.promotion
          : (a.move?.promotion ?? Object.values(a.promotions ?? {})[0])) ===
        promotion,
    ) ?? pending?.[0];
  const hasPromotion = !!pending?.some((a) =>
    a.type === "move"
      ? a.promotion
      : a.move?.promotion || Object.keys(a.promotions ?? {}).length,
  );
  const boardProps = {
    view,
    lang,
    selected: firstId ?? selected,
    chosenSquares: target ? [target] : [],
    targets,
    targetMode:
      cardType &&
      !(usesMove && selected)
        ? ("card" as const)
        : ("move" as const),
    onSquare: chooseSquare,
    flipped:
      mode === "online"
        ? view.viewer === "black"
        : mode === "hotseat" && !tutorial && hotseatFlipped,
    lastSquares: view.lastTurn?.squares ?? (view.lastMove ? [view.lastMove.from, view.lastMove.to] : []),
    cardPlayed: !!view.lastTurn?.cardType,
    checkedSquare: checkSquare,
    disabled: !canAct || !!pending,
  };
  async function connect(join: boolean, requested = roomInput.trim()) {
    setNetworkBusy(true);
    setNetworkError("");
    try {
      const pendingKey = "iva.wildcard.pending-room.v1",
        intent = join ? requested : "create";
      let savedPending: { intent: string; token: string } | null = null;
      try {
        savedPending = JSON.parse(localStorage.getItem(pendingKey) || "null");
      } catch {
        /* A new invitation may be prepared. */
      }
      const token =
        archivedSeat("wildcard",intent,credentials)?.token ?? (savedPending?.intent === intent ? savedPending.token : newToken());
      localStorage.setItem(pendingKey, JSON.stringify({ intent, token }));
      const next = join
        ? await joinRoom(intent, token)
        : await createRoom(token);
      const c = {
        roomId: next.roomId,
        token: next.token ?? token,
        side: next.side,
      };
      rememberSeat("wildcard",credentials,c);
      writeCredentials(c);
      rememberSession("online");
      activeSession.current = c;
      setCredentials(c);
      adoptRoom(next, c);
      setOnlinePending(null);
      setNetworkError("");
      setMode("online");
      showTutorial(false);
      if (!tutorial) clearChoice();
      setModal(null);
      setScreen("play");
      setCurtain(false);
      localStorage.removeItem(pendingKey);
    } catch (e) {
      setNetworkError(e instanceof Error ? e.message : "network");
    } finally {
      setNetworkBusy(false);
    }
  }
  const step = frame.step ?? 0;
  const branch = tutorial && followUps(frame)[step];
  const last = frame.index === challenge;
  const elective = frame.index > challenge;
  const cardPanel = tutorial && <div className="lesson" data-miss={frame.miss || undefined}>
    {frame.library ? <>
      <span>{t("Ещё карты · выберите задачу", "More cards · pick a challenge")}</span>
      <div className="deal-choices">
        {extras.map(({ card }, i) => <button key={card}
          onClick={() => journal.advance(deal(challenge + i + 1))}>
          {CARD_TEXT[card][lang][0]}{card === "mirror" ? t(" · старая колода", " · old deck") : ""}
        </button>)}
      </div>
    </> : <>
      <span>
        {last ? t("Спасение короля", "Save the king") :
          elective ? CARD_TEXT[deals[frame.index].card][lang][0] :
            t("Урок ", "Lesson ") + (frame.index + 1) + " / " + challenge}
        {" · "}{lessonDone ? step ? t("Сравнение", "What changed") : t("Итог", "Result") :
          frame.index ? t("Новая позиция", "New position") : t("Белые", "White")}
      </span>
      <p role="status">{lessonText(frame, activeState, lang)}</p>
      <div className="deal-actions">
        {branch && <button onClick={() => journal.advance({ ...frame, step: step + 1 })}>
          {branch.label[lang === "ru" ? 0 : 1]}
        </button>}
        {lessonDone && !last && <button className="primary" onClick={() =>
          journal.advance(deal(elective ? challenge : frame.index + 1))}>
          {frame.index === challenge - 1 || elective ? t("Испытание", "Challenge") : t("Дальше", "Next")}
        </button>}
        {!lessonDone && (last || elective) && !pending && <button className="text-button"
          onClick={() => journal.edit({ hint: !(frame.hint || frame.miss), miss: false })}>
          {frame.hint || frame.miss ? t("К задаче", "Task") : t("Подсказка", "Hint")}
        </button>}
        {lessonDone && last && <button className="primary" onClick={() => {
          leaveTutorial();
          setModal("new");
        }}>{t("Новая партия", "New game")}</button>}
        {lessonDone && frame.index >= challenge - 1 && <button onClick={() => journal.advance({ ...frame, library: true })}>
          {t("Ещё карты", "More cards")}
        </button>}
        {lessonDone && (last || frame.index === challenge - 1) &&
          <button aria-label={t("Завершить обучение", "Finish tutorial")} onClick={() => { journal.finish(); leaveTutorial(); }}>{t("Закончить", "Finish tutorial")}</button>}
      </div>
    </>}
  </div>;
  const title = t("Джокер", "Wildcard"),
    unfinished =
      (mode === "online" && !!credentials) || (!!saved && !saved.state.outcome);
  return (
    <main
      data-lesson={tutorial ? (frame.library ? "library" : lessonDone ? "result" : "play") : undefined}
      className={`wc-app ${screen === "home" ? "is-home" : ""}`}
      onPointerDown={() => unlockAudio()}
    >
      <header className="wc-topbar">
        {tutorial
          ? <LessonNav game="wildcard" ru={lang === "ru"} back={journal.canBack ? journal.back : cardId ? clearChoice : undefined}
              restart={journal.restart} leave={leaveTutorial} failed={journal.failed}/>
          : <ChessCollectionLink lang={prefs.lang} />}
        <button
          className="wc-brand"
          onClick={() => (screen === "play" ? setModal("menu") : undefined)}
        >
          <span>♧</span>
          {title}
        </button>
        <div className="wc-tools">
          <button
            onClick={() =>
              setPrefs((p) => ({ ...p, volume: p.volume ? 0 : 0.45 }))
            }
            aria-label={
              prefs.volume
                ? t("Выключить звук", "Mute sound")
                : t("Включить звук", "Enable sound")
            }
          >
            {prefs.volume ? "♪" : "♩"}
          </button>
          <button
            onClick={() => setModal("settings")}
            aria-label={t("Настройки", "Settings")}
          >
            ⚙
          </button>
          <button
            onClick={() =>
              setPrefs((p) => ({ ...p, lang: p.lang === "ru" ? "en" : "ru" }))
            }
          >
            {lang === "ru" ? "EN" : "RU"}
          </button>
          {screen === "play" && (
            <button onClick={() => setModal("menu")}>
              {t("Меню", "Menu")}
            </button>
          )}
        </div>
      </header>
      {screen === "home" ? (
        <section className="wc-home">
          <div className="wc-home-art" aria-hidden="true">
            <div className="table-diamond">♧</div>
            <div className="hero-cards">
              {(["cryo", "fate", "debt"] as const).map((type) => (
                <PlayingCard key={type} type={type} lang={lang} disabled />
              ))}
            </div>
          </div>
          <div className="wc-home-copy">
            <h1>{t("Ваша следующая\nхитрость.", "Your next\ntrick.")}</h1>
            <p>
              {t(
                "Знакомая доска. Следующий ход может быть картой.",
                "A familiar board. Your next move could be a card.",
              )}
            </p>
            <button
              className="primary"
              onClick={() => (unfinished ? continueGame() : setModal("new"))}
            >
              {unfinished
                ? t("Продолжить", "Continue")
                : t("Новая партия", "New game")}
            </button>
            <div className="home-links">
              <TutorialEntry game="wildcard" language={lang} onStart={startLesson} resume={journal.resume}>
                {journal.resume ? t("Продолжить обучение", "Resume tutorial") : t("Обучение", "Tutorial")}
              </TutorialEntry>
              <button onClick={() => setModal("friend")}>
                {t("С другом", "With a friend")}
              </button>
              <button onClick={() => setModal("settings")}>
                {t("Настройки", "Settings")}
              </button>
            </div>
            {saved?.state.outcome && (
              <p className="last-result">
                {t("Предыдущая партия завершена.", "Previous game finished.")}{" "}
                <button onClick={continueGame}>
                  {t("Посмотреть", "Review")}
                </button>
              </p>
            )}
            <button className="text-button" onClick={() => setModal("rules")}>
              {t("Правила игры", "Game rules")}
            </button>
          </div>
        </section>
      ) : mode === "online" && !room ? (
        <section className="online-loading">
          <h2>{t("Возвращаемся за стол…", "Returning to your table…")}</h2>
          <p>
            {networkError
              ? t(
                  "Связь прервалась. Повторяем подключение.",
                  "Connection interrupted. Reconnecting.",
                )
              : t("Восстанавливаем вашу партию.", "Restoring your game.")}
          </p>
          <button onClick={() => setModal("friend")}>
            {t("С другом", "With a friend")}
          </button>
        </section>
      ) : (
        <section className="wc-game" data-preview={lessonConfirm || undefined}>
          <div className="opponent-row">
            <div>
              <span className="player-token">
                {view.viewer === "black" ? "♙" : "♟"}
              </span>
              <strong>
                {mode === "bot"
                  ? t("Иллюзионист", "The illusionist")
                  : sideName(lang, opposite(view.viewer ?? view.side))}
              </strong>
              <small>
                {mode === "bot"
                  ? `${t("Уровень", "Level")} ${prefs.level} · ≈${LEVELS[prefs.level - 1].elo} Elo`
                  : mode === "online"
                    ? (room?.players[opposite(view.viewer ?? "white")]?.name ??
                      t("Ожидание друга", "Waiting for friend"))
                    : tutorial ? t("Учебный пример", "Tutorial") : t("За одним столом", "At the same table")}
              </small>
            </div>
            <div
              className="enemy-cards"
              aria-label={`${t("Карт соперника", "Opponent cards")}: ${view.handCounts[opposite(view.viewer ?? view.side)]}`}
            >
              {Array.from(
                { length: view.handCounts[opposite(view.viewer ?? view.side)] },
                (_, i) => (
                  <i key={i}>♧</i>
                ),
              )}
              {view.handCounts[opposite(view.viewer ?? view.side)] > 2 && (
                <b className="enemy-hand-count">×{view.handCounts[opposite(view.viewer ?? view.side)]}</b>
              )}
              <span>
                {view.deckCounts[opposite(view.viewer ?? view.side)]}{" "}
                {t("в колоде", "in deck")}
              </span>
            </div>
            {prefs.view === "3d" && <ChessCameraControl ru={prefs.lang === "ru"} />}
            <button
              className="view-switch"
              onClick={() =>
                setPrefs((p) => ({
                  ...p,
                  view: p.view === "3d" ? "2d" : "3d",
                }))
              }
            >
              {prefs.view === "3d" ? "2D" : "3D"}
            </button>
          </div>
          <div className="table-layout">
            <div className="board-wrap">
              {prefs.view === "3d" ? (
                <SceneBoundary
                  onError={() => setPrefs((p) => ({ ...p, view: "2d" }))}
                >
                  <Suspense fallback={null}>
                    <Board3D {...boardProps} />
                  </Suspense>
                </SceneBoundary>
              ) : (
                <Board2D {...boardProps} />
              )}
              {prefs.view === "3d" && (
                <div className="keyboard-board">
                  <Board2D {...boardProps} />
                </div>
              )}
            </div>
            <aside
              className="action-panel"
              data-card-selected={cardInfo && !lessonDone ? true : undefined}
              aria-live="polite"
              key={tutorial ? frame.index + "-" + (frame.library ? "library" : lessonDone ? "result" : "play") : "match"}
            >
              <div className="turn-label">
                {view.outcome
                  ? t("Партия завершена", "Game finished")
                  : botThinking
                    ? t("Иллюзионист думает…", "The illusionist is thinking…")
                    : room?.status === "waiting" && mode === "online"
                      ? t("Ждём друга", "Waiting for a friend")
                      : sideName(lang, view.side) + t(" ходят", " to move")}
                {checkSquare && !view.outcome && (
                  <b>{t("Шах", "Check")} · {checkSquare}</b>
                )}
              </div>
              {!tutorial && !cardInfo && recentAction.length > 0 && (
                <div className="last-action">
                  <div>
                    <small>{t("Последний ход", "Last move")} · {sideName(lang, opposite(view.side))}</small>
                    {view.lastTurn?.cardType && <strong>{CARD_TEXT[view.lastTurn.cardType][lang][0]}</strong>}
                    <p>{recentAction.join(" · ")}</p>
                  </div>
                  {view.lastTurn && <button className="review-button" onClick={() => setModal("review")}>
                    {t("Посмотреть ход", "Review move")}
                  </button>}
                </div>
              )}
              {cardPanel}
              {pending && (
                <div className="confirm-action">
                  {hasPromotion && (
                    <label>
                      {t("Превращение", "Promotion")}
                      <select
                        aria-label={t("Превращение", "Promotion")}
                        value={promotion}
                        onChange={(e) =>
                          setPromotion(e.target.value as Promotion)
                        }
                      >
                        {(["queen", "rook", "bishop", "knight"] as const).map(
                          (p) => (
                            <option key={p} value={p}>
                              {PIECES[lang][p]}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                  )}
                  <p>
                    {pendingAction?.type === "move"
                      ? pendingAction.to
                      : pendingAction?.move
                        ? `${view.pieces.find((p) => p.id === pendingAction.move!.pieceId)?.square} → ${pendingAction.move.to}`
                        : cardType === "tectonic"
                          ? `${t("Ряд", "Rank")} ${pendingAction?.type === "play" ? (pendingAction.line ?? 0) + 1 : ""} ${shift === 1 ? "→" : "←"}`
                          : t("Цель выбрана", "Target selected")}
                  </p>
                  {pendingAction?.type === "play" && !pendingAction.move && (
                    <p className="action-preview">
                      {view.pieces
                        .filter((p) =>
                          cardType === "front"
                            ? p.type !== "king" &&
                              (pendingAction.axis === "file"
                                ? file(p.square)
                                : rank(p.square)) === pendingAction.line
                            : cardType === "tectonic"
                              ? rank(p.square) === pendingAction.line
                              : p.id === pendingAction.targetId ||
                                p.id === pendingAction.secondId,
                        )
                        .map((p) =>
                          cardType === "tectonic"
                            ? `${p.square} → ${String.fromCharCode(p.square.charCodeAt(0) + (pendingAction.direction ?? 0))}${p.square[1]}`
                            : cardType === "harpoon" && p.id === pendingAction.secondId
                              ? `${p.square} → ${pendingAction.target}`
                              : cardType === "royal_swap" ? `${view.pieces.find(q => q.type === "king" && q.side === view.side)?.square} ⇄ ${p.square}` : p.square,
                        )
                        .join(" · ")}
                    </p>
                  )}
                  <button
                    className="primary"
                    onClick={() => pendingAction && void commit(pendingAction)}
                  >
                    {t("Подтвердить", "Confirm")}
                  </button>
                  {!tutorial && <button onClick={() => setPending(null)}>
                    {t("Назад", "Back")}
                  </button>}
                  {pendingAction?.type === "play" && <button className="text-button" onClick={clearChoice}>
                    {t("Отменить карту", "Cancel card")}
                  </button>}
                </div>
              )}
              {view.outcome && !tutorial ? (
                <div className="result-panel">
                  <h2>
                    {view.outcome.winner
                      ? sideName(lang, view.outcome.winner) +
                        t(" победили", " win")
                      : t("Ничья", "Draw")}
                  </h2>
                  <p>
                    {
                      {
                        checkmate: t("Мат", "Checkmate"),
                        thawMate: t("Мат после оттаивания", "Checkmate on thaw"),
                        stalemate: t("Пат", "Stalemate"),
                        resignation: t("Партия сдана", "Resignation"),
                        agreement: t("По соглашению", "By agreement"),
                        bareKings: t(
                          "На доске только короли",
                          "Only kings remain",
                        ),
                        repetition: t(
                          "Повторение позиции",
                          "Repeated position",
                        ),
                        fiftyMoves: t("Правило 50 ходов", "50-move rule"),
                        seventyFiveMoves: t("Правило 75 ходов", "75-move rule"),
                      }[view.outcome.reason]
                    }
                  </p>
                  <button
                    className="primary"
                    onClick={() =>
                      mode === "online" ? void connect(false) : setModal("new")
                    }
                  >
                    {t("Ещё партия", "Play again")}
                  </button>
                  <button onClick={() => setScreen("home")}>
                    {t("К началу", "Back home")}
                  </button>
                </div>
              ) : cardInfo && !lessonDone ? (
                <>
                  <button
                    className="card-info-button"
                    aria-haspopup="dialog"
                    onClick={() => setModal("card-info")}
                    aria-label={t("Описание карты", "Card details") + ": " + cardInfo[lang][0]}
                  >
                    {cardInfo[lang][0]} <span aria-hidden="true">ⓘ</span>
                  </button>
                  <p className="card-description">{cardInfo[lang][1]}</p>
                  <span className="cost">{RARITIES[lang][cardInfo.rarity]} · {cardInfo[lang][2]}</span>
                  {cardType === "front" && (
                    <div className="segmented">
                      <button
                        className={axis === "rank" ? "active" : ""}
                        onClick={() => {
                          if (lessonConfirm) journal.back();
                          setAxis("rank");
                          setPending(null);
                          setTarget(null);
                        }}
                      >
                        {t("Ряд", "Rank")}
                      </button>
                      {(!tutorial || lesson === challenge) && (
                        <button
                          className={axis === "file" ? "active" : ""}
                          onClick={() => {
                            if (lessonConfirm) journal.back();
                            setAxis("file");
                            setPending(null);
                            setTarget(null);
                          }}
                        >
                          {t("Вертикаль", "File")}
                        </button>
                      )}
                    </div>
                  )}
                  {cardType === "tectonic" && (
                    <div className="segmented">
                      <button
                        className={shift === -1 ? "active" : ""}
                        onClick={() => {
                          if (lessonConfirm) journal.back();
                          setShift(-1);
                          setPending(null);
                          setTarget(null);
                        }}
                      >
                        ← {t("Влево", "Left")}
                      </button>
                      <button
                        className={shift === 1 ? "active" : ""}
                        onClick={() => {
                          if (lessonConfirm) journal.back();
                          setShift(1);
                          setPending(null);
                          setTarget(null);
                        }}
                      >
                        {t("Вправо", "Right")} →
                      </button>
                    </div>
                  )}
                  <p className="next-action">
                    {cardActions().length === 0
                      ? cardTargetHint(cardType!, lang, !!checkSquare)
                      : pending
                        ? t(
                            "Проверьте цели и подтвердите карту.",
                            "Review the targets and confirm the card.",
                          )
                        : cardType === "quarantine"
                          ? target
                            ? selected
                              ? cardActions().some(a => a.target === target && a.move?.pieceId === selected && a.move.promotion)
                                ? t("Выберите клетку, затем фигуру превращения, чтобы разыграть карту.", "Choose a destination and a promotion piece to play the card.")
                                : t("Выберите подсвеченную клетку для хода. Касание цели разыграет карту.", "Choose a highlighted destination. Tapping it plays the card.")
                              : t(
                                  "Выберите подсвеченную фигуру.",
                                  "Choose a highlighted piece.",
                                )
                            : t(
                                "Выберите пустую клетку.",
                                "Choose an empty square.",
                              )
                          : cardType === "reverse"
                            ? selected
                              ? t(
                                  "Выберите подсвеченную клетку для отступления. Касание цели разыграет карту.",
                                  "Choose a highlighted retreat square. Tapping it plays the card.",
                                )
                              : t(
                                  "Выберите подсвеченную пешку.",
                                  "Choose a highlighted pawn.",
                                )
                            : cardType === "cryo"
                              ? t("Выберите подсвеченную цель. Касание цели разыграет карту.", "Choose a highlighted target. Tapping it plays the card.")
                            : cardType === "duplicate"
                              ? firstId
                                ? t("Выберите подсвеченную пустую клетку для копии.", "Choose a highlighted empty square for the copy.")
                                : t("Выберите пешку, коня или слона.", "Choose a pawn, knight or bishop.")
                            : cardType === "harpoon"
                              ? firstId ? t("Выберите фигуру, которую притянуть.", "Choose the piece to pull.") : t("Выберите слона, ладью или ферзя.", "Choose a bishop, rook or queen.")
                            : cardType === "phase" || cardType === "jester_leap"
                              ? selected ? t("Выберите пустую клетку.", "Choose an empty square.") : t("Выберите подсвеченную фигуру.", "Choose a highlighted piece.")
                            : cardType === "mirror"
                              ? selected
                                ? t("Выберите зеркальный ход.", "Choose the mirrored move.")
                                : t("Выберите подсвеченную фигуру того же типа.", "Choose a highlighted piece of the same type.")
                            : cardType === "fate"
                              ? firstId
                                ? t(
                                    "Выберите вторую подсвеченную фигуру.",
                                    "Choose the second highlighted piece.",
                                  )
                                : t(
                                    "Выберите первую подсвеченную фигуру.",
                                    "Choose the first highlighted piece.",
                                  )
                              : t(
                                  "Выберите подсвеченную цель.",
                                  "Choose a highlighted target.",
                                )}
                  </p>
                  {!pending && <button className="text-button" onClick={clearChoice}>
                    {t("Отменить карту", "Cancel card")}
                  </button>}
                </>
              ) : !tutorial && !pending ? (
                <p className="table-hint">
                  {ours
                    ? t(
                        "Передвиньте фигуру или разыграйте карту из руки.",
                        "Move a piece or play a card from your hand.",
                      )
                    : t(
                        "Соперник выбирает ход.",
                        "Your opponent is choosing a move.",
                      )}
                </p>
              ) : null}
              {mode === "online" && !view.outcome && view.drawOffer && (
                <div className="draw-offer">
                  <p>
                    {view.drawOffer === view.viewer
                      ? t("Вы предложили ничью.", "You offered a draw.")
                      : t(
                          "Соперник предлагает ничью.",
                          "Your opponent offers a draw.",
                        )}
                  </p>
                  {view.drawOffer !== view.viewer && (
                    <button
                      className="primary"
                      disabled={networkBusy}
                      onClick={() => void commit({ type: "acceptDraw" })}
                    >
                      {t("Принять ничью", "Accept draw")}
                    </button>
                  )}
                </div>
              )}
              {!tutorial && view.effects.length > 0 && (
                <details className="effects">
                  <summary>
                    {t("На доске", "On the board")} · {view.effects.length}
                  </summary>
                  {view.effects.map((e) => (
                    <p key={e.id}>
                      {e.kind === "quarantine"
                        ? `◇ ${e.square}`
                        : e.kind === "freeze"
                          ? "❄"
                          : "♠"}{" "}
                      {e.pieceIds
                        .map(
                          (id) => view.pieces.find((p) => p.id === id)?.square,
                        )
                        .join(", ")}{" "}
                      — {effectDeadline(lang, e.expires, view.turnSerial)}
                    </p>
                  ))}
                </details>
              )}
              {mode === "online" && room?.status === "waiting" && (
                <div className="invitation">
                  <p>
                    {t(
                      "Отправьте другу ссылку на стол:",
                      "Send your friend this table link:",
                    )}
                  </p>
                  <InviteAddress game="wildcard" roomId={room.roomId} ru={lang==="ru"}/>
                </div>
              )}
              {networkError && mode === "online" && (
                <div className="network-error">
                  <p>
                    {t(
                      "Связь прервалась. Партия сохранена.",
                      "Connection interrupted. Your game is safe.",
                    )}
                  </p>
                  {onlinePending && (
                    <button
                      disabled={networkBusy}
                      onClick={async () => {
                        if (!credentials) return;
                        setNetworkBusy(true);
                        try {
                          adoptRoom(
                            await sendCommand(
                              credentials,
                              onlinePending.revision,
                              onlinePending.command,
                              onlinePending.id,
                            ),
                            credentials,
                          );
                          setOnlinePending(null);
                          setNetworkError("");
                        } catch (error) {
                          await handleCommandError(error, credentials);
                        } finally {
                          setNetworkBusy(false);
                        }
                      }}
                    >
                      {t("Повторить отправку", "Retry move")}
                    </button>
                  )}
                </div>
              )}
            </aside>
          </div>
          <footer className="table-footer" data-drawn={tutorial && frame.index === challenge - 1 && !!step || undefined}>
            <div className="hand-row">
              <div className="hand-caption">
                <strong>{tutorial && !cardId && !lessonDone ? t("Выберите карту ↓", "Choose a card ↓") : t("Ваша рука", "Your hand")}</strong>
                {!tutorial && <button className="deck-count" onClick={() => setModal("deck")} aria-label={t("Состав колоды", "Deck composition")}>
                  {view.deckCounts[view.viewer ?? view.side]}{" "}
                  {t("в колоде", "in deck")} ›
                </button>}
                {!tutorial && <small>
                  {view.deckCounts[view.viewer ?? view.side] > 0
                    ? t("Добор после хода чёрных №", "Draw after Black’s move ") + (Math.floor(view.turnSerial / 6) * 3 + 3)
                    : t("Колода пуста", "Deck is empty")}
                </small>}
              </div>
              <div className="hand">
                {!curtain &&
                  view.hand.map((card) => (
                    <PlayingCard
                      key={card.id}
                      type={card.type}
                      lang={lang}
                      selected={cardId === card.id}
                      lessonTarget={tutorial && lesson !== challenge && !cardId && !lessonDone}
                      unavailable={canAct && !tutorial && !playableCards.has(card.type)}
                      disabled={!canAct}
                      onClick={() => {
                        clearChoice();
                        if (cardId !== card.id) {
                          setCardId(card.id);
                          if (lesson === challenge && card.type === "quarantine") journal.edit({ miss: true });
                        }
                        if (prefs.volume)
                          void sound("cardPlace2", prefs.volume * 0.4);
                      }}
                    />
                  ))}
                {!view.hand.length && !curtain && (
                  <p>
                    {t("Рука пуста.", "Your hand is empty.")}
                  </p>
                )}
              </div>
            </div>
            <div
              className="played-pile"
              role="group"
              aria-live="polite"
              aria-label={lastPlayedCard
                ? `${t("Последняя сыгранная карта", "Last played card")}: ${CARD_TEXT[lastPlayedCard.type][lang][0]}, ${sideName(lang, lastPlayedSide)}. ${t("Всего", "Total")}: ${playedCount}`
                : t("Следующая сыгранная карта появится здесь", "The next played card will appear here")}
              title={lastPlayedCard ? CARD_TEXT[lastPlayedCard.type][lang][1] : undefined}
            >
              <div className={`played-pile-stack${lastPlayedCard ? " has-card" : ""}`} key={lastPlayedId ?? "empty"}>
                <div className={`played-pile-face${lastPlayedCard ? ` rarity-${CARD_TEXT[lastPlayedCard.type].rarity} side-${lastPlayedSide}` : ""}`} data-card-type={lastPlayedCard?.type ?? ""}>
                  {lastPlayedCard ? <CardArt type={lastPlayedCard.type} /> : <span>♧</span>}
                </div>
              </div>
              <div className="played-pile-copy">
                <span>{t("Общая стопка", "Shared pile")}{playedCount > 0 && ` · ${playedCount}`}</span>
                <strong>{lastPlayedCard ? CARD_TEXT[lastPlayedCard.type][lang][0] : t("Ждём карту", "Waiting for a card")}</strong>
                {lastPlayedCard && <small>{sideName(lang, lastPlayedSide)}</small>}
                {!tutorial && playedCount > 0 && <button className="pile-history" onClick={() => setModal("pile")}>{t("История карт", "Card history")}</button>}
              </div>
            </div>
          </footer>
          {curtain && (
            <div className="privacy-curtain">
              <span>♧</span>
              <h2>{t("Передайте устройство", "Pass the device")}</h2>
              <p>
                {t("Следующий ход: ", "Next turn: ")}
                {sideName(lang, view.side)}
              </p>
              <button
                className="primary"
                onClick={() => {
                  setHotseatFlipped(view.side === "black");
                  setCurtain(false);
                }}
              >
                {t("Показать мою руку", "Show my hand")}
              </button>
            </div>
          )}
        </section>
      )}
      {toast && (
        <div className="wc-toast" role="status">
          {toast}
        </div>
      )}
      {modal === "review" && (
        <Modal lang={lang} title={t("Последний ход", "Last move")} onClose={() => setModal(null)}>
          <TurnReview position={view} lang={lang} flipped={boardProps.flipped} />
        </Modal>
      )}
      {modal === "deck" && (
        <Modal lang={lang} title={t("Состав колоды", "Deck composition")} onClose={() => setModal(null)}>
          <p>{t("У обеих сторон одинаковый стартовый набор. Число справа показывает, сколько таких карт у каждого игрока в начале партии.", "Both players start with the same deck. The number beside each card is its starting count per player.")}</p>
          <ul className="deck-list">
            {(Object.entries(composition) as [CardType, number][]).filter(([, count]) => count > 0).map(([type, count]) => (
              <li key={type}>
                <span className={`deck-sigil rarity-${CARD_TEXT[type].rarity}`} aria-hidden="true">{CARD_TEXT[type].mark}</span>
                <span>{CARD_TEXT[type][lang][0]}<small>{RARITIES[lang][CARD_TEXT[type].rarity]}</small></span>
                <strong>×{count}</strong>
              </li>
            ))}
          </ul>
          <button onClick={() => setModal("catalogue")}>{t("Описание всех карт", "All card descriptions")}</button>
        </Modal>
      )}
      {modal === "pile" && (
        <Modal lang={lang} title={t("История карт", "Card history")} onClose={() => setModal(null)}>
          <ol className="pile-list">
            {view.playedCards?.slice().reverse().map(id => {
              const white = view.discards.white.find(card => card.id === id);
              const card = white ?? view.discards.black.find(card => card.id === id);
              return card && <li key={id}><strong>{CARD_TEXT[card.type][lang][0]}</strong>
                <span>{sideName(lang, white ? "white" : "black")}</span><p>{CARD_TEXT[card.type][lang][1]}</p></li>;
            })}
          </ol>
        </Modal>
      )}
      {modal === "card-info" && cardInfo && (
        <Modal lang={lang} title={cardInfo[lang][0]} onClose={() => setModal(null)}>
          <p>{RARITIES[lang][cardInfo.rarity]} · {cardInfo[lang][2]}</p>
          <p>{cardInfo[lang][1]}</p>
          {cardType && <p>{cardTactic(cardType, lang)}</p>}
          {tutorial && <>
            <p>{lessonText(frame, activeState, lang)}</p>
            <button onClick={() => { setModal(null); leaveTutorial(); }}>{t("Выйти из обучения", "Leave tutorial")}</button>
          </>}
        </Modal>
      )}
      {modal === "settings" && (
        <Modal
          lang={lang}
          title={t("Настройки", "Settings")}
          onClose={() => setModal(null)}
        >
          <label>
            {t("Язык", "Language")}
            <select
              value={lang}
              onChange={(e) =>
                setPrefs((p) => ({ ...p, lang: e.target.value as "ru" | "en" }))
              }
            >
              <option value="ru">Русский</option>
              <option value="en">English</option>
            </select>
          </label>
          <label>
            {t("Громкость", "Volume")}
            <input
              type="range"
              min="0"
              max=".8"
              step=".05"
              value={prefs.volume}
              onChange={(e) =>
                setPrefs((p) => ({ ...p, volume: +e.target.value }))
              }
            />
          </label>
          <label>
            {t("Доска", "Board")}
            <select
              value={prefs.view}
              onChange={(e) =>
                setPrefs((p) => ({ ...p, view: e.target.value as "3d" | "2d" }))
              }
            >
              <option value="3d">3D</option>
              <option value="2d">2D</option>
            </select>
          </label>
          <button onClick={() => setModal(null)}>{t("Готово", "Done")}</button>
        </Modal>
      )}
      {modal === "new" && (
        <Modal
          lang={lang}
          title={t("Новая партия", "New game")}
          onClose={() => setModal(null)}
        >
          <p>
            {t(
              "Против иллюзиониста. Вы играете белыми.",
              "Against the illusionist. You play White.",
            )}
          </p>
          <label>
            {t("Сложность", "Difficulty")}
            <select
              value={prefs.level}
              onChange={(e) =>
                setPrefs((p) => ({ ...p, level: +e.target.value }))
              }
            >
              {LEVELS.map((l) => (
                <option value={l.level} key={l.level}>
                  {t("Уровень", "Level")} {l.level}/10 · ≈{l.elo} {t("Elo Джокера", "Joker Elo")}
                </option>
              ))}
            </select>
          </label>
          <button className="primary" onClick={() => startRequest("bot")}>
            {t("Начать партию", "Start game")}
          </button>
        </Modal>
      )}
      {modal === "replace" && (
        <Modal
          lang={lang}
          title={t("Начать заново?", "Start over?")}
          onClose={() => setModal(null)}
        >
          <p>
            {t(
              "Незаконченная партия будет заменена.",
              "Your unfinished game will be replaced.",
            )}
          </p>
          <button className="primary" onClick={() => newGame(newMode)}>
            {t("Начать новую", "Start new game")}
          </button>
          <button onClick={continueGame}>
            {t("Продолжить прежнюю", "Continue previous game")}
          </button>
        </Modal>
      )}
      {modal === "friend" && (
        <Modal
          lang={lang}
          title={t("С другом", "With a friend")}
          onClose={() => setModal(null)}
        >
          <button className="primary" onClick={() => startRequest("hotseat")}>
            {t("На одном устройстве", "On one device")}
          </button>
          <hr />
          <h3>{t("За одним столом по сети", "Share a table online")}</h3>
          <button disabled={networkBusy} onClick={() => void connect(false)}>
            {t("Создать стол", "Create table")}
          </button>
          <label>
            {t("Код стола", "Table code")}
            <input
              value={roomInput}
              onChange={(e) => {
                const value = e.target.value;
                try {
                  setRoomInput(
                    new URL(value).searchParams.get("room") ?? value,
                  );
                } catch {
                  setRoomInput(value);
                }
              }}
            />
          </label>
          <button
            disabled={networkBusy || !roomInput.trim()}
            onClick={() => void connect(true)}
          >
            {t("Присоединиться", "Join table")}
          </button>
          {credentials && (
            <button
              onClick={() => {
                rememberSession("online");
                showTutorial(false);
                setMode("online");
                setScreen("play");
                setModal(null);
              }}
            >
              {t("Вернуться за стол", "Return to table")}
            </button>
          )}
          {networkError && (
            <p role="alert">
              {invitationError(networkError,lang==="ru")}
            </p>
          )}
        </Modal>
      )}
      {modal === "menu" && (
        <Modal lang={lang} title={title} onClose={() => setModal(null)}>
          <button className="primary" onClick={() => setModal(null)}>
            {t("Продолжить", "Continue")}
          </button>
          <button onClick={() => setModal("new")}>
            {t("Новая партия", "New game")}
          </button>
          {!tutorial && <TutorialEntry game="wildcard" language={lang} onStart={startLesson} resume={journal.resume}>
            {journal.resume ? t("Продолжить обучение", "Resume tutorial") : t("Обучение", "Tutorial")}
          </TutorialEntry>}
          <button onClick={() => setModal("friend")}>
            {t("С другом", "With a friend")}
          </button>
          <button onClick={() => setModal("settings")}>
            {t("Настройки", "Settings")}
          </button>
          <button onClick={() => setModal("rules")}>
            {t("Правила игры", "Game rules")}
          </button>
          {!tutorial &&
            mode !== "online" &&
            history.length > 0 &&
            !view.outcome && (
              <button
                onClick={() => {
                  const count =
                    mode === "bot" && state?.side === "white" ? 2 : 1;
                  const previous = history[Math.max(0, history.length - count)];
                  setState(previous);
                  setHistory((h) => h.slice(0, Math.max(0, h.length - count)));
                  setModal(null);
                  setCurtain(mode === "hotseat");
                  clearChoice();
                }}
              >
                {t("Отменить ход", "Undo turn")}
              </button>
            )}
          {!tutorial && !view.outcome && (
            <button
              onClick={() => {
                setModal(null);
                void commit({ type: "resign" });
              }}
            >
              {t("Сдаться", "Resign")}
            </button>
          )}
          {!tutorial && !view.outcome && mode !== "bot" && (
            <button
              onClick={() => {
                if (mode === "online") {
                  setModal(null);
                  void commit({ type: "offerDraw" });
                } else setModal("draw");
              }}
            >
              {t("Предложить ничью", "Offer draw")}
            </button>
          )}
          {view.canClaimDraw.map((reason) => (
            <button
              key={reason}
              onClick={() => {
                setModal(null);
                void commit({ type: "claimDraw", reason });
              }}
            >
              {t("Заявить ничью", "Claim draw")}
            </button>
          ))}
          <button
            onClick={() => {
              if (tutorial) leaveTutorial();
              else setScreen("home");
              setModal(null);
            }}
          >
            {t("К началу", "Back home")}
          </button>
        </Modal>
      )}
      {modal === "draw" && (
        <Modal
          lang={lang}
          title={t("Ничья по соглашению", "Draw by agreement")}
          onClose={() => setModal(null)}
        >
          <p>
            {t(
              "Оба игрока согласны закончить партию вничью?",
              "Do both players agree to end this game as a draw?",
            )}
          </p>
          <button
            className="primary"
            onClick={() => {
              if (!state) return;
              const offered = applyCommand(
                state,
                { type: "offerDraw" },
                "white",
              ).state;
              const result = applyCommand(
                offered,
                { type: "acceptDraw" },
                "black",
              );
              setState(result.state);
              setModal(null);
              setCurtain(false);
            }}
          >
            {t("Мы согласны", "We agree")}
          </button>
        </Modal>
      )}
      {modal === "rules" && (
        <Modal lang={lang} title={t("Правила Джокера", "Wildcard rules")} onClose={() => setModal(null)}>
          <a className="wc-catalogue-link" href="#wildcard-cards">{t("Полный каталог карт", "Full card catalogue")}</a>
          <WildcardRules lang={lang}/>
        </Modal>
      )}
      {modal === "catalogue" && (
        <Modal lang={lang} title={t("Каталог карт Джокера", "Wildcard card catalogue")} onClose={() => closeCatalogue(false)}>
          <button onClick={() => closeCatalogue(true)}>{t("Назад к правилам", "Back to rules")}</button>
          <CardCatalogue lang={lang} composition={composition}/>
        </Modal>
      )}
    </main>
  );
}
