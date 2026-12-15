import { LessonNav } from '@iva-games/chess-guide/lesson';
import { TutorialEntry } from '@iva-games/chess-guide/tutorial';
import { ChessCameraControl } from '@iva-games/chess-table/camera'
import { invalidSignedLink } from '@iva-games/chess-guide/invitation';
import { ChessCollectionLink } from '@iva-games/chess-guide/collection-link';
import type { HTMLAttributes, RefObject } from 'react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { adjacent, SQUARES, commandRejection, canClaimRepetition, createInitialState, isInCheck, opposite, pieceAt } from '../core';
import type { Command, GameEvent, Move, Promotion, Side, Square } from '../core';
import { translator } from '../i18n/catalog';
import { onlineText } from '../i18n/online';
import { Cabinet, VIEW_STORAGE_KEY } from '../session/cabinet';
import { captureLedger, GameSession } from '../session/match';
import { exportOnlineGame, OnlineGame } from '../online/game';
import { lastRoom, onlineLocation } from '../online/location';
import { exportMatch } from '../session/save';
import { continuedSelection, guideCommands, instruction, nextReply, teachingBeat } from '../tutorial/controller';
import { actionPlan } from '../scene/actionPresentation';
import { muteAudio, playRoyalCue, playSceneCue, prepareGameAudio, setAudioVolume, stopSceneAudio, unlockAudio } from '../scene/audio';
import type { PromotionCue } from '../scene/promotionMotion';
import type { SceneFocus, SceneMark } from '../scene/types';
import { Board } from './Board';
import {
  CaptureDialog, Dialog, LanguagePicker, ProfileDialog, PromotionDialog, PromotionOptions, RulesDialog, SavesDialog, SettingsDialog, SetupDialog,
} from './Dialogs';
import type { Settings } from './Dialogs';
import { PlayerRow } from './Hud';
import { Icon, Seal } from './icons';
import { History, Inspector, LessonPanel, PanelNotice, prepareDieRenderer, Result, RollDock } from './PlayPanel';
import { materialBalance } from './projections';
import { maskBloodlust, maskRollResult, rollSceneEvents } from './rollPresentation';
import { projectPromotion, promotionEvents } from './promotionProjection';
import { OnlinePanel, OnlineSetup } from './OnlinePanel';

type Modal =
  | { kind: 'settings' | 'rules' | 'profile' | 'saves' | 'resign' | 'draw' | 'exit' | 'restart' | 'restart-all' | 'technical' | 'friends' }
  | { kind: 'setup'; hotseat: boolean; choice?: boolean }
  | { kind: 'online'; invalidLink?: boolean; invitation?: { roomId: string; invite: string } }
  | { kind: 'capture'; side: Side };

const cabinet = new Cabinet();
const preview = createInitialState();
const noEvents: readonly GameEvent[] = [];
const PREFS_KEY = 'remorse-settings-v1';
const defaults: Settings = { locale: 'ru', board: '3d', quality: 'auto', autoFlip: false, reduce: false, sound: true, volume: .65 };

function loadSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<Settings>;
    return {
      locale: saved.locale === 'en' ? 'en' : 'ru', board: saved.board === '2d' ? '2d' : '3d',
      quality: saved.quality === 'high' || saved.quality === 'low' ? saved.quality : 'auto',
      autoFlip: saved.autoFlip === true, reduce: saved.reduce === true, sound: saved.sound !== false,
      volume: typeof saved.volume === 'number' && Number.isFinite(saved.volume) ? Math.max(0, Math.min(1, saved.volume)) : defaults.volume,
    };
  } catch { return defaults; }
}

function useQuery(query: string) {
  const [value, setValue] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const sync = () => setValue(media.matches);
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, [query]);
  return value;
}

// After a fling at the end of the inspector Chromium can deliver both touch
// events to a header button and still swallow its click. Handle only a short,
// stationary contact on the same button. Suppress the compatibility click
// before invoking its usual action. Dragging, zooming and keys stay native.
function useLessonTaps(panel: RefObject<HTMLElement | null>): HTMLAttributes<HTMLElement> {
  const active = useRef<{ button: HTMLButtonElement; id: number; x: number; y: number; time: number } | null>(null);
  return {
    onTouchStart(event) {
      const button = event.target instanceof Element
        ? event.target.closest<HTMLButtonElement>('.chess-lesson-nav button') : null;
      const finger = event.touches[0];
      active.current = button && (panel.current?.scrollTop ?? 0) > 0 && event.touches.length === 1 && finger
        ? { button, id: finger.identifier, x: finger.clientX, y: finger.clientY, time: event.timeStamp } : null;
    },
    onTouchMove(event) {
      const tap = active.current, finger = event.touches[0];
      if (tap && (!finger || event.touches.length !== 1 || Math.hypot(finger.clientX - tap.x, finger.clientY - tap.y) > 9)) active.current = null;
    },
    onTouchCancel() { active.current = null; },
    onTouchEnd(event) {
      const tap = active.current, end = event.changedTouches[0];
      active.current = null;
      if (!tap || !end || !event.cancelable || event.defaultPrevented || event.touches.length ||
        end.identifier !== tap.id || event.timeStamp - tap.time > 450 ||
        Math.hypot(end.clientX - tap.x, end.clientY - tap.y) > 9 ||
        !tap.button.contains(document.elementFromPoint(end.clientX, end.clientY))) return;
      event.preventDefault();
      tap.button.click();
    },
  };
}

