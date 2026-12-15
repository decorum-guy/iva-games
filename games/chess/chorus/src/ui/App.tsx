import { LessonNav, useLessonJournal } from "@iva-games/chess-guide/lesson";
import { TutorialEntry } from "@iva-games/chess-guide/tutorial";
import { ChessCameraControl } from '@iva-games/chess-table/camera'
import { archivedSeat, rememberSeat, useDirectInvitation, invitationError, InviteAddress } from "@iva-games/chess-guide/invitation";
import { ChessCollectionLink } from '@iva-games/chess-guide/collection-link';
import { RulesText } from "@iva-games/chess-guide";
import { guide } from "./rules";
import { useEffect, useMemo, useRef, useState } from "react";
import type { EngineSearchResponse, SearchIdentity } from "@chess-2/engine-sdk";
import { matchesSearchIdentity } from "@chess-2/engine-sdk";
import {
  actionKey,
  resign,
  offerDraw,
  acceptDraw,
  applyAction,
  canClaimDraw,
  createInitialState,
  inCheck,
  isLegalAction,
  representativeActions,
  parseSquare,
  previewAction,
  rank,
  RULES_VERSION,
  squareName,
  validateState,
} from "../core";
import type { Action, PieceType, PlayAction, Side, State } from "../core";
import { ENGINE_VERSION, PRESETS, PRESET_VERSION } from "../engine/search";
import {
  RoomRequestError,
  createRoom,
  joinRoom,
  readRoom,
  sendCommand,
  token,
} from "../online/client";
import type { Session, Snapshot } from "../online/protocol";
import { adoptSnapshot, sameSession } from "../online/snapshots";
import { Board } from "./Board";
import { PieceIcon } from "./PieceIcon";
import { firstOrder, instruction, lessonAt, lessons, passing, readOrderFrame, rehearsal } from "./tutorial";
import { orderLabel, pieceNames, resultLabel, text } from "./words";
import type { Language } from "./words";
import { playSound, setSound } from "./audio";
import "./chorus.css";
const SAVE = "iva.chorus.save.v1",
  PREFS = "iva.chorus.preferences.v1",
  ONLINE = "iva.chorus.online.v1";
type Mode = "bot" | "hotseat";
type Page =
  | "home"
  | "new"
  | "friends"
  | "network"
  | "settings"
  | "rules"
  | "game";