export function App() {
  const snap = useSyncExternalStore(cabinet.subscribe, cabinet.getSnapshot);
  const [settings, setSettings] = useState(loadSettings);
  const sounded = useRef<string | undefined>(undefined);
  const soundedRoyal = useRef<string | undefined>(undefined);
  const [modal, setModal] = useState<Modal | null>(() => {
    const invitation = onlineLocation(location.hash);
    if (invalidSignedLink(location.hash, invitation)) return { kind: 'online', invalidLink: true };
    return invitation?.invite ? { kind: 'online', invitation: { roomId: invitation.roomId, invite: invitation.invite } } : null;
  });
  const [selection, setSelection] = useState<{ key: string; id: string | null; clearedAt?: string } | null>(null);
  const [promotion, setPromotion] = useState<{ key: string; move: Move } | null>(null);
  const [review, setReview] = useState<{ key: string; cursor: number } | null>(null);
  const [flip, setFlip] = useState(false);
  const [graphicsFailed, setGraphicsFailed] = useState(false);
  const [mobileDetails, setMobileDetails] = useState(false);
  const narrow = useQuery('(max-width: 740px)');
  const systemMotion = useQuery('(prefers-reduced-motion: reduce)');
  const reduced = settings.reduce || systemMotion;
  const t = useMemo(() => translator(settings.locale), [settings.locale]);
  const nt = (key: Parameters<typeof onlineText>[1]) => onlineText(settings.locale, key);
  const { view, learning, game } = snap;
  const online = view === 'online';
  const lesson = view === 'learn' ? learning : null;
  const session = online ? snap.remoteGame : view === 'game' ? game : lesson?.session ?? null;
  const reviewing = review && review.key === snap.motionKey && session ? review.cursor : null;
  const royal = reviewing === null ? snap.royalCue : null;
  const animating = snap.animating || royal !== null;
  const position = (reviewing !== null ? session?.review(reviewing).state : session?.state) ?? preview;
  const config = session?.record.config;
  const actor = position.side;
  const live = snap.audioCue;
  const currentAction = session?.record.actions[(session?.record.cursor ?? 0) - 1];
  const latest = session?.current.events ?? noEvents;
  const holdingPromotion = reviewing === null && Boolean(lesson?.pendingTeaching?.beforeFormation) && !snap.animating;
  const liveAction = reviewing === null && live && currentAction &&
    live.id === `${session?.record.id}/${currentAction.id}` ? live : null;
  const livePromotion = liveAction?.plan.promotion ?? null;
  // Restored checkpoints show the committed pawn reaction with no roll or audio replay.
  const savedPromotion = useMemo(() => holdingPromotion && !livePromotion && currentAction
    ? actionPlan(latest, Boolean(currentAction.roll), reduced, false).promotion : null,
  [holdingPromotion, livePromotion, currentAction, latest, reduced]);
  const plannedPromotion = livePromotion ?? savedPromotion;
  const promotionStage = plannedPromotion ? holdingPromotion ? 'reaction' : snap.promotionStage : null;
  const focusedFormation = promotionStage === 'formation' && live?.playback === 'formation';
  const awaitingReaction = reviewing === null && snap.awaitingReaction;
  const stagedBloodlust = liveAction?.plan.escalationAt != null;
  const waitingForBloodlust = stagedBloodlust && snap.waitingForBloodlust;
  const concealingResult = awaitingReaction || (waitingForBloodlust && !liveAction?.plan.roll);
  const bloodlustResult = !lesson && !promotionStage && !concealingResult && !waitingForBloodlust
    && liveAction?.events.find(event => event.type === 'affliction' && event.cause === 'bloodlust');
  const displayedActor = promotionStage && plannedPromotion ? plannedPromotion.event.piece.side
    : snap.animating && (liveAction?.plan.roll || stagedBloodlust) && currentAction ? currentAction.actor : actor;
  const formation = useMemo<PromotionCue | undefined>(() => {
    if (promotionStage !== 'formation' || !plannedPromotion || !live) return undefined;
    const { event, formationAt } = plannedPromotion;
    const followup = live.royal && plannedPromotion.aftermathAt === live.plan.end ? live.royal : undefined;
    return { id: `${live.id}/${event.id}`, kind: event.promotion, square: event.piece.square, side: event.piece.side,
      pieceId: event.piece.id, startedAt: live.startedAt + (live.playback === 'formation' ? 0 : formationAt), reduced: live.plan.reduced,
      intoRoyal: Boolean(live.royal), royalFollowup: followup };
  }, [promotionStage, plannedPromotion, live]);
  const flat = settings.board === '2d' || graphicsFailed;
  const low = settings.quality === 'low' || (settings.quality === 'auto' && narrow);
  const reversed = (config?.mode === 'hotseat' && settings.autoFlip ? displayedActor === 'black' : config?.human === 'black') !== (lesson ? !!lesson.controls?.flipped : flip);
  const nearSide = reversed ? 'black' : 'white';
  const farSide = opposite(nearSide);
  const beat = lesson ? teachingBeat(lesson) : undefined;
  // A required observation owns the screen until the learner acknowledges it.
  // Do not leak the next opponent move or exercise into that explanation.
  const step = lesson && !beat ? instruction(lesson) : null;
  const response = useMemo(() => lesson && step?.kind === 'script' ? nextReply(lesson) : undefined, [lesson, step]);
  const moves = useMemo(() => session && !position.outcome ? session.legal() : [], [session, position.outcome]);
  const guidance = useMemo(() => lesson ? guideCommands(lesson) : [], [lesson]);
  const active = Boolean(session && !position.outcome && reviewing === null && (!online || snap.onlineRoom?.status === 'playing'));
  const humanActing = config?.mode === 'hotseat' || config?.human === actor;
  const boosted = active && !concealingResult && position.phase === 'bonus';
  const currentSelection = selection?.key === snap.motionKey &&
    (selection.id !== null || selection.clearedAt === currentAction?.id);
  const automatic = boosted ? position.bonusPieceId : lesson ? continuedSelection(lesson) : null;
  const selectedId = lesson ? lesson.controls?.selected !== undefined ? lesson.controls.selected : automatic
    : currentSelection ? selection.id : automatic;
  const selected = position.pieces.find(piece => piece.id === selectedId);
  const tutorialMode = !lesson ? 'none' : beat ? 'result' : lesson.complete ? 'complete' : step?.kind ?? 'position-complete';
  const teachingMove = !lesson || step?.kind === 'move' || step?.kind === 'illegal';
  const onlineCurrent = !online || Boolean(snap.onlineTransport?.status === 'connected' && !snap.onlineTransport.pending
    && snap.onlineRoom?.players.white?.connected && snap.onlineRoom.players.black?.connected
    && snap.onlineQueued === 0 && snap.onlineRoom.game.revision === session?.record.revision && !snap.resultRead);
  const canInput = active && snap.ready && (online || !snap.storageProblem) && onlineCurrent && !animating && !snap.teachingReturning && !snap.busy && humanActing && !snap.thinking && teachingMove && !lesson?.complete;
  const canLeaveForPractice = !position.outcome && !beat && !snap.animating && !snap.teachingReturning;
  const shownMoves = lesson ? step?.kind === 'move' ? guidance : [] : moves;
  const mayEnd = moves.some(move => move.type === 'endTurn') && (!lesson || guidance.some(move => move.type === 'endTurn'));
  const showRoll = reviewing === null && session && snap.rollId && session.record.cursor > 0;
  const rollPending = Boolean(showRoll && snap.rollPhase === 'throwing');
  const liveRoll = Boolean(showRoll && snap.audioCue?.id === `${session?.record.id}/${snap.rollId}`);
  // Board and inspector use the same temporary figure. Rules and saves stay on the committed position.
  const boardPosition = useMemo(() => {
    if (!session) return position;
    if (promotionStage && plannedPromotion) {
      return projectPromotion(position, session.review(session.record.cursor - 1).state, plannedPromotion, promotionStage);
    }
    if (concealingResult) return maskRollResult(position, session.review(session.record.cursor - 1).state);
    return waitingForBloodlust ? maskBloodlust(position, latest) : position;
  }, [promotionStage, plannedPromotion, concealingResult, session, position, waitingForBloodlust, latest]);
  const boardEvents = useMemo(() => {
    if (reviewing !== null) return noEvents;
    if (plannedPromotion) return promotionEvents(plannedPromotion, promotionStage);
    if (!liveRoll && !concealingResult && !stagedBloodlust) return latest;
    const slice = rollSceneEvents(latest, concealingResult ? 'concealed' : 'revealed');
    return waitingForBloodlust ? slice.filter(event => event.type !== 'affliction' || event.cause !== 'bloodlust') : slice;
  }, [reviewing, plannedPromotion, promotionStage, liveRoll, latest, concealingResult, stagedBloodlust, waitingForBloodlust]);
  const displayedPiece = boardPosition.pieces.find(piece => piece.id === selectedId);
  const inspected = Boolean(step?.kind === 'inspect' && lesson?.controls?.inspected);
  const tutorialFocus = useMemo<SceneFocus | undefined>(() => {
    if (!lesson || lesson.complete || awaitingReaction || (promotionStage && !holdingPromotion && !focusedFormation)
      || snap.teachingReturning) return undefined;
    const target = beat?.focus ?? step?.focus
      ?? (step?.kind === 'inspect' ? { square: step.square, subject: 'piece' as const } : undefined);
    if (!target || !boardPosition.pieces.some(piece => piece.square === target.square)) return undefined;
    const identity = beat ? `${lesson.pendingTeaching!.stepId}/${beat.id}` : step?.id;
    // Start the close-up on the same reveal as the newly visible material.
    // No historical-event scan: finishing an exercise must not replay its effect.
    return { ...target, holdEmphasis: holdingPromotion, key: `${snap.motionKey}/${lesson.lesson}/${lesson.position}/${identity}` };
  }, [lesson, beat, step, boardPosition.pieces, awaitingReaction, promotionStage, holdingPromotion, focusedFormation, snap.teachingReturning, snap.motionKey]);
  const lessonCapture = lesson && latest.find(event => event.type === 'capture' && !event.friendly);
  const teachingHud = beat?.hud ?? step?.hud ?? (lessonCapture ? 'captures' : undefined);
  const activePromotion = lesson ? lesson.controls?.promotion : promotion?.key === snap.motionKey ? promotion.move : null;
  const allowedPromotions = activePromotion && lesson ? guidance.flatMap(command =>
    command.type === 'move' && command.from === activePromotion.from && command.to === activePromotion.to && command.promotion
      ? [command.promotion] : []) as Promotion[] : undefined;
  const lastMove = [...latest].reverse().find(event => event.type === 'move');
  const kingThreat = isInCheck(position);
  const showThreat = kingThreat && !concealingResult && !promotionStage && !snap.royalPending;
  const readyForResult = !lesson && !concealingResult && !promotionStage && !snap.royalPending;
  const defeatedKing = readyForResult && reviewing === null && position.outcome?.reason === 'checkmate'
    ? position.pieces.find(piece => piece.type === 'king' && piece.side === position.side)?.id : undefined;
  const captures = useMemo(() => session
    ? reviewing === null ? captureLedger(session) : [
      ...session.record.rootLedger, ...session.eventsAt(reviewing).filter(event => event.type === 'capture'),
    ] : [], [reviewing, session]);
  const balance = materialBalance(promotionStage ? boardPosition : position);
  const teachingHudSide = teachingHud === 'material' && balance !== 0
    ? balance > 0 ? 'white' : 'black' : lessonCapture ? currentAction?.actor : config?.human;
  const beforeCapture = lessonCapture && teachingHud === 'captures'
    ? materialBalance(lesson.session.review(lesson.session.record.cursor - 1).state) : undefined;
  const pending = snap.matches.find(match => match.id === snap.profile.ratedId);
  const resume = snap.matches.find(match => match.status === 'open' && match.config.mode !== 'rated') ??
    (!snap.durable && game?.record.status === 'open' ? game.record : undefined);

  const homeContinue = pending ?? resume;

  const openingInvitation = useRef(false);
  useEffect(() => {
    void cabinet.initialize().then(async () => {
      const linked = onlineLocation(location.hash);
      if (invalidSignedLink(location.hash, linked)) return;
      if (linked) {
        if (openingInvitation.current) return;
        openingInvitation.current = true;
        if (!linked.invite) {
          if (!await cabinet.resumeRoom(linked.roomId)) setModal({ kind: 'online' });
          return;
        }
        let name = settings.locale === 'ru' ? 'Гость' : 'Guest';
        try { name = localStorage.getItem('remorse-online-name-v1')?.trim() || name; } catch { /* Optional nickname. */ }
        if (await cabinet.joinRoom(linked.roomId, linked.invite, name)) setModal(null);
        return;
      }
      try {
        const saved = localStorage.getItem(VIEW_STORAGE_KEY);
        if (!linked && saved?.startsWith('online/')) void cabinet.resumeRoom(saved.slice(7));
      } catch { /* A private browser can still enter an invitation. */ }
    });
  }, []);
  useEffect(() => {
    document.documentElement.lang = settings.locale;
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(settings)); } catch { /* A private profile may deny writes. */ }
  }, [settings]);
  useEffect(() => {
    if (reduced && royal?.reduced === false) stopSceneAudio();
    cabinet.setShortMotion(reduced);
  }, [reduced, royal?.reduced]);
  useEffect(() => { cabinet.setTeachingCamera(!flat); }, [flat]);
  useEffect(() => {
    if (view !== 'home') void prepareDieRenderer();
  }, [view]);
  // The aside only scrolls under .in-match. Apply that layout before
  // resetting its offset, including on a return from the menu.
  useLayoutEffect(() => {
    const playing = view !== 'home';
    document.documentElement.classList.toggle('in-match', playing);
    window.scrollTo(0, 0);
    return () => document.documentElement.classList.remove('in-match');
  }, [view]);

  const lessonPanel = useRef<HTMLElement>(null);
  const lessonTaps = useLessonTaps(lessonPanel);
  useLayoutEffect(() => {
    // A previous decision's history can leave the new instruction above the
    // fold. Keep the inspector in place while just selecting or turning.
    if (view === 'learn' && lessonPanel.current) lessonPanel.current.scrollTop = 0;
  }, [view, lesson?.past, lesson?.session, lesson?.controls?.attempt]);
  useEffect(() => {
    setAudioVolume(settings.volume);
    if (settings.sound) prepareGameAudio();
    else muteAudio();
    const wake = () => { if (settings.sound) void unlockAudio(); };
    document.addEventListener('pointerdown', wake, { capture: true });
    document.addEventListener('keydown', wake, { capture: true });
    return () => {
      document.removeEventListener('pointerdown', wake, { capture: true });
      document.removeEventListener('keydown', wake, { capture: true });
    };
  }, [settings.sound, settings.volume]);
  useEffect(() => { stopSceneAudio(); }, [snap.motionKey, reviewing]);
  useEffect(() => {
    const cue = snap.audioCue;
    if (!cue) return;
    const batchId = cue.playback ? `${cue.id}/${cue.playback}` : cue.id;
    if (batchId === sounded.current) return;
    sounded.current = batchId;
    if (settings.sound && view !== 'home' && reviewing === null) {
      playSceneCue(cue.events, { plan: cue.plan, batchId, reducedMotion: cue.plan.reduced,
        humanSide: cue.human, startedAt: cue.startedAt, royal: Boolean(cue.royal), playback: cue.playback });
    }
  }, [snap.audioCue, settings.sound, view, reviewing]);
  useEffect(() => {
    if (!royal || soundedRoyal.current === royal.id) return;
    soundedRoyal.current = royal.id;
    if (settings.sound) playRoyalCue(royal);
  }, [royal, settings.sound]);
  useEffect(() => {
    const syncVisibility = () => cabinet.setPageVisible(!document.hidden);
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => document.removeEventListener('visibilitychange', syncVisibility);
  }, []);
  const readableResult = (view === 'game' || online) && liveAction?.id === snap.resultRead?.cueId && snap.pageVisible
    && reviewing === null && !modal && !activePromotion && !concealingResult && !waitingForBloodlust
    && !promotionStage && !snap.royalPending && !royal;
  useEffect(() => {
    const read = snap.resultRead;
    if (!read) return;
    if (!readableResult) {
      cabinet.deferResultReading(read.id);
      return;
    }
    let secondFrame = 0;
    // The first frame precedes a paint; acknowledge on the following frame,
    // after React has committed the actual result. Hidden tabs cannot unlock it.
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => cabinet.acknowledgeResult(read.id));
    });
    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
    };
  }, [snap.resultRead, readableResult]);

  const onFailure = useCallback(() => { setGraphicsFailed(true); }, []);
  const close = () => { if (modal?.kind === 'online') cabinet.cancelOnlineEntry(); setModal(null); };

  function skipRoyal() {
    if (snap.royalCue) {
      stopSceneAudio();
      cabinet.finishRoyal();
    }
  }

  function changeSettings(fields: Partial<Settings>) {
    if (fields.volume !== undefined) setAudioVolume(fields.volume);
    if (fields.sound === true) void unlockAudio();
    if (fields.sound === false) muteAudio();
    if (fields.board !== undefined || fields.reduce !== undefined) skipRoyal();
    if (fields.board === '3d') setGraphicsFailed(false);
    setSettings(current => ({ ...current, ...fields }));
  }

  function openSetup(hotseat = false, choice = true) {
    skipRoyal();
    setModal({ kind: 'setup', hotseat, choice });
  }

  function perform(command: Command) {
    if (settings.sound) void unlockAudio();
    void cabinet.command(command);
  }

  function enter(move: Move) {
    if (!canInput || lesson?.controls?.promotion) return;
    if ((lesson ? guidance : moves).some(choice => choice.type === 'move' && choice.from === move.from && choice.to === move.to && choice.promotion)) {
      if (lesson) void cabinet.studyChoice({ promotion: move });
      else setPromotion({ key: snap.motionKey, move });
    } else {
      perform(move);
    }
  }

  function clearSelection() {
    if (lesson?.controls?.promotion || lesson?.controls?.detail) { void cabinet.back(); return; }
    if (lesson) cabinet.chooseLesson({ selected: null });
    else setSelection({ key: snap.motionKey, id: null, clearedAt: currentAction?.id });
  }

  function useSquare(square: Square) {
    if (!session || snap.busy || animating || snap.teachingReturning || beat || lesson?.controls?.promotion) return;
    const occupant = pieceAt(position, square);
    if (lesson && step?.kind === 'inspect' && step.square === square && !inspected && occupant) {
      void cabinet.studyChoice({ selected: occupant.id, inspected: true });
      return;
    }
    if (selected?.square === square && (!lesson || lesson.controls?.selected === selected.id)) {
      clearSelection();
      cabinet.dismissError();
      return;
    }
    const directedMove = guidance.some(choice => choice.type === 'move' && choice.from === selected?.square && choice.to === square);
    const availableMove = moves.some(choice => choice.type === 'move' && choice.from === selected?.square && choice.to === square);
    if (canInput && selected?.side === actor && selected.square !== square &&
      (!occupant || occupant.side !== actor || directedMove || availableMove)) {
      enter({ type: 'move', from: selected.square, to: square });
      return;
    }
    if (lesson && occupant) cabinet.chooseLesson({ selected: occupant.id });
    else if (occupant) setSelection({ key: snap.motionKey, id: occupant.id });
    else clearSelection();
    cabinet.dismissError();
  }

  const marks: SceneMark[] = [];
  const influence = tutorialFocus ? pieceAt(boardPosition, tutorialFocus.square) : displayedPiece;
  if (influence?.type === 'bishop' || influence?.type === 'king') {
    for (const square of SQUARES) {
      if (adjacent(influence.square, square)) marks.push({ square, kind: 'influence' });
    }
  }
  if (lastMove && reviewing === null) marks.push({ square: lastMove.from, kind: 'last' }, { square: lastMove.to, kind: 'last' });
  const king = kingThreat && position.pieces.find(piece => piece.type === 'king' && piece.side === actor);
  if (king && showThreat) marks.push({ square: king.square, kind: 'check' });
  if (displayedPiece) {
    marks.push({ square: displayedPiece.square, kind: 'selected' });
    if (canInput && selected?.side === actor) {
      const seen = new Set<Square>();
      for (const choice of shownMoves) {
        if (choice.type !== 'move' || choice.from !== selected.square || seen.has(choice.to)) continue;
        const target = pieceAt(position, choice.to);
        const enPassant = selected.type === 'pawn' && choice.from[0] !== choice.to[0];
        marks.push({ square: choice.to, kind: target?.side === actor ? 'friendly' : target || enPassant ? 'capture' : 'move' });
        seen.add(choice.to);
      }
    }
  }
  if (response?.type === 'move' && !animating) {
    marks.push({ square: response.from, kind: 'lesson' }, { square: response.to, kind: 'lesson' });
  }
  if (step?.kind === 'inspect') marks.push({ square: step.square, kind: 'lesson' });
  if (tutorialFocus && !marks.some(mark => mark.square === tutorialFocus.square && mark.kind === 'lesson')) {
    marks.push({ square: tutorialFocus.square, kind: 'lesson' });
  }
  if (step && (step.kind === 'illegal' || (step.kind === 'move' && step.moves !== 'open'))) {
    const spotlight = new Set<string>();
    for (const move of guidance) {
      if (move.type === 'move') { spotlight.add(move.from); spotlight.add(move.to); }
    }
    for (const square of spotlight) marks.push({ square, kind: 'lesson' });
  }

  function resumeGame(id: string) {
    void cabinet.resumeGame(id).then(ok => { if (ok) { close(); setFlip(false); } });
  }

  function download() {
    if (!session || lesson) return;
    const exported = session instanceof OnlineGame ? exportOnlineGame(session) : exportMatch(session);
    const url = URL.createObjectURL(new Blob([exported], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `remorse-${session.record.id.slice(0, 8)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const attempt = lesson?.controls?.attempt;
  const error = snap.error ?? (attempt ? commandRejection(position, attempt) ?? 'tutorialChoice' : null);
  const notice = !online && error && !snap.storageProblem && <PanelNotice onClose={cabinet.dismissError} label={t('nav.close')}>
    {error === 'tutorialChoice' && step?.id === 'open-with-e4' ? t('tutorial.tryCentre')
      : error === 'tutorialChoice' && step?.kind === 'move' && step.moves === 'open' ? t('tutorial.tryQuiet')
      : t(`error.${error}`)}
  </PanelNotice>;
  const storageNotice = !online && (snap.storageProblem || (snap.ready && !snap.durable)) && <div className="notice"
    role={snap.storageProblem ? 'alert' : 'status'} data-testid="storage-recovery">
    <div>
      <p>{t(snap.storageProblem ? `error.${snap.storageProblem}` : 'storage.memory')}</p>
      <div className="recovery-actions">
        <button type="button" className="button compact" data-testid="retry-storage" disabled={snap.busy || !snap.ready}
          onClick={() => { void cabinet.retryStorage(); }}>{t(snap.ready ? 'storage.retry' : 'storage.opening')}</button>
      </div>
    </div>
  </div>;
  const mode = config?.mode;
  const lessonNav = lesson && <LessonNav game="remorse" ru={settings.locale === 'ru'}
    back={lesson.past?.length ? () => { void cabinet.back(); } : undefined}
    restartText={t('tutorial.restartCourse')} restart={() => { void cabinet.learn(true); }}
    leave={() => { void cabinet.home(); }} />;

  return <>
    <header className={lesson ? "masthead teaching" : "masthead"} {...(lesson ? lessonTaps : {})}>
      <div className="top-bar">
        <button className="brand" type="button" aria-label={view === 'home' ? 'REMORSE' : t('nav.menu')}
          onClick={() => { if (lesson) setModal({ kind: 'exit' }); else void cabinet.home(); }}>
          <Seal /><span>REMORSE</span>
        </button>
        {lesson ? lessonNav
          : <span className="mode-indicator">{mode === 'online' ? nt('mode') : mode && t(`setup.${mode}`)}</span>}
        <div className="top-actions">
          <LanguagePicker t={t} locale={settings.locale} onLocale={locale => changeSettings({ locale })} />
          <span className="nav-separator" />
          <button type="button" className="icon-button sound-toggle" data-testid="sound-toggle" aria-pressed={settings.sound}
            title={t(settings.sound ? 'settings.mute' : 'settings.unmute')} aria-label={t(settings.sound ? 'settings.mute' : 'settings.unmute')}
            onClick={() => changeSettings({ sound: !settings.sound })}><Icon name={settings.sound ? 'sound' : 'muted'} /></button>
          <button type="button" className="icon-button rules-button" title={t('nav.rules')} aria-label={t('nav.rules')} onClick={() => setModal({ kind: 'rules' })}>
            <Icon name="book" />
          </button>
          <button type="button" className="icon-button profile-button" title={t('nav.profile')} aria-label={t('nav.profile')} onClick={() => setModal({ kind: 'profile' })}>
            <Icon name="profile" />
          </button>
          <button type="button" className="icon-button" data-testid="settings" title={t('nav.settings')} aria-label={t('nav.settings')}
            onClick={() => setModal({ kind: 'settings' })}><Icon name="settings" /></button>
        </div>
      </div>
    </header>

    <main className={`playfield view-${view}${online ? ' view-game' : ''}`} data-testid="playfield" data-view={view} data-mode={mode ?? 'preview'}
      data-tutorial-mode={tutorialMode}
      data-tutorial-focus={tutorialFocus ? 'true' : 'false'}
      data-tutorial-hud={teachingHud}
      data-teaching-returning={snap.teachingReturning}
      data-promotion-stage={promotionStage ?? 'none'} data-promotion-kind={promotionStage ? plannedPromotion?.event.promotion : undefined}
      data-dice={showRoll && holdingPromotion ? 'settled' : showRoll && snap.animating ? snap.rollPhase : 'none'}
      data-awaiting-reaction={awaitingReaction}
      data-active-side={actor} data-turn={position.turnSerial} data-phase={position.phase}
      data-revision={session?.record.revision ?? 0} data-game-id={session?.record.id ?? 'preview'}
      data-storage-problem={snap.storageProblem ?? 'none'}
      data-royal={royal?.kind ?? (snap.royalPending ? 'pending' : 'none')} data-royal-side={royal?.side}
      data-royal-square={royal?.square} data-royal-reduced={royal?.reduced}
      data-busy={snap.busy} data-animating={animating} data-thinking={snap.thinking}>
      <div className="table-column" data-testid="board">
        <PlayerRow t={t} locale={settings.locale} side={farSide} config={config} active={Boolean(active || promotionStage) && displayedActor === farSide}
          teachingFocus={farSide === teachingHudSide ? teachingHud : undefined}
          previousAdvantage={farSide === teachingHudSide && beforeCapture !== undefined ? (farSide === 'white' ? beforeCapture : -beforeCapture) : undefined}
          captures={captures} advantage={farSide === 'white' ? balance : -balance} rating={snap.profile.rating}
          onCaptures={side => setModal({ kind: 'capture', side })} />
        <Board t={t} state={boardPosition} marks={marks} events={boardEvents} flipped={reversed}
          lesson={!!lesson} flat={flat} reducedMotion={reduced} low={low} limitDensity={settings.quality === 'low'}
          canMove={canInput && !activePromotion}
          focus={tutorialFocus}
          royal={royal ?? undefined}
          defeatedKing={defeatedKing}
          promotion={formation}
          promotionContact={promotionStage === 'contact' && live && plannedPromotion
            ? { events: plannedPromotion.contactEvents, startedAt: live.startedAt } : undefined}
          motionKey={`${snap.motionKey}/${reviewing ?? 'live'}`} onSquare={useSquare}
          onDragSquare={(from, to) => enter({ type: 'move', from, to })} onFailure={onFailure}
          onClear={clearSelection} />
        <PlayerRow t={t} locale={settings.locale} side={nearSide} config={config} active={Boolean(active || promotionStage) && displayedActor === nearSide}
          teachingFocus={nearSide === teachingHudSide ? teachingHud : undefined}
          previousAdvantage={nearSide === teachingHudSide && beforeCapture !== undefined ? (nearSide === 'white' ? beforeCapture : -beforeCapture) : undefined}
          captures={captures} advantage={nearSide === 'white' ? balance : -balance} rating={snap.profile.rating}
          onCaptures={side => setModal({ kind: 'capture', side })} />
        <div className="board-toolbar">
          <div className="segmented small-segment" aria-label={t('settings.view')} role="group">
            <button type="button" aria-pressed={!flat} data-testid="marble-mode" onClick={() => changeSettings({ board: '3d' })}>3D</button>
            <button type="button" aria-pressed={flat} data-testid="flat-mode" onClick={() => changeSettings({ board: '2d' })}>2D</button>
          </div>
          <button type="button" className="icon-button" data-testid="flip" title={t('settings.flip')}
            aria-label={t('settings.flip')} onClick={() => {
              skipRoyal();
              if (lesson) cabinet.chooseLesson({ flipped: !lesson.controls?.flipped });
              else setFlip(value => !value);
            }}><Icon name="flip" /></button>
          {!flat && <ChessCameraControl ru={settings.locale === "ru"} onChoose={skipRoyal} />}
        </div>
      </div>

      <aside ref={lessonPanel} className="game-aside" data-testid="game-aside">
        {graphicsFailed && <div className="notice" role="status" data-testid="fallback">
          <span>{t('settings.fallback')}</span><button type="button" className="text-button" onClick={() => changeSettings({ board: '3d' })}>{t('settings.retry3D')}</button>
        </div>}
        {view === 'home' ? <section className="home-panel">
          <div className="home-intro">
            <h1>{t('home.title')}</h1><p className="home-introduction" data-testid="home-introduction">{t('home.shortPrompt')}</p>
          </div>
          {notice}
          {storageNotice}
          {snap.ready ? <div className="play-options">
            {homeContinue && <button type="button" className="button primary mode-button" disabled={Boolean(snap.storageProblem)} onClick={() => resumeGame(homeContinue.id)} data-testid={pending ? 'home-resume-rated' : 'home-resume'}>
              <Icon name="history" /><span>{t('home.continue')}</span><Icon name="right" />
            </button>}
            <button type="button" className={`button ${homeContinue ? '' : 'primary'} mode-button`} data-testid="mode-ai" onClick={() => openSetup()}>
              <Icon name="helmet" /><span>{t('home.new')}</span><Icon name="right" />
            </button>
            <TutorialEntry game="remorse" language={settings.locale} type="button" className="button mode-button" data-testid="mode-learn" disabled={!snap.durable} resume={!!learning} onStart={() => { void cabinet.learn(); setFlip(false); }}>
              <Icon name="bookOpen" /><span>{t('home.tutorial')}</span><Icon name="right" />
            </TutorialEntry>
            <button type="button" className="button mode-button" data-testid="home-rules" onClick={() => setModal({ kind: 'rules' })}>
              <Icon name="bookOpen" /><span>{t('home.readRules')}</span><Icon name="right" />
            </button>
            <button type="button" className="button mode-button" data-testid="mode-friend" onClick={() => setModal({ kind: 'friends' })}>
              <Icon name="local" /><span>{t('home.friend')}</span><Icon name="right" />
            </button>
          </div> : <p role="status">{t('storage.opening')}</p>}
          <div className="home-footer">
            <ChessCollectionLink lang={settings.locale} />
            <button type="button" className="text-button" data-testid="saved-games" onClick={() => setModal({ kind: 'saves' })}><Icon name="folder" />{t('home.saved')}</button>
            <button type="button" className="text-button" onClick={() => setModal({ kind: 'profile' })}>{t('nav.profile')}</button>
            {learning && !learning.complete && <button type="button" className="text-button" disabled={!snap.durable} onClick={() => setModal({ kind: 'restart-all' })}>
              {t('tutorial.restartAll')}
            </button>}
          </div>
        </section> : session && <>
          {notice}
          {storageNotice}
          {online && snap.onlineRoom && <OnlinePanel t={t} locale={settings.locale} room={snap.onlineRoom}
            transport={snap.onlineTransport} invite={snap.onlineInvite} error={snap.onlineError} working={snap.onlineWorking} queued={snap.onlineQueued}
            showResult={Boolean(position.outcome && readyForResult && (!royal || snap.royalResolved))}
            onCommand={cabinet.onlineCommand} onInvite={() => { void cabinet.newInvite(); }} onReconnect={cabinet.reconnectOnline} onDismissError={cabinet.dismissOnlineError} />}
          <div className="decision-row" hidden={Boolean((lesson && beat) || (online &&
            (snap.onlineRoom?.status === 'waiting' || snap.onlineRoom?.status === 'expired') && !position.outcome))}>
          {session.state.outcome && readyForResult && (royal?.kind !== 'mate' || snap.royalResolved) ? <Result t={t} locale={settings.locale} session={session}
            entry={snap.ledger.find(entry => entry.matchId === session.record.id)} onNew={online ? undefined : () => openSetup(mode === 'hotseat')} />
            : royal?.kind === 'mate' ? <div className="finale-controls">
              <button type="button" className="text-button" onClick={skipRoyal} data-testid="skip-royal">{t('game.skipFinale')}</button>
            </div> : <div className="turn-panel" data-testid="turn-panel">
              <div className="turn-heading" role="status"><span className={`mini-stamp ${displayedActor}`} aria-hidden="true" />
                <strong>{promotionStage === 'formation' && plannedPromotion
                  ? t('game.forming', { piece: t(`piece.${plannedPromotion.event.promotion}`) })
                  : online && !rollPending && !awaitingReaction && !boosted
                    ? nt(snap.onlineTransport?.pending ? 'sending' : snap.onlineQueued ? 'catchingUp' : humanActing ? 'yourTurn' : 'opponentTurn')
                  : t(!snap.ready ? 'storage.opening' : snap.storageProblem ? 'storage.paused' : snap.busy ? 'storage.saving' : rollPending ? 'die.rolling' : awaitingReaction ? 'die.awaitingReaction' : snap.thinking ? 'game.thinking' : step?.kind === 'script' ? 'game.script' : lesson && !teachingMove ?
                  step?.kind === 'inspect' ? 'tutorial.selectCue' : lesson.complete ? 'tutorial.finish' : !step ? 'tutorial.positionDone' : 'tutorial.readCue' : boosted ? 'game.bonus' :
                  config?.mode === 'practice' || config?.mode === 'rated' ? humanActing ? 'game.yourTurn' : 'game.thinking' :
                    actor === 'white' ? 'game.turn' : 'game.turnBlack')}</strong>
                {bloodlustResult && bloodlustResult.type === 'affliction' && <span className="bloodlust-status" data-testid="bloodlust-result">
                  {t('log.bloodlust', { square: bloodlustResult.piece.square })}</span>}
                {showThreat && <span className="check-label">{t('game.check')}</span>}</div>
              {!promotionStage && boosted && (lesson || humanActing) && teachingMove && (!lesson || mayEnd) && <div className="bonus-action">
                <button type="button" className="button primary compact" disabled={!canInput || !mayEnd} data-testid="end-turn"
                  onClick={() => perform({ type: 'endTurn' })}>{t('game.endTurn')}</button>
                {!lesson && <p>{t(mayEnd ? 'game.bonusHelp' : 'game.bonusRequired')}</p>}
              </div>}
              {!lesson && !boosted && canInput && canClaimRepetition(position) && <button type="button" className="button" data-testid="claim-draw"
                onClick={() => perform({ type: 'claimRepetitionDraw' })}>{t('game.claim')}</button>}
              {snap.searchFailed && <div className="recovery-actions">
                <button type="button" className="button" data-testid="retry-worker" onClick={cabinet.retrySearch}>{t('settings.retryEngine')}</button>
                {mode === 'rated' && <button type="button" className="text-button" onClick={() => setModal({ kind: 'technical' })}>{t('settings.abort')}</button>}
              </div>}
            </div>}
            {!lesson && <RollDock t={t} session={session} rollId={showRoll ? snap.rollId : null}
              reduced={snap.rollReduced} low={low} pending={rollPending} awaitingReaction={awaitingReaction}
              active={Boolean(showRoll && snap.animating && snap.rollPhase !== 'idle')}
              reserve={false} startedAt={snap.rollStartedAt ?? undefined} />}
          </div>
          {lesson && <LessonPanel t={t} locale={settings.locale} learning={lesson} guide={guidance} blocked={!snap.ready || Boolean(snap.storageProblem) || snap.busy || snap.animating || snap.teachingReturning}
            rolling={rollPending} awaitingReaction={awaitingReaction}
            promotionPending={Boolean(promotionStage && !holdingPromotion)}
            forming={promotionStage === 'formation' ? plannedPromotion?.event.promotion : undefined}
            dice={<RollDock t={t} session={session} rollId={showRoll && (!beat?.diceLegend || awaitingReaction) && !lesson.complete ? snap.rollId : null}
              reduced={snap.rollReduced} low={low} pending={rollPending} awaitingReaction={awaitingReaction}
              active={Boolean(showRoll && (snap.animating || holdingPromotion) && snap.rollPhase !== 'idle')}
              reserve={Boolean(step && 'roll' in step && step.roll)}
              startedAt={snap.rollStartedAt ?? undefined} />}
            promotionChoices={activePromotion && <PromotionOptions t={t} side={actor} allowed={allowedPromotions}
              onPick={piece => perform({ ...activePromotion, promotion: piece })} onClose={() => { void cabinet.back(); }} />}
            inspected={inspected}
            onAdvance={() => {
              if (lesson.controls?.example) void cabinet.back();
              else if (!beat && step?.kind === 'inspect') void cabinet.inspect(step.square);
              else void cabinet.advance();
            }}
            onCompare={face => { void cabinet.compare(face); }} response={response}
            onHandoff={() => void cabinet.handoff()} onNew={() => openSetup()}
            onRepeat={() => {
              if (lesson.controls?.detail) void cabinet.back();
              else void cabinet.studyChoice({ detail: true });
            }}
            onRestart={() => setModal({ kind: 'restart' })} />}
          {!lesson && !awaitingReaction && royal?.kind !== 'mate' && (selected || mobileDetails) && <Inspector t={t} locale={settings.locale}
            piece={displayedPiece} state={boardPosition} compact={!mobileDetails} />}
          <div className={`secondary-panel ${mobileDetails && !awaitingReaction ? '' : 'collapsed'}`}>
            {lesson && <Inspector t={t} locale={settings.locale} piece={displayedPiece} state={boardPosition} />}
            <History t={t} session={session} latest={promotionStage || concealingResult || waitingForBloodlust ? boardEvents : latest}
              review={reviewing} concealLatest={concealingResult || waitingForBloodlust}
              onReview={cursor => setReview(cursor === null ? null : { key: snap.motionKey, cursor })} />
          </div>
          <div className="side-actions">
            {mode !== 'rated' && !lesson && session instanceof GameSession && <>
              <button type="button" className="icon-button" data-testid="undo" aria-label={t('game.undo')} title={t('game.undo')}
                onClick={() => void cabinet.edit('undo')} disabled={!snap.ready || Boolean(snap.storageProblem) || session.undoTarget() === null || snap.busy || reviewing !== null}><Icon name="undo" /></button>
              <button type="button" className="icon-button" data-testid="redo" aria-label={t('game.redo')} title={t('game.redo')}
                onClick={() => void cabinet.edit('redo')} disabled={!snap.ready || Boolean(snap.storageProblem) || !session.record.redo.length || snap.busy || reviewing !== null}><Icon name="redo" /></button>
            </>}
            {!lesson && !session.state.outcome && (!online || snap.onlineRoom?.status === 'playing') && <button type="button" className="text-button" data-testid="resign"
              disabled={online && (snap.onlineTransport?.status !== 'connected' || snap.onlineTransport.pending)}
              onClick={() => setModal({ kind: 'resign' })}>{t('game.resign')}</button>}
            {!lesson && mode === 'hotseat' && !session.state.outcome && <button type="button" className="text-button"
              onClick={() => setModal({ kind: 'draw' })}>{t('game.drawOffer')}</button>}
            <button type="button" className="text-button" data-testid="leave-game"
              onClick={() => { if (lesson) setModal({ kind: 'exit' }); else void cabinet.home(); }}>{t(lesson ? 'tutorial.leaveOrPlay' : 'nav.menu')}</button>
            <button type="button" className="text-button toggle-sheet" aria-expanded={mobileDetails}
              onClick={() => setMobileDetails(value => !value)}>{t('game.details')}<Icon name="info" /></button>
          </div>
        </>}
      </aside>
    </main>

    {modal?.kind === 'setup' && <SetupDialog t={t} hotseat={modal.hotseat} pending={pending} durable={snap.durable} busy={!snap.ready || snap.busy}
      onClose={close} onResume={resumeGame} onStart={config => { void cabinet.startGame(config).then(ok => { if (ok) { close(); setFlip(false); } }); }}
      onRelease={id => { void cabinet.closeRated(id); }} onMode={modal.choice ? hotseat => setModal({ ...modal, hotseat }) : undefined} />}
    {modal?.kind === 'friends' && <Dialog title={t('home.friend')} closeLabel={t('nav.close')} onClose={close}>
      <div className="play-options">
        <button type="button" className="button" data-testid="mode-hotseat" onClick={() => openSetup(true, false)}>{t('home.sameDevice')}</button>
        <button type="button" className="button" data-testid="mode-online" onClick={() => { cabinet.dismissOnlineError(); setModal({ kind: 'online' }); }}>{t('home.online')}</button>
      </div>
    </Dialog>}
    {modal?.kind === 'online' && <OnlineSetup t={t} locale={settings.locale} invitation={modal.invitation} previousRoom={lastRoom()}
      busy={!snap.ready || snap.onlineWorking} error={snap.onlineError ?? (modal.invalidLink ? 'inviteInvalid' : null)} onClose={close}
      onCreate={(name, side) => { void cabinet.createRoom(name, side).then(ok => { if (ok) { close(); setFlip(false); } }); }}
      onJoin={(roomId, invite, name) => { void cabinet.joinRoom(roomId, invite, name).then(ok => { if (ok) { close(); setFlip(false); } }); }}
      onResume={roomId => { void cabinet.resumeRoom(roomId).then(ok => { if (ok) { close(); setFlip(false); } }); }} />}
    {modal?.kind === 'rules' && <RulesDialog t={t} locale={settings.locale} onClose={close} />}
    {modal?.kind === 'profile' && <ProfileDialog t={t} locale={settings.locale} profile={snap.profile} ledger={snap.ledger} onClose={close} />}
    {modal?.kind === 'saves' && <SavesDialog t={t} locale={settings.locale} matches={snap.matches} busy={!snap.ready || Boolean(snap.storageProblem) || snap.busy} onClose={close} onOpen={resumeGame} />}
    {modal?.kind === 'capture' && <CaptureDialog t={t} locale={settings.locale} captures={captures} side={modal.side} onClose={close} />}
    {modal?.kind === 'settings' && <SettingsDialog t={t} settings={settings} onCameraChange={skipRoyal} onClose={close} onChange={changeSettings}
      exportFile={session && !lesson ? download : undefined} importFile={file => { close(); void cabinet.loadFile(file); }}
      level={config?.level ?? undefined} changeLevel={mode === 'practice' && canInput && !boosted ? level => { void cabinet.edit(level); } : undefined} />}
    {modal?.kind === 'exit' && lesson && <Dialog title={t('tutorial.exit')} closeLabel={t('nav.close')} onClose={close}>
      <p>{t(canLeaveForPractice ? 'tutorial.exitDetail' : 'tutorial.exitSaved')}</p>
      <div className="dialog-actions">
        <button type="button" className="button" onClick={() => { close(); void cabinet.home(); }}>{t('nav.menu')}</button>
        {canLeaveForPractice && <button type="button" className="button primary" onClick={() => { close(); void cabinet.handoff(); }}>{t('tutorial.continue')}</button>}
      </div>
    </Dialog>}
    {modal && ['resign', 'draw', 'restart', 'restart-all', 'technical'].includes(modal.kind) && <Dialog
      title={t(modal.kind === 'resign' ? 'game.resign' : modal.kind === 'draw' ? 'game.drawOffer' : modal.kind === 'restart' ? 'tutorial.restart' : modal.kind === 'restart-all' ? 'tutorial.restartAll' : 'settings.abort')}
      closeLabel={t('nav.close')} onClose={close}>
      <p>{t(modal.kind === 'resign' ? 'game.resignConfirm' : modal.kind === 'draw' ? 'game.drawConfirm' :
        modal.kind === 'restart' ? 'tutorial.restartConfirm' : modal.kind === 'restart-all' ? 'tutorial.restartAllConfirm' : 'settings.abortConfirm')}</p>
      <div className="dialog-actions"><button type="button" className="button" onClick={close}>{t('nav.cancel')}</button>
        <button type="button" className={`button ${modal.kind === 'resign' ? 'danger' : 'primary'}`} data-testid="confirm-action"
          onClick={() => {
            close();
            if (modal.kind === 'restart') void cabinet.restartLesson();
            else if (modal.kind === 'restart-all') { void cabinet.learn(true); setFlip(false); }
            else if (modal.kind === 'technical' && session) void cabinet.closeRated(session.record.id, true);
            else if (modal.kind === 'resign' || modal.kind === 'draw') perform({ type: modal.kind === 'resign' ? 'resign' : 'agreeDraw' });
          }}>{t('nav.confirm')}</button>
      </div>
    </Dialog>}
    {activePromotion && !lesson && !modal && <PromotionDialog t={t} side={actor} locale={settings.locale} onLocale={locale => changeSettings({ locale })}
      onClose={() => setPromotion(null)}
      onPick={piece => { setPromotion(null); perform({ ...activePromotion, promotion: piece }); }} />}
  </>;
}