interface Saved {
  state: State;
  mode: Mode;
  human: Side;
  level: number;
  undo: State[];
}
function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* A full or blocked store must not break the game. */
  }
}
function loadGame(): Saved | null {
  const s = read<Saved>(SAVE);
  if (
    s &&
    validateState(s.state) &&
    ["bot", "hotseat"].includes(s.mode) &&
    ["white", "black"].includes(s.human) &&
    Number.isInteger(s.level) &&
    s.level >= 1 &&
    s.level <= 10
  )
    return {
      ...s,
      undo: Array.isArray(s.undo)
        ? s.undo.filter(validateState).slice(-20)
        : [],
    };
  return null;
}
function canWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}
function Captures({
  state,
  side,
  language,
}: {
  state: State;
  side: Side;
  language: Language;
}) {
  const captured = state.history.flatMap((h) =>
    h.side === side ? h.captures : [],
  );
  const values: Record<PieceType, number> = {
    P: 1,
    N: 3,
    B: 3,
    R: 5,
    Q: 9,
    K: 0,
  };
  const advantage = state.pieces.reduce(
    (sum, p) => sum + (p.side === side ? 1 : -1) * values[p.type],
    0,
  );
  return (
    <span className="capture-strip" aria-label={text[language].captured}>
      {(["Q", "R", "B", "N", "P"] as PieceType[]).map((type) => {
        const count = captured.filter((p) => p.type === type).length;
        return count ? (
          <span
            className="capture-item"
            key={type}
            title={`${pieceNames[language][type]}: ${count}`}
          >
            <PieceIcon
              type={type}
              side={side === "white" ? "black" : "white"}
              small
            />
            {count > 1 && <span>{count}</span>}
          </span>
        ) : null;
      })}
      {advantage > 0 && <b className="material-advantage">+{advantage}</b>}
    </span>
  );
}
export function App() {
  const [loaded] = useState(loadGame);
  const [hadBadSave] = useState(() => !loadGame() && read(SAVE) !== null);
  const [state, setState] = useState<State>(
    loaded?.state ?? createInitialState(),
  );
  const [mode, setMode] = useState<Mode>(loaded?.mode ?? "bot");
  const [human, setHuman] = useState<Side>(loaded?.human ?? "white");
  const [level, setLevel] = useState(loaded?.level ?? 4);
  const [draftLevel, setDraftLevel] = useState(loaded?.level ?? 4);
  const [draftHuman, setDraftHuman] = useState<Side>(loaded?.human ?? "white");
  const [draftMode, setDraftMode] = useState<Mode>("bot");
  const [undo, setUndo] = useState<State[]>(loaded?.undo ?? []);
  const [hasSave, setHasSave] = useState(!!loaded);
  const [page, setPage] = useState<Page>(() =>
    new URLSearchParams(location.search).has("room") ? "network" : "home",
  );
  const [returnPage, setReturnPage] = useState<Page>("home");
  const rulesHeading = useRef<HTMLHeadingElement>(null);
  const rulesButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (page === "rules") rulesHeading.current?.focus();
  }, [page]);
  function closeRules() {
    setPage(returnPage);
    requestAnimationFrame(() => rulesButton.current?.focus());
  }

  const [language, setLanguage] = useState<Language>(() =>
    read<{ language?: Language }>(PREFS)?.language === "en" ? "en" : "ru",
  );
  const [sound, setSoundState] = useState(
    () => read<{ sound?: boolean }>(PREFS)?.sound !== false,
  );
  const [view, setView] = useState<"2d" | "3d">(() =>
    read<{ view?: string }>(PREFS)?.view === "2d" || !canWebGL() ? "2d" : "3d",
  );
  const [gameFlip, setFlip] = useState(false);
  const [gameSelected, setSelected] = useState<string | null>(null);
  const [hover, setHover] = useState<PlayAction | null>(null);
  const [gamePending, setPending] = useState<PlayAction | null>(null);
  const [learning,setLearning] = useState(false);
  const journal = useLessonJournal("chorus",firstOrder,readOrderFrame)
  const frame = journal.frame
  const scene = useMemo(()=>learning ? rehearsal(frame) : null,[learning,frame])
  const tutorial = learning ? frame.index : null
  const selected = learning ? frame.selected ?? null : gameSelected
  const pending = learning ? frame.pending ?? null : gamePending
  const flip = learning ? !!frame.flip : gameFlip
  const [thinking, setThinking] = useState(false);
  const [confirm, setConfirm] = useState<"new" | "resign" | null>(null);
  const [notice, setNotice] = useState("");
  const [session, setSession] = useState<Session | null>(() => {
    const s = read<Session>(ONLINE);
    return s &&
      typeof s.roomId === "string" &&
      typeof s.token === "string" &&
      ["white", "black"].includes(s.side)
      ? s
      : null;
  });
  const [online, setOnline] = useState<Snapshot | null>(null);
  const sessionRef = useRef(session);
  const onlineRef = useRef<Snapshot | null>(null);
  const connectionGeneration = useRef(0);
  function changeSession(next: Session | null) {
    sessionRef.current = next;
    setSession(next);
  }
  function adopt(next: Snapshot, request: Session) {
    const accepted = adoptSnapshot(
      onlineRef.current,
      next,
      request,
      sessionRef.current,
    );
    if (accepted === onlineRef.current) return false;
    onlineRef.current = accepted;
    setOnline(accepted);
    return true;
  }

  const [networkError, setNetworkError] = useState(false);
  const [inviteFailure,setInviteFailure]=useState("");
  const [networkBusy, setNetworkBusy] = useState(false);
  const [roomCode, setRoomCode] = useState(
    () => new URLSearchParams(location.search).get("room") ?? "",
  );
  const generation = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  const t = text[language];
  const visible = scene?.state ?? online?.state ?? state;
  const lesson = tutorial === null ? null : lessonAt(tutorial);
  const lessonComplete = learning && !!frame.action;
  const isOnline = !!online && tutorial === null;
  const recoveringOnline = !!session && !online && tutorial === null;
  const humanTurn =
    !recoveringOnline &&
    !visible.result &&
    !lessonComplete &&
    (isOnline
      ? online.status === "playing" && online.side === visible.turn
      : tutorial !== null || mode === "hotseat" || visible.turn === human);
  const legal = useMemo(
    () => representativeActions(visible),
    [visible],
  );
  const selectedPiece = visible.pieces.find((p) => p.id === selected);
  const orderForSquare = (square: number): PlayAction | undefined =>
    legal.find((a) => {
      if (!["order", "king", "castle"].includes(a.kind)) return false;
      const moves = previewAction(visible, a as PlayAction);
      return moves?.some((m) => m.id === selected && m.to === square);
    }) as PlayAction | undefined;
  const { targets, captureTargets } = useMemo(() => {
    if (!selected) return { targets: [], captureTargets: [] };
    const values = new Set<number>();
    const captures = new Set<number>();
    for (const a of legal) {
      if (!["order", "king", "castle"].includes(a.kind)) continue;
      for (const m of previewAction(visible, a as PlayAction) ?? [])
        if (m.id === selected) {
          values.add(m.to);
          if (m.captured) captures.add(m.to);
        }
    }
    return { targets: [...values], captureTargets: [...captures] };
  }, [legal, selected, visible]);
  const activePreview = pending ?? (learning ? null : hover);
  const movements = activePreview
    ? (previewAction(visible, activePreview) ?? [])
    : [];
  const group = selectedPiece
    ? visible.pieces.filter(
        (p) => p.side === selectedPiece.side && p.type === selectedPiece.type,
      )
    : [];
  const hint = lesson && !lessonComplete && !pending && frame.hint ? lesson.hint.map(parseSquare) : [];
  useEffect(() => {
    document.documentElement.lang = language;
    setSound(sound);
    save(PREFS, { language, sound, view });
  }, [language, sound, view]);
  useEffect(() => {
    if (!hasSave) return;
    save(SAVE, { state, mode, human, level, undo });
  }, [state, mode, human, level, undo, hasSave]);
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(id);
  }, [notice]);
  useEffect(() => {
    setSelected(null);
    setPending(null);
    setHover(null);
    generation.current++;
  }, [visible.ply, visible.result, tutorial]);
  useEffect(() => {
    if (!session) return;
    let closed = false;
    let first = true;
    const poll = async () => {
      try {
        const snapshot = await readRoom(session);
        if (closed || !sameSession(session, sessionRef.current)) return;
        adopt(snapshot, session);
        setNetworkError(false);
        if (first && new URLSearchParams(location.search).get("room")===session?.roomId)
          setPage("game");
        first = false;
      } catch {
        if (!closed && sameSession(session, sessionRef.current))
          setNetworkError(true);
      }
    };
    void poll();
    const id = setInterval(() => void poll(), 1500);
    return () => {
      closed = true;
      clearInterval(id);
    };
  }, [session]);
  useEffect(() => {
    if (
      page !== "game" ||
      tutorial !== null ||
      isOnline ||
      recoveringOnline ||
      mode !== "bot" ||
      state.result ||
      state.turn === human
    ) {
      setThinking(false);
      return;
    }
    setThinking(true);
    const worker = new Worker(
      new URL("../engine/search.worker.ts", import.meta.url),
      { type: "module" },
    );
    const identity: SearchIdentity = {
      requestId: crypto.randomUUID(),
      gameId: "chorus",
      gameRevision: state.ply,
      sessionGeneration: generation.current,
      rulesVersion: RULES_VERSION,
      engineVersion: ENGINE_VERSION,
      presetId: level,
      presetVersion: PRESET_VERSION,
    };
    let stopped = false;
    const started = Date.now();
    let delay: ReturnType<typeof setTimeout> | undefined;
    worker.onmessage = (e: MessageEvent<EngineSearchResponse<Action>>) => {
      if (stopped || !matchesSearchIdentity(identity, e.data)) return;
      if (e.data.type === "error" || !e.data.command) {
        setThinking(false);
        setNotice(t.cannot);
        return;
      }
      const command = e.data.command;
      delay = setTimeout(
        () => {
          if (stopped || generation.current !== identity.sessionGeneration)
            return;
          const current = stateRef.current;
          if (
            current.ply !== identity.gameRevision ||
            !isLegalAction(current, command)
          )
            return;
          const next = applyAction(current, command);
          setState(next);
          setThinking(false);
          feedback(next);
        },
        Math.max(0, 650 - (Date.now() - started)),
      );
    };
    worker.onerror = () => {
      setThinking(false);
      setNotice(t.cannot);
    };
    worker.postMessage({ ...identity, type: "search", publicState: state });
    return () => {
      stopped = true;
      worker.terminate();
      if (delay) clearTimeout(delay);
    };
  }, [
    state,
    page,
    tutorial,
    isOnline,
    recoveringOnline,
    mode,
    human,
    level,
    t.cannot,
  ]);
  useEffect(() => {
    if (!confirm) return;
    const previous = document.activeElement as HTMLElement | null;
    const button = document.querySelector<HTMLButtonElement>(
      ".confirm-dialog button",
    );
    button?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setConfirm(null);
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, [confirm]);
  function feedback(next: State) {
    const last = next.history.at(-1);
    playSound(
      next.result
        ? "finish"
        : last?.moves.some((m) => m.promotion)
          ? "promotion"
          : last?.captures.length
            ? "capture"
            : last?.check
              ? "check"
              : "move",
    );
  }
  function clearSelection() {
    setSelected(null);
    setHover(null);
    setPending(null);
  }
  function chooseAction(action: PlayAction) {
    if (!humanTurn || networkBusy) return;
    if (learning) {
      journal.advance({...frame,pending:action,retry:false})
      setHover(null)
      return
    }
    if (action.kind === "king") {
      void commit(action);
      return;
    }
    setPending(action);
    setHover(null);
  }
  function onSquare(square: number) {
    if (!humanTurn || pending || networkBusy) return;
    const action = selected ? orderForSquare(square) : undefined;
    if (action) {
      if (action.kind !== "king") playSound("select");
      chooseAction(action);
      return;
    }
    const piece = visible.pieces.find((p) => p.square === square);
    if (piece?.side === visible.turn) {
      if (learning) journal.edit({selected:piece.id === selected ? null : piece.id,retry:false})
      else setSelected(piece.id === selected ? null : piece.id);
      setHover(null);
      playSound("select");
    } else if (learning) journal.edit({retry:true})
    else clearSelection();
  }
  async function commit(action: Action) {
    if (networkBusy || recoveringOnline) return;
    const administrative = ["resign", "offer-draw", "accept-draw"].includes(
      action.kind,
    );
    if (visible.result || (!administrative && !isLegalAction(visible, action)))
      return;
    if (lesson) {
      if (action.kind!=="order" && action.kind!=="king" && action.kind!=="castle") return
      feedback(applyAction(visible,action))
      journal.advance({index:frame.index,flip:frame.flip,action})
      return
    }
    clearSelection();
    if (isOnline && session) {
      setNetworkBusy(true);
      try {
        const next = await sendCommand(session, online.revision, action);
        if (!sameSession(session, sessionRef.current)) return;
        if (adopt(next, session)) feedback(next.state);
        setNetworkError(false);
      } catch (error) {
        if (!sameSession(session, sessionRef.current)) return;
        setNetworkError(!(error instanceof RoomRequestError));
        if (error instanceof RoomRequestError) setNotice(t.orderRejected);
        try {
          const latest = await readRoom(session);
          if (!sameSession(session, sessionRef.current)) return;
          adopt(latest, session);
          setNetworkError(false);
        } catch {
          if (sameSession(session, sessionRef.current)) setNetworkError(true);
        }
      } finally {
        if (sameSession(session, sessionRef.current)) setNetworkBusy(false);
      }
      return;
    }
    const viewer = mode === "bot" ? human : state.turn;
    let next: State;
    try {
      next =
        action.kind === "resign"
          ? resign(state, viewer)
          : action.kind === "offer-draw"
            ? offerDraw(state, viewer)
            : action.kind === "accept-draw"
              ? acceptDraw(state, viewer)
              : applyAction(state, action);
    } catch {
      return;
    }
    if (tutorial === null && ["order", "king", "castle"].includes(action.kind))
      setUndo((stack) => [...stack, state].slice(-20));
    setState(next);
    feedback(next);
    if (action.kind === "offer-draw") setNotice(t.offered);
  }
  function startGame() {
    generation.current++;
    connectionGeneration.current++;
    onlineRef.current = null;
    setOnline(null);
    changeSession(null);
    setNetworkBusy(false);
    localStorage.removeItem(ONLINE);
    setLearning(false);
    setUndo([]);
    setState(createInitialState());
    setLevel(draftLevel);
    setHuman(draftHuman);
    setMode(draftMode);
    setHasSave(true);
    setFlip(draftHuman === "black");
    clearSelection();
    setPage("game");
    setConfirm(null);
  }
  function requestStart() {
    if (hasSave && !state.result) setConfirm("new");
    else startGame();
  }
  function startTutorial() {
    generation.current++;
    journal.begin()
    setLearning(true)
    setPage("game")
    setNotice("")
    setHover(null)
  }
  function leaveTutorial() {
    setLearning(false)
    setPage("home")
    setHover(null)
  }
  function showExercise(index:number) {
    journal.advance({index,flip:frame.flip})
  }
  const ru=language==="ru"
  const say = (a:string,b:string)=>ru?a:b
  function tutorialPanel() {
    if (!lesson || !scene) return null
    const extra = lesson===passing
    const last = frame.index===lessons.length-1
    return <section className="lesson" data-exercise={frame.index+1} data-solved={scene.solved}>
      <div className="lesson-progress" aria-label={extra ? say("Дополнительно","Optional") :
        (frame.index+1)+" / "+lessons.length}>
        {lessons.map((_,i)=><i key={i} className={i<=(extra?0:frame.index)?"complete":""}/>)}
      </div>
      <h2>{lesson.title[language]}</h2>
      {!lessonComplete && !pending && <button className="text-button" onClick={()=>journal.edit({hint:!frame.hint,retry:false})}>
        {frame.hint ? say("К задаче","Task") : say("Подсказка","Hint")}</button>}
      <p role="status">{instruction(frame,scene,language)}</p>
      {lessonComplete && <div className="chorus-lesson-actions">
        {scene.solved && !last && <button className="primary" onClick={()=>showExercise(extra?1:frame.index+1)}>
          {extra ? say("К партии и ответу чёрных","Back to Black’s reply") : frame.index===0 ? say("Показать ответ чёрных","Show Black’s reply") : say("Новая позиция","New position")}
        </button>}
        {scene.solved && frame.index===0 && <button onClick={()=>showExercise(lessons.length)}>
          {say("А на проходе?","What about en passant?")}</button>}
        {scene.solved && last && <>
          <button className="primary" onClick={()=>{setLearning(false);setDraftMode("bot");setPage("new")}}>{t.newGame}</button>
          <button onClick={()=>{journal.finish();leaveTutorial()}}>{t.learned}</button>
        </>}
        {!scene.solved && scene.reply!==undefined && !frame.escape && <button
          onClick={()=>journal.advance({...frame,escape:true})}>{say("Ответ короля","King’s reply")}</button>}
        {!scene.solved && <button onClick={journal.back}>{frame.escape?say("К результату","Review"):say("К приказу","Review order")}</button>}
      </div>}
    </section>
  }
  function choosePending(next:PlayAction) {
    if (learning) journal.edit({pending:next})
    else setPending(next)
  }
  function open(next: Page) {
    setReturnPage(page);
    setPage(next);
  }
  useDirectInvitation(id=>{
    if(!id){setInviteFailure("roomMissing");setPage("network");return}
    void connect(true,id)
  });
  async function connect(join: boolean, requested=roomCode.trim()) {
    if (networkBusy) return;
    const requestGeneration = ++connectionGeneration.current;
    setInviteFailure("");
    setNetworkBusy(true);
    setNetworkError(false);
    const pendingKey =
      "iva.chorus.pending." + (join ? requested : "create");
    const existing = read<{ token: string }>(pendingKey);
    const auth = (join ? archivedSeat("chorus",requested,session)?.token : null) ?? existing?.token ?? token();
    save(pendingKey, { token: auth });
    try {
      const result = join
        ? await joinRoom(requested, auth)
        : await createRoom(auth);
      if (requestGeneration !== connectionGeneration.current) return;
      const s = {
        roomId: result.roomId,
        token: result.token ?? auth,
        side: result.side,
      };
      rememberSeat("chorus",session,s);
      save(ONLINE, s);
      localStorage.removeItem(pendingKey);
      changeSession(s);
      adopt(result, s);
      setFlip(s.side === "black");
      setLearning(false);
      clearSelection();
      setPage("game");
    } catch (error) {
      if (requestGeneration === connectionGeneration.current) {
        setInviteFailure(error instanceof Error ? error.message : "connection");
        setNetworkError(true);
        setPage("network");
      }
    } finally {
      if (requestGeneration === connectionGeneration.current)
        setNetworkBusy(false);
    }
  }
  function undoTurn() {
    if (!undo.length || isOnline || tutorial !== null) return;
    generation.current++;
    const previous = undo.at(-1)!;
    setState(previous);
    setUndo(undo.slice(0, -1));
    clearSelection();
  }
  const promotionMoves = pending
    ? movements.filter(
        (m) =>
          visible.pieces.find((p) => p.id === m.id)?.type === "P" &&
          (rank(m.to) === 0 || rank(m.to) === 7),
      )
    : [];
  const gameHeader = (
    <header className="game-header">
      <a className="wordmark" href="/">
        {t.title}
        <span className="wordmark-waves">≋</span>
      </a>
      {lesson && <LessonNav game="chorus" ru={ru} restart={journal.restart} back={journal.canBack?journal.back:
        selected || frame.hint || frame.retry ? ()=>journal.edit({selected:null,hint:false,retry:false}):undefined}
        failed={journal.failed} leave={leaveTutorial}/>}
      <div className="header-actions">
        {view === "3d" && <ChessCameraControl ru={language === "ru"} />}
        <button
          onClick={() => setView(view === "3d" ? "2d" : "3d")}
          aria-label={t.view}
        >
          {view === "3d" ? "2D" : "3D"}
        </button>
        <button
          onClick={() => setSoundState(!sound)}
          aria-label={t.sound}
          aria-pressed={sound}
        >
          {sound ? "♪" : "♩"}
        </button>
        {!lesson && <button onClick={() => setPage("home")}>{t.menu}</button>}
      </div>
    </header>
  );
  return (
    <div className={"chorus-app " + (page === "game" ? "playing" : "in-menu")}>
      {page === "game" ? (
        <>
          {gameHeader}
          {recoveringOnline ? (
            <main className="recovery-panel" role="status">
              <h1>{t.connecting}</h1>
              <p>{networkError ? t.connection : t.restoringRoom}</p>
            </main>
          ) : (
            <main className="play-layout" data-teaching={learning || undefined}>
              <section className="stage">
                <div className="player-row opponent">
                  <span
                    className={"side-stone " + (flip ? "white" : "black")}
                  />
                  <div>
                    <strong>
                      {isOnline
                        ? (flip
                            ? online.players.white?.name
                            : online.players.black?.name) || t.waitingFriend
                        : tutorial !== null
                          ? t[flip ? "white" : "black"]
                          : mode === "bot"
                            ? (flip ? "white" : "black") === human
                              ? t.you
                              : t.bot
                            : t[flip ? "white" : "black"]}
                    </strong>
                    <span>
                      {visible.turn === (flip ? "white" : "black")
                        ? t.turn
                        : ""}
                    </span>
                  </div>
                  <Captures
                    state={visible}
                    side={flip ? "white" : "black"}
                    language={language}
                  />
                </div>
                <Board
                  state={visible}
                  selected={selected}
                  preview={movements}
                  targets={targets}
                  captureTargets={captureTargets}
                  flip={flip}
                  view={view}
                  language={language}
                  hint={hint}
                  disabled={!humanTurn || !!pending}
                  onSquare={onSquare}
                  onHover={(square) => {
                    if (!learning && !pending && selected && humanTurn)
                      setHover(
                        square === null
                          ? null
                          : (orderForSquare(square) ?? null),
                      );
                  }}
                  onFallback={() => {
                    setView("2d");
                    setNotice(t.fallback);
                  }}
                />
                <div className="player-row own">
                  <span
                    className={"side-stone " + (flip ? "black" : "white")}
                  />
                  <div>
                    <strong>
                      {isOnline
                        ? (flip
                            ? online.players.black?.name
                            : online.players.white?.name) || t.you
                        : tutorial !== null
                          ? t[flip ? "black" : "white"]
                          : mode === "bot"
                            ? (flip ? "black" : "white") === human
                              ? t.you
                              : t.bot
                            : t[flip ? "black" : "white"]}
                    </strong>
                    <span>
                      {visible.turn === (flip ? "black" : "white")
                        ? t.turn
                        : ""}
                    </span>
                  </div>
                  <Captures
                    state={visible}
                    side={flip ? "black" : "white"}
                    language={language}
                  />
                  <button
                    className="flip-button"
                    onClick={() => learning ? journal.edit({flip:!flip}) : setFlip(!flip)}
                    aria-label={t.flip}
                  >
                    ↻
                  </button>
                </div>
              </section>
              <aside className="score-panel">
                {notice && !confirm && <div className="turn-notice" role="status">{notice}</div>}
                {lesson ? tutorialPanel() : visible.result ? (
                  <section className="result" role="status">
                    <span className="result-symbol">✦</span>
                    <h2>{resultLabel(visible, language)}</h2>
                    <button
                      className="primary"
                      onClick={() => {
                        if (isOnline) void connect(false);
                        else setPage("new");
                      }}
                    >
                      {isOnline ? t.newOnline : t.again}
                    </button>
                    <a href="/">{t.home}</a>
                  </section>
                ) : (
                  <div className="turn-heading">
                    <span className={"side-stone " + visible.turn} />
                    <h2>
                      {t[visible.turn]}
                      <small>
                        {inCheck(visible)
                          ? t.check
                          : thinking
                            ? t.thinking
                            : isOnline && online.status === "waiting"
                              ? t.waitingFriend
                              : t.turn}
                      </small>
                    </h2>
                    <span className="turn-number">
                      {Math.floor(visible.ply / 2) + 1}
                    </span>
                  </div>
                )}
                {!lessonComplete && !visible.result && (
                  <section className="order-panel">
                    <h3>
                      {pending
                        ? t.preview
                        : selectedPiece
                          ? pieceNames[language][selectedPiece.type]
                          : t.choose}
                    </h3>
                    {pending ? (
                      <>
                        <p className="order-title">
                          {orderLabel(pending, language)}
                        </p>
                        {promotionMoves.length > 0 && (
                          <fieldset className="promotion-picker">
                            <legend>{t.promote}</legend>
                            {promotionMoves.map((m) => (
                              <label key={m.id}>
                                {squareName(m.to)}
                                <select
                                  aria-label={`${t.promote} ${squareName(m.to)}`}
                                  value={m.promotion ?? "Q"}
                                  onChange={(e) => {
                                    if (
                                      pending.kind === "order" &&
                                      pending.piece === "P"
                                    )
                                      choosePending({
                                        ...pending,
                                        promotions: {
                                          ...pending.promotions,
                                          [m.id]: e.target.value as
                                            | "Q"
                                            | "R"
                                            | "B"
                                            | "N",
                                        },
                                      });
                                  }}
                                >
                                  {(["Q", "R", "B", "N"] as PieceType[]).map(
                                    (type) => (
                                      <option key={type} value={type}>
                                        {pieceNames[language][type]}
                                      </option>
                                    ),
                                  )}
                                </select>
                              </label>
                            ))}
                          </fieldset>
                        )}
                        <div className="order-actions">
                          <button
                            className="primary"
                            disabled={
                              networkBusy || !isLegalAction(visible, pending)
                            }
                            onClick={() => void commit(pending)}
                          >
                            {t.confirm}
                          </button>
                          <button
                            className="text-button"
                            onClick={() => learning ? journal.back() : setPending(null)}
                          >
                            {t.cancel}
                          </button>
                        </div>
                        <div className="order-counts">
                          <span>
                            <b>{movements.length}</b> {t.moving}
                          </span>
                          <span>
                            <b>
                              {Math.max(0, group.length - movements.length)}
                            </b>{" "}
                            {t.waiting}
                          </span>
                        </div>
                        <div className="order-lines">
                          {movements.map((m) => (
                            <span key={m.id}>
                              {squareName(m.from)} <b>→</b> {squareName(m.to)}
                              {m.captured ? " ×" : ""}
                            </span>
                          ))}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="group-selector">
                          {(["P", "N", "B", "R", "Q", "K"] as PieceType[]).map(
                            (type) => {
                              const members = visible.pieces.filter(
                                (p) =>
                                  p.side === visible.turn && p.type === type,
                              );
                              return (
                                <button
                                  key={type}
                                  aria-label={pieceNames[language][type]}
                                  aria-pressed={selectedPiece?.type === type}
                                  disabled={!humanTurn || !members.length}
                                  onClick={() => {
                                    const member =
                                      members.find((p) =>
                                        legal.some(
                                          (a) =>
                                            [
                                              "order",
                                              "king",
                                              "castle",
                                            ].includes(a.kind) &&
                                            (
                                              previewAction(
                                                visible,
                                                a as PlayAction,
                                              ) ?? []
                                            ).some((m) => m.id === p.id),
                                        ),
                                      ) ?? members[0];
                                    if (learning) journal.edit({selected:member.id,retry:false})
                                    else setSelected(member.id);
                                    setHover(null);
                                  }}
                                >
                                  <PieceIcon type={type} side={visible.turn} />
                                  <span>{members.length}</span>
                                </button>
                              );
                            },
                          )}
                        </div>
                        <p>
                          {thinking
                            ? t.thinking
                            : selectedPiece?.type === "K"
                              ? t.kingDestination
                              : selectedPiece
                                ? t.destination
                                : t.help}
                        </p>
                        {selectedPiece && (
                          <div className="legal-order-list">
                            {[
                              ...new Map(
                                legal
                                  .filter(
                                    (a) =>
                                      ["order", "king", "castle"].includes(
                                        a.kind,
                                      ) &&
                                      previewAction(
                                        visible,
                                        a as PlayAction,
                                      )?.some((m) => m.id === selected),
                                  )
                                  .map((a) => [
                                    a.kind === "order" && a.piece === "P"
                                      ? a.order
                                      : actionKey(a),
                                    a,
                                  ]),
                              ).values(),
                            ].map((a) => (
                              <button
                                key={actionKey(a)}
                                onMouseEnter={() => setHover(a as PlayAction)}
                                onMouseLeave={() => setHover(null)}
                                onClick={() => chooseAction(a as PlayAction)}
                              >
                                {orderLabel(a, language)}
                              </button>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </section>
                )}
                {isOnline && (
                  <section className="room-panel">
                    <p>
                      {t.room}: <strong>{online.roomId}</strong>
                    </p>
                    <InviteAddress game="chorus" roomId={online.roomId} ru={language==="ru"}/>
                    {networkError && <p role="alert">{t.connection}</p>}
                  </section>
                )}
                {!lesson && (
                  <details className="history-panel">
                    <summary>
                      {t.moves} <span>{visible.history.length}</span>
                    </summary>
                    <ol>
                      {visible.history.slice(-20).map((h, i) => (
                        <li key={h.ply + "-" + i}>
                          <span>{h.ply}.</span>
                          <span>
                            {orderLabel(h.action, language)}
                            {h.check ? " +" : ""}
                          </span>
                          <span>
                            {h.moves.length > 1 ? "×" + h.moves.length : ""}
                          </span>
                        </li>
                      ))}
                    </ol>
                    {!visible.history.length && <p>{t.emptyHistory}</p>}
                  </details>
                )}
                {!lesson && <div className="play-footer">
                  <button ref={rulesButton} onClick={() => open("rules")}>{t.rules}</button>
                  {tutorial === null && !isOnline && undo.length > 0 && (
                    <button disabled={thinking} onClick={undoTurn}>
                      {t.undo}
                    </button>
                  )}
                  {!lesson &&
                    !visible.result &&
                    (!isOnline || online.status === "playing") && (
                      <details>
                        <summary>•••</summary>
                        <button onClick={() => setConfirm("resign")}>
                          {t.resign}
                        </button>
                        {visible.drawOffer !==
                          (isOnline
                            ? online.side
                            : mode === "bot"
                              ? human
                              : visible.turn) && (
                          <button
                            onClick={() => void commit({ kind: "offer-draw" })}
                          >
                            {t.draw}
                          </button>
                        )}
                        {visible.drawOffer &&
                          visible.drawOffer !==
                            (isOnline
                              ? online.side
                              : mode === "bot"
                                ? human
                                : visible.turn) && (
                            <button
                              onClick={() =>
                                void commit({ kind: "accept-draw" })
                              }
                            >
                              {t.acceptDraw}
                            </button>
                          )}
                        {humanTurn && canClaimDraw(visible) && (
                          <button
                            onClick={() => void commit({ kind: "claim-draw" })}
                          >
                            {t.claimDraw}
                          </button>
                        )}
                      </details>
                    )}
                </div>}
              </aside>
            </main>
          )}
        </>
      ) : (
        <>
          <header className="menu-header">
            <ChessCollectionLink lang={language} />
            <button
              className="language-button"
              onClick={() => setLanguage(language === "ru" ? "en" : "ru")}
            >
              {language === "ru" ? "EN" : "RU"}
            </button>
          </header>
          <main className={page === "rules" ? "menu-layout chorus-rules-page" : "menu-layout"}>
            <div className="menu-copy">
              <a className="menu-wordmark" href="/chorus/">
                {t.title}
                <span>≋</span>
              </a>
              {page !== "rules" && <><h1>{t.tagline}</h1><p>{t.intro}</p></>}
              <div className="menu-body">
                {page === "home" && (
                  <>
                    {((hasSave && !state.result) || online || session) && (
                      <button
                        className="primary large"
                        onClick={() => setPage("game")}
                      >
                        {t.continue}
                      </button>
                    )}
                    <button
                      className={
                        (hasSave && !state.result) || online || session
                          ? "menu-option"
                          : "primary large"
                      }
                      onClick={() => {
                        setDraftMode("bot");
                        setPage("new");
                      }}
                    >
                      {t.newGame}
                    </button>
                    <button ref={rulesButton} className="menu-option" onClick={() => open("rules")}>{t.rules}</button>
                    <div className="menu-pairs">
                      <TutorialEntry game="chorus" language={language} onStart={startTutorial} resume={journal.resume}>
                        {journal.resume ? say("Продолжить обучение","Resume tutorial") : t.tutorial}
                      </TutorialEntry>
                      <button onClick={() => setPage("friends")}>
                        {t.friend}
                      </button>
                    </div>
                    <button
                      className="menu-option"
                      onClick={() => open("settings")}
                    >
                      {t.settings}
                    </button>
                    {hasSave && state.result && !online && (
                      <button
                        className="text-button"
                        onClick={() => setPage("game")}
                      >
                        {t.lastGame}
                      </button>
                    )}
                    {hadBadSave && <p role="alert">{t.savedError}</p>}
                  </>
                )}
                {page === "new" && (
                  <>
                    <h2>{t.newGame}</h2>
                    <p>{draftMode === "bot" ? t.bot : t.hotseat}</p>
                    {draftMode === "bot" && (
                      <label className="field">
                        {t.difficulty}
                        <select
                          value={draftLevel}
                          onChange={(e) =>
                            setDraftLevel(Number(e.target.value))
                          }
                        >
                          {PRESETS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.id}/10 · ≈{p.anchor} {t.approx}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <details className="options">
                      <summary>{t.other}</summary>
                      <label className="field">
                        {t.side}
                        <select
                          value={draftHuman}
                          onChange={(e) =>
                            setDraftHuman(e.target.value as Side)
                          }
                        >
                          <option value="white">{t.white}</option>
                          <option value="black">{t.black}</option>
                        </select>
                      </label>
                    </details>
                    <button className="primary large" onClick={requestStart}>
                      {t.start}
                    </button>
                    <button ref={rulesButton} className="menu-option" onClick={() => open("rules")}>{t.rules}</button>
                    <button
                      className="text-button"
                      onClick={() => setPage("home")}
                    >
                      {t.back}
                    </button>
                  </>
                )}
                {page === "friends" && (
                  <>
                    <h2>{t.friend}</h2>
                    <button
                      className="primary"
                      onClick={() => {
                        setDraftMode("hotseat");
                        setPage("new");
                      }}
                    >
                      {t.hotseat}
                    </button>
                    <button
                      className="menu-option"
                      onClick={() => setPage("network")}
                    >
                      {t.online}
                    </button>
                    <button
                      className="text-button"
                      onClick={() => setPage("home")}
                    >
                      {t.back}
                    </button>
                  </>
                )}
                {page === "network" && (
                  <>
                    <h2>{t.online}</h2>
                    <button
                      className="primary"
                      disabled={networkBusy}
                      onClick={() => void connect(false)}
                    >
                      {networkBusy ? t.connecting : t.create}
                    </button>
                    <label className="field">
                      {t.room}
                      <input
                        value={roomCode}
                        onChange={(e) => setRoomCode(e.target.value)}
                        autoComplete="off"
                        maxLength={64}
                      />
                    </label>
                    <button
                      className="menu-option"
                      disabled={!roomCode.trim() || networkBusy}
                      onClick={() => void connect(true)}
                    >
                      {t.join}
                    </button>
                    {(inviteFailure||networkError) && <p role="alert">{invitationError(inviteFailure,language==="ru")}</p>}
                    <button
                      className="text-button"
                      onClick={() => setPage("friends")}
                    >
                      {t.back}
                    </button>
                  </>
                )}
                {page === "settings" && (
                  <>
                    <h2>{t.settings}</h2>
                    <label className="toggle-field">
                      {t.sound}
                      <input
                        type="checkbox"
                        checked={sound}
                        onChange={(e) => setSoundState(e.target.checked)}
                      />
                    </label>
                    <label className="field">
                      {t.view}
                      <select
                        value={view}
                        onChange={(e) => setView(e.target.value as "2d" | "3d")}
                      >
                        <option value="3d">3D</option>
                        <option value="2d">2D</option>
                      </select>
                    </label>
                    <label className="field">
                      {t.language}
                      <select
                        value={language}
                        onChange={(e) =>
                          setLanguage(e.target.value as Language)
                        }
                      >
                        <option value="ru">Русский</option>
                        <option value="en">English</option>
                      </select>
                    </label>
                    <button
                      className="primary"
                      onClick={() => setPage(returnPage)}
                    >
                      {t.back}
                    </button>
                  </>
                )}
                {page === "rules" && (
                  <>
                    <header className="chorus-rules-bar">
                      <h1 ref={rulesHeading} tabIndex={-1}>{t.rules}</h1>
                      <button type="button" className="menu-option" onClick={closeRules}>{t.back}</button>
                    </header>
                    <RulesText language={language} {...guide[language]} />
                  </>
                )}
              </div>
            </div>
            <div className="menu-art" aria-hidden="true">
              <div className="score-staves">
                <i />
                <i />
                <i />
                <i />
                <i />
              </div>
              <div className="sculpture-display">
                <PieceIcon type="N" />
                <PieceIcon type="K" />
                <PieceIcon type="N" side="black" />
              </div>
              <div className="art-caption">
                <span>♙</span>
                <span>♙</span>
                <span>♙</span>
                <span>♙</span>
                <span>♙</span>
                <span>♙</span>
                <span>♙</span>
                <span>♙</span>
              </div>
            </div>
          </main>
          <footer className="menu-footer">
            <span>{t.about}</span>
            <span>{t.localNotice}</span>
          </footer>
        </>
      )}
      {confirm && (
        <div className="modal-backdrop">
          <section
            className="confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
          >
            <h2 id="confirm-title">
              {confirm === "new" ? t.saveQuestion : t.resignQuestion}
            </h2>
            {confirm === "new" && <p>{t.saveDetail}</p>}
            <button
              className="primary"
              onClick={() => {
                if (confirm === "new") startGame();
                else {
                  void commit({ kind: "resign" });
                  setConfirm(null);
                }
              }}
            >
              {confirm === "new" ? t.start : t.resign}
            </button>
            <button onClick={() => setConfirm(null)}>{t.cancel}</button>
          </section>
        </div>
      )}
      {notice && (page !== "game" || recoveringOnline || confirm) && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </div>
  );
}
