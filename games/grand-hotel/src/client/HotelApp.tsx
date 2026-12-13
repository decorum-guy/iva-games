import { Component, useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { GAMES, HOTEL_RULES, STANDARD_PLAYLIST, gameDefinition } from '../catalog';
import { applyHotelAction, createHotelState, getHotelView, setHotelInput } from '../engine';
import { COLORS, neutralInput } from '../game-utils';
import { CINEMA_GESTURES, CINEMA_PROPS } from '../games/cognitive';
import type { CinemaClip, RhythmNote } from '../games/cognitive';
import { CHANDELIER_HAND_HEIGHT } from '../games/physical';
import type {
  GameAction,
  GameId,
  HotelInput,
  HotelSettings,
  HotelState,
  HotelView,
  Locale,
} from '../types';
import { HotelConnection } from './connection';
import type { HotelConnectionStatus } from './connection';
import { HotelScene } from './scene';
import { HotelAudio } from './audio';
import { advancePractice, PracticeClock } from './practice-clock';
import { HotelSettingsFields } from './HotelSettings';
import './hotel.css';
export { HotelSettingsFields } from './HotelSettings';

const SAVE = 'iva-grand-hotel:practice:v1',
  PREFS = 'iva-grand-hotel:preferences:v1';
const YOU = 'practice-you';
const BOT_NAMES = [
  ['Портье', 'The Concierge'],
  ['Мадам Вельвет', 'Madame Velvet'],
  ['Мистер Латунь', 'Mr Brass'],
  ['Госпожа Тень', 'Lady Shadow'],
  ['Гость № 6', 'Guest No. 6'],
];
function guestName(view: HotelView, id: string, locale: Locale): string {
  const participant = view.roster.find((p) => p.participantId === id);
  if (id === view.you) return locale === 'ru' ? 'Вы' : 'You';
  if (view.you === YOU && participant?.controller.kind === 'bot') {
    const name = BOT_NAMES[participant.seatIndex - 1];
    if (name) return name[locale === 'ru' ? 0 : 1];
  }
  return participant?.displayName || '';
}
function scenePresentation(view: HotelView, locale: Locale): HotelView {
  if (view.you !== YOU) return view;
  return {
    ...view,
    arena: { ...view.arena, players: view.arena.players.map((player) => ({ ...player, name: guestName(view, player.id, locale) })) },
  };
}
function createPractice(settings: HotelSettings, bots: number): HotelState {
  return createHotelState({
    seed: crypto.getRandomValues(new Uint32Array(1))[0],
    settings,
    participants: [
      {
        participantId: YOU,
        playerId: 'local',
        displayName: 'Вы',
        seatIndex: 0,
        controller: { kind: 'human', playerId: 'local' },
      },
      ...Array.from({ length: bots }, (_, i) => ({
        participantId: `bot-${i}`,
        playerId: null,
        displayName: BOT_NAMES[i][0],
        seatIndex: i + 1,
        controller: {
          kind: 'bot' as const,
          botProfileId: 'hotel-guest',
          botVersion: HOTEL_RULES,
          difficulty: 'normal' as const,
        },
      })),
    ],
  });
}
function previewView(): HotelView {
  const s = createPractice(
    { mode: 'custom', playlist: [{ gameId: 'prompter', rounds: 1 }], shuffle: false },
    3,
  );
  s.phase = 'playing';
  return getHotelView(s, YOU);
}
const word = (lang: Locale, ru: string, en: string) => (lang === 'ru' ? ru : en);
const asNum = (v: unknown, d = 0) => (typeof v === 'number' ? v : d);
const asText = (v: unknown) => (typeof v === 'string' ? v : '');
function readPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PREFS) || '{}') as {
      muted?: boolean;
      volume?: number;
      quality?: 'low' | 'high';
      reduced?: boolean;
      locale?: Locale;
    };
  } catch {
    return {};
  }
}
const PROP_NAMES: Record<string, [string, string]> = {
  umbrella: ['Зонт', 'Umbrella'],
  fish: ['Рыба', 'Fish'],
  hat: ['Шляпа', 'Hat'],
  cake: ['Торт', 'Cake'],
  flower: ['Цветок', 'Flower'],
  clock: ['Часы', 'Clock'],
  chair: ['Стул', 'Chair'],
  suitcase: ['Чемодан', 'Suitcase'],
  cup: ['Чашка', 'Cup'],
  plate: ['Тарелка', 'Plate'],
  teapot: ['Чайник', 'Teapot'],
  vase: ['Ваза', 'Vase'],
  gramophone: ['Граммофон', 'Gramophone'],
  mask: ['Маска', 'Mask'],
  candle: ['Свеча', 'Candle'],
  portrait: ['Портрет', 'Portrait'],
};
// The answer buttons refer to the positions the player memorized. A changed
// object's new kind must not rename its button or duplicate another label.
const SECOND_TAKE_ORIGINAL_KINDS = [
  'vase', 'gramophone', 'suitcase', 'mask', 'candle',
  'teapot', 'portrait', 'clock', 'chair', 'umbrella',
];
const GESTURE_NAMES: Record<string, [string, string]> = {
  walk: ['Идти', 'Walk'],
  run: ['Бежать', 'Run'],
  jump: ['Прыгать', 'Jump'],
  fall: ['Упасть', 'Fall'],
  fish: ['Ловить рыбу', 'Fish'],
  dance: ['Танцевать', 'Dance'],
  hide: ['Прятать', 'Hide'],
  give: ['Дарить', 'Give'],
  sleep: ['Спать', 'Sleep'],
  shiver: ['Дрожать', 'Shiver'],
  eat: ['Есть', 'Eat'],
  bow: ['Поклон', 'Bow'],
  forward: ['Шаг', 'Step'],
  left: ['Повернуть налево', 'Turn left'],
  right: ['Повернуть направо', 'Turn right'],
  wait: ['Пауза', 'Wait'],
};
const label = (names: Record<string, [string, string]>, v: string, l: Locale) =>
  names[v]?.[l === 'ru' ? 0 : 1] || v;

/** Original linework shares the hotel's brass-and-ink visual language. */
function HotelIcon({ name }: { name: GameId | 'sound' | 'muted' | 'settings' | 'close' }) {
  const paths: Record<GameId | 'sound' | 'muted' | 'settings' | 'close', ReactNode> = {
    'second-take': <><path d="M4 6h16v13H4zM8 3h8M8 10h8M8 14h4" /><path d="m16 13 2 2-2 2" /></>,
    ricochet: <><path d="m4 18 6-7 5 3 5-9M15 5h5v5M4 5v8" /><circle cx="4" cy="18" r="2" /></>,
    'full-house': <><path d="M3 19h18M5 19V8h14v11M3 8l9-5 9 5M8 11v5M12 11v5M16 11v5" /></>,
    chandeliers: <><path d="M12 3v9M5 8v4c0 5 14 5 14 0V8M8 11v3M16 11v3M12 17v4" /><path d="M4 5h2M18 5h2M11 20h2" /></>,
    lift: <><path d="M5 3h14v18H5zM8 9l4-4 4 4M8 15l4 4 4-4M5 12h14" /></>,
    prompter: <><path d="M4 18h16v3H4zM8 18V9M16 18V5" /><circle cx="8" cy="6" r="3" /><circle cx="16" cy="4" r="2" /></>,
    waltz: <><path d="M8 17V6l11-3v12M8 10l11-3" /><ellipse cx="5" cy="18" rx="3" ry="2" /><ellipse cx="16" cy="16" rx="3" ry="2" /></>,
    shadows: <><circle cx="5" cy="6" r="2" /><path d="m8 7 12 3v11L8 7ZM11 8v9M8 21h13" /></>,
    billiards: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /><path d="m3 21 5-5M17 3l4 4" /></>,
    ballet: <><circle cx="12" cy="4" r="2" /><path d="m5 10 7-3 7 3M12 7v7m0 0-6 7m6-7 6 7M2 4h3M19 4h3" /></>,
    banquet: <><path d="M6 7h11v7a5 5 0 0 1-10 0L6 7ZM17 8h2a3 3 0 0 1 0 6h-2M3 21h18M9 3v1M14 3v1" /></>,
    'silent-cinema': <><path d="M3 8h18v13H3zM3 8l-1-4 18-3 1 4-18 3M7 3l3 4M14 2l3 4" /><path d="m10 12 5 3-5 3z" /></>,
    sound: <><path d="M4 10h4l5-4v12l-5-4H4zM17 8a6 6 0 0 1 0 8M20 5a10 10 0 0 1 0 14" /></>,
    muted: <><path d="M4 10h4l5-4v12l-5-4H4zM17 9l5 6M22 9l-5 6" /></>,
    settings: <><path d="M5 3v18M12 3v18M19 3v18" /><path d="M2 8h6M9 16h6M16 6h6" strokeWidth="3" /></>,
    close: <path d="m6 6 12 12M18 6 6 18" />,
  };
  return <svg className="hotel-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

class HotelBoundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <main className="hotel-error">
        <h1>Гранд-отель</h1>
        <p>Не удалось открыть сцену. Обновите страницу: сохранённая партия останется на месте.</p>
        <button onClick={() => location.reload()}>Обновить</button>
        <a href="/games">К играм</a>
      </main>
    ) : (
      this.props.children
    );
  }
}
export default function HotelApp(props: { resultActions?: (locale: Locale) => ReactNode; roomId?: string; locale?: Locale; onExit?: () => void }) {
  return (
    <HotelBoundary>
      <Hotel {...props} />
    </HotelBoundary>
  );
}

function Hotel({
  resultActions,
  roomId,
  locale: initialLocale,
  onExit,
}: {
  resultActions?: (locale: Locale) => ReactNode;
  roomId?: string;
  locale?: Locale;
  onExit?: () => void;
}) {
  const [prefs] = useState(readPrefs);
  const [locale, setLocale] = useState<Locale>(initialLocale || prefs.locale || 'ru');
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const t = (ru: string, en: string) => word(locale, ru, en);
  const [view, setView] = useState<HotelView>(previewView);
  const viewRef = useRef(view);
  viewRef.current = view;
  const [screen, setScreen] = useState<'menu' | 'setup' | 'play'>(roomId ? 'play' : 'menu');
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const [settings, setSettings] = useState<HotelSettings>({
    mode: 'standard',
    playlist: structuredClone(STANDARD_PLAYLIST),
    shuffle: false,
  });
  const [bots, setBots] = useState(3);
  const [selected, setSelected] = useState<GameId>('prompter');
  const [dish, setDish] = useState('cup');
  const dishRef = useRef(dish);
  dishRef.current = dish;
  const [muted, setMuted] = useState(prefs.muted ?? false);
  const [volume, setVolume] = useState(prefs.volume ?? 0.35);
  const [quality, setQuality] = useState<'high' | 'low'>(prefs.quality || 'high');
  const [reduced, setReduced] = useState(prefs.reduced ?? false);
  const [options, setOptions] = useState(false);
  const [help, setHelp] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [pendingStart, setPendingStart] = useState<HotelSettings | null>(null);
  const [error, setError] = useState('');
  const [webglError, setWebglError] = useState('');
  const [hasSave, setHasSave] = useState(() => {
    try {
      return !!localStorage.getItem(SAVE);
    } catch {
      return false;
    }
  });
  const [status, setStatus] = useState<HotelConnectionStatus>({ state: 'connecting', pending: 0 });
  const [snapshotRoomId, setSnapshotRoomId] = useState<string | null>(null);
  const sceneReady = !roomId || snapshotRoomId === roomId;
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const canvasRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HotelScene | null>(null);
  const localRef = useRef<HotelState | null>(null);
  const connectionRef = useRef<HotelConnection | null>(null);
  const audioRef = useRef<HotelAudio | null>(null);
  if (!audioRef.current) audioRef.current = new HotelAudio();
  const connectionReadyRef = useRef(!roomId);
  const obscuredRef = useRef(false);
  obscuredRef.current = paused || options || help || confirmExit || !!pendingStart || screen === 'setup';
  const syncPresentationActivity = useCallback(() => {
    const suspended = !connectionReadyRef.current || document.hidden;
    audioRef.current?.setSuspended(suspended);
    // Online time and audio continue behind dialogs, but the covered scene
    // must resume from current events instead of replaying the missed bursts.
    sceneRef.current?.setSuspended(suspended || (!!roomId && obscuredRef.current));
  }, [roomId]);
  const keys = useRef(new Set<string>());
  const pointer = useRef({ x: 0, z: 0, held: false, down: 0 });
  const touch = useRef({ x: 0, z: 0, held: false });
  const actRef = useRef<(a: GameAction) => void>(() => {});
  const activeRef = useRef(false);
  activeRef.current = screen === 'play' && !paused && !options && !help && !confirmExit && !pendingStart;
  const overlayRef = useRef({ options, help, confirmExit, pendingStart, paused, screen });
  overlayRef.current = { options, help, confirmExit, pendingStart, paused, screen };
  // The actual evening stays at the door, including its undisclosed puzzle seed.
  const rehearsal = useRef<HotelState | null>(null);
  const switchTrial = useCallback((state: HotelState) => {
    keys.current.clear();
    pointer.current.held = false;
    touch.current = { x: 0, z: 0, held: false };
    setError('');
    setDish('cup');
    localRef.current = state;
    viewRef.current = getHotelView(state, YOU);
    setView(viewRef.current);
  }, []);
  const endRehearsal = useCallback(() => {
    if (!rehearsal.current) return;
    switchTrial(rehearsal.current);
    rehearsal.current = null;
  }, [switchTrial]);
  const rehearse = () => {
    const evening = localRef.current;
    if (roomId || rehearsal.current || evening?.phase !== 'briefing') return;
    void audioRef.current?.unlock();
    const trial = createPractice({
      mode: 'custom',
      playlist: [{ gameId: evening.arena.gameId, rounds: 1 }],
      shuffle: false,
    }, evening.roster.length - 1);
    applyHotelAction(trial, YOU, { phaseId: trial.phaseId, action: { kind: 'ready' } });
    rehearsal.current = evening;
    switchTrial(trial);
  };
  const act = useCallback(
    (action: GameAction) => {
      void audioRef.current?.unlock();
      const v = viewRef.current;
      if (screenRef.current !== 'play') return;
      if (v.phase === 'playing' && v.arena.gameId !== 'prompter' &&
          v.arena.players.some((player) => player.id === v.you && !player.alive)) return;
      if (connectionRef.current) {
        void connectionRef.current
          .command({ phaseId: v.phaseId, action })
          .catch((e) =>
            setError(
              e.code === 'STALE_PHASE'
                ? word(locale, 'Раунд уже сменился.', 'The round has changed.')
                : word(
                    locale,
                    'Сейчас действие недоступно. Попробуйте ещё раз.',
                    'That action is unavailable now. Try again.',
                  ),
            ),
          );
      } else if (localRef.current) {
        try {
          const state = localRef.current;
          const beforePhase = state.phaseId;
          applyHotelAction(state, v.you, { phaseId: v.phaseId, action });
          if (rehearsal.current && state.phase !== 'playing') return endRehearsal();
          const nextView = getHotelView(state, v.you);
          viewRef.current = nextView;
          setView(nextView);
          if (!rehearsal.current && state.phaseId !== beforePhase) {
            try {
              localStorage.setItem(SAVE, JSON.stringify(state));
            } catch {
              /* Play remains usable if storage is full. */
            }
          }
        } catch {
          setError(
            word(locale, 'Сейчас это действие недоступно.', 'That action is unavailable now.'),
          );
        }
      }
    },
    [locale, endRehearsal],
  );
  actRef.current = act;
  useEffect(() => {
    syncPresentationActivity();
    if (!options && !help && !confirmExit && !pendingStart && !paused && screen !== 'setup') return;
    keys.current.clear();
    pointer.current.held = false;
    touch.current = { x: 0, z: 0, held: false };
    // The transport keeps sending its last input while the UI dialog is open.
    // Release held movement/fire on the authoritative connection as well.
    connectionRef.current?.input(neutralInput(viewRef.current.phaseId));
    const previous = document.activeElement as HTMLElement | null;
    const dialog = Array.from(document.querySelectorAll<HTMLElement>('.hotel-app [role="dialog"]')).at(-1);
    const items = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),[tabindex="0"]',
        ) || [],
      );
    items()[0]?.focus();
    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const all = items(),
        first = all[0],
        last = all.at(-1);
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', trap);
    return () => {
      document.removeEventListener('keydown', trap);
      previous?.focus();
    };
  }, [options, help, confirmExit, pendingStart, paused, screen, syncPresentationActivity]);
  useEffect(() => {
    const old = document.title;
    document.title = word(
      locale,
      'Гранд-отель: До утра · Iva Games',
      'Grand Hotel: Until Morning · Iva Games',
    );
    return () => {
      document.title = old;
    };
  }, [locale]);
  useEffect(() => {
    if (!error) return;
    const h = setTimeout(() => setError(''), 2600);
    return () => clearTimeout(h);
  }, [error]);
  useEffect(() => {
    audioRef.current?.setEnabled(!muted);
    audioRef.current?.setVolume(volume);
    sceneRef.current?.setQuality(quality);
    sceneRef.current?.setReducedMotion(reduced);
    sceneRef.current?.setLocale(locale);
    try {
      localStorage.setItem(PREFS, JSON.stringify({ muted, volume, quality, reduced, locale }));
    } catch {
      /* Preferences are optional on storage-restricted browsers. */
    }
  }, [muted, volume, quality, reduced, locale]);
  useEffect(() => {
    setSnapshotRoomId(null);
    if (!roomId) return;
    const c = new HotelConnection(
      roomId,
      (v) => {
        setView(v);
        viewRef.current = v;
        setSnapshotRoomId(roomId);
      },
      (next) => {
        connectionReadyRef.current = next.state === 'connected';
        syncPresentationActivity();
        setStatus(next);
      },
    );
    connectionRef.current = c;
    return () => {
      c.dispose();
      connectionRef.current = null;
    };
  }, [roomId, syncPresentationActivity]);
  useEffect(() => {
    // Do not compile a demonstration room while the first online snapshot is
    // waiting on the main thread. Create the actual room after it arrives.
    if (!canvasRef.current || !sceneReady) return;
    let scene: HotelScene;
    try {
      scene = new HotelScene(
        canvasRef.current,
        (target, point) => {
          if (!activeRef.current || viewRef.current.phase !== 'playing') return;
          const id = viewRef.current.arena.gameId;
          const a = actRef.current;
          if (id === 'second-take' && target.startsWith('prop-')) a({ kind: 'mark', target });

          if (id === 'full-house')
            a(
              viewRef.current.arena.entities.some(
                (e) => e.id === target && e.kind === 'squad' && e.owner === viewRef.current.you,
              )
                ? { kind: 'select', target }
                : { kind: 'command', x: point.x, z: point.z },
            );
          if (id === 'chandeliers' && target.startsWith('anchor-')) a({ kind: 'grapple', target });
          if (id === 'lift' && target.startsWith('floor-'))
            a({ kind: 'floor', value: Number(target.split('-')[1]) });
          if (id === 'shadows') a({ kind: 'screen', x: point.x, z: point.z });
          if (id === 'banquet')
            a({ kind: 'place', target: dishRef.current, x: point.x, z: point.z });
        },
        { quality, reducedMotion: reduced },
      );
      sceneRef.current = scene;
      scene.setLocale(locale);
      syncPresentationActivity();
    } catch (e) {
      setWebglError(e instanceof Error ? e.message : 'WebGL unavailable');
      return;
    }
    let handle = 0,
      lastFrame = performance.now(),
      renderedPhase = '',
      save = 0;
    const clock = new PracticeClock();
    const visibility = () => {
      clock.reset(performance.now());
      syncPresentationActivity();
    };
    document.addEventListener('visibilitychange', visibility);
    document.addEventListener('freeze', visibility);
    document.addEventListener('resume', visibility);
    window.addEventListener('pagehide', visibility);
    window.addEventListener('pageshow', visibility);
    // The authoritative local clock and HUD must keep working independently
    // of expensive WebGL frames. No rendering is needed underneath a modal.
    const tick = () => {
      const now = performance.now();
      const localActive =
        !!localRef.current &&
        localRef.current.phase !== 'briefing' &&
        localRef.current.phase !== 'finished' &&
        screenRef.current === 'play' &&
        !pausedRef.current &&
        !obscuredRef.current &&
        document.visibilityState !== 'hidden';
      const { simulationMs } = clock.sample(now, localActive);
      save += simulationMs / 1000;
      if (localRef.current && localActive && simulationMs > 0) {
        const beforePhase = localRef.current.phaseId;
        advancePractice(localRef.current, simulationMs);
        if (rehearsal.current && localRef.current.phase !== 'playing') return endRehearsal();
        const v = getHotelView(localRef.current, YOU);
        viewRef.current = v;
        setView(v);
        if (!rehearsal.current && (save > 1 || localRef.current.phaseId !== beforePhase)) {
          try {
            localStorage.setItem(SAVE, JSON.stringify(localRef.current));
          } catch {
            /* Play remains usable if storage is full. */
          }
          save = 0;
        }
      }
      if (document.visibilityState !== 'hidden') audioRef.current?.update(viewRef.current);
    };
    const timer = setInterval(tick, 50);
    const frame = (now: number) => {
      const dt = Math.max(0, now - lastFrame) / 1000;
      lastFrame = now;
      try {
        const current = viewRef.current;
        const phase = `${current.arena.gameId}:${current.phaseId}`;
        const moving = activeRef.current && connectionReadyRef.current && current.phase === 'playing';
        if (
          document.visibilityState !== 'hidden' &&
          !obscuredRef.current &&
          (moving || scene.needsRender || phase !== renderedPhase)
        ) {
          scene.update(scenePresentation(current, localeRef.current), dt);
          renderedPhase = phase;
        }
      } catch (e) {
        setWebglError(e instanceof Error ? e.message : 'Scene error');
        cancelAnimationFrame(handle);
        clearInterval(timer);
        return;
      }
      handle = requestAnimationFrame(frame);
    };
    handle = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(handle);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visibility);
      document.removeEventListener('freeze', visibility);
      document.removeEventListener('resume', visibility);
      window.removeEventListener('pagehide', visibility);
      window.removeEventListener('pageshow', visibility);
      scene.dispose();
      sceneRef.current = null;
    };
  }, [prefs.quality, prefs.reduced, syncPresentationActivity, sceneReady, endRehearsal]);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (
        rect &&
        (e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom)
      )
        return;
      if (sceneRef.current) {
        const p = sceneRef.current.getWorldPoint(e.clientX, e.clientY);
        if (p) {
          pointer.current.x = p.x;
          pointer.current.z = p.z;
        }
      }
    };
    const down = (e: PointerEvent) => {
      void audioRef.current?.unlock();
      if (canvasRef.current?.contains(e.target as Node)) {
        pointer.current.held = true;
        pointer.current.down = performance.now();
        move(e);
        if (
          e.button === 0 &&
          activeRef.current &&
          viewRef.current.phase === 'playing' &&
          viewRef.current.arena.gameId === 'ricochet'
        )
          actRef.current({ kind: 'fire', x: pointer.current.x, z: pointer.current.z });
      }
    };
    const up = () => {
      pointer.current.held = false;
    };
    const keyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (e.repeat) return;
        const overlay = overlayRef.current;
        if (overlay.pendingStart) setPendingStart(null);
        else if (overlay.confirmExit) setConfirmExit(false);
        else if (overlay.help) setHelp(false);
        else if (overlay.options) setOptions(false);
        else if (overlay.screen === 'setup') setScreen('menu');
        else if (overlay.paused) setPaused(false);
        else setOptions(true);
        return;
      }
      if ((e.target as HTMLElement)?.matches('input,textarea,select')) return;
      if (!activeRef.current) return;
      const code = e.code;
      keys.current.add(code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code))
        e.preventDefault();
      if (e.repeat) return;
      const v = viewRef.current;
      if (v.phase !== 'playing') return;
      if (v.arena.gameId === 'ballet' && code === 'Backspace') {
        e.preventDefault();
        if (v.arena.data.stage === 'plan') actRef.current({ kind: 'undo' });
        return;
      }
      if (v.arena.gameId === 'waltz' && ['KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight'].includes(code))
        actRef.current({ kind: 'beat', value: ['KeyA', 'ArrowLeft'].includes(code) ? 0 : 1 });
      if (v.arena.gameId === 'ricochet' && code === 'KeyR') actRef.current({ kind: 'reload' });
      if (v.arena.gameId === 'chandeliers' && code === 'Space') actRef.current({ kind: 'release' });
    };
    const keyUp = (e: KeyboardEvent) => keys.current.delete(e.code);
    const blur = () => {
      keys.current.clear();
      pointer.current.held = false;
      touch.current = { x: 0, z: 0, held: false };
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', blur);
    document.addEventListener('freeze', blur);
    document.addEventListener('resume', blur);
    window.addEventListener('pagehide', blur);
    window.addEventListener('pageshow', blur);
    const timer = setInterval(() => {
      if (
        !activeRef.current ||
        document.visibilityState === 'hidden' ||
        viewRef.current.phase !== 'playing'
      )
        return;
      const v = viewRef.current,
        k = keys.current;
      const i: HotelInput = {
        ...neutralInput(v.phaseId),
        moveX: clampAxis(
          (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) -
            (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) +
            touch.current.x,
        ),
        moveZ: clampAxis(
          (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) -
            (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) +
            touch.current.z,
        ),
        aimX: pointer.current.x,
        aimZ: pointer.current.z,
        held: pointer.current.held || k.has('Space') || touch.current.held,
        secondary: k.has('ShiftLeft'),
      };
      if (connectionRef.current) connectionRef.current.input(i);
      else if (localRef.current) setHotelInput(localRef.current, v.you, i);
    }, 40);
    return () => {
      clearInterval(timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', blur);
      document.removeEventListener('freeze', blur);
      document.removeEventListener('resume', blur);
      window.removeEventListener('pagehide', blur);
      window.removeEventListener('pageshow', blur);
    };
  }, []);
  useEffect(() => () => audioRef.current?.dispose(), []);
  const start = (config = settings) => {
    void audioRef.current?.unlock();
    keys.current.clear();
    pointer.current.held = false;
    setPendingStart(null);
    const s = createPractice(config, bots);
    localRef.current = s;
    const v = getHotelView(s, YOU);
    setView(v);
    viewRef.current = v;
    setScreen('play');
    setPaused(false);
    setHasSave(true);
    try {
      localStorage.setItem(SAVE, JSON.stringify(s));
    } catch {
      /* Optional local save. */
    }
  };
  const requestStart = (config = settings) => {
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE) || 'null') as HotelState | null;
      if (saved?.version === HOTEL_RULES && saved.phase !== 'finished') {
        setPendingStart(structuredClone(config));
        return;
      }
    } catch {
      // An unreadable save must not prevent starting a playable evening.
    }
    start(config);
  };
  const resume = () => {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE) || 'null') as HotelState;
      if (!s || s.version !== HOTEL_RULES || !s.roster?.some((p) => p.participantId === YOU))
        throw Error('save');
      s.inputs = {};
      s.inputAge = {};
      localRef.current = s;
      setView(getHotelView(s, YOU));
      viewRef.current = getHotelView(s, YOU);
      setScreen('play');
      setPaused(false);
      void audioRef.current?.unlock();
    } catch {
      setError(
        t(
          'Сохранение не удалось открыть. Начните новую программу.',
          'Could not open this save. Start a new programme.',
        ),
      );
      setHasSave(false);
    }
  };
  const exit = () => {
    setConfirmExit(false);
    setPaused(false);
    if (roomId) {
      onExit?.();
      if (!onExit) location.href = '/rooms';
    } else {
      endRehearsal();
      if (localRef.current)
        try {
          localStorage.setItem(SAVE, JSON.stringify(localRef.current));
        } catch {
          /* Optional save. */
        }
      setScreen('menu');
      setHasSave(true);
      setView(previewView());
      viewRef.current = previewView();
    }
  };
  const def = gameDefinition(view.arena.gameId),
    own = view.arena.players.find((p) => p.id === view.you),
    inPlay = screen === 'play';
  return (
    <main
      className={`hotel-app ${inPlay ? 'is-playing' : 'is-menu'} ${reduced ? 'reduced-motion' : ''}`}
      data-testid="grand-hotel"
      lang={locale}
    >
      <div
        className="hotel-canvas"
        ref={canvasRef}
        aria-label={t('Трёхмерная сцена испытания', '3D trial scene')}
      />
      <div className="hotel-vignette" />
      <div className="hotel-grain" />
      <header className="hotel-topbar">
        <a
          className="hotel-brand"
          href="/grand-hotel"
          onClick={(e) => {
            if (inPlay) {
              e.preventDefault();
              setConfirmExit(true);
            }
          }}
        >
          <span className="hotel-monogram">GH</span>
          <span>
            GRAND HOTEL<small>{t('ДО УТРА', 'UNTIL MORNING')}</small>
          </span>
        </a>
        <div className="hotel-top-actions">
          {inPlay && (
            <span className="hotel-room-status">
              {roomId
                ? status.state === 'connected'
                  ? t('Вместе в отеле', 'Together at the hotel')
                  : t('Соединяем гостей…', 'Connecting guests…')
                : t('Тренировка с ботами', 'Practice with bots')}
            </span>
          )}
          <button
            className="hotel-icon-button"
            onClick={() => setMuted(!muted)}
            aria-pressed={!muted}
            aria-label={
              muted ? t('Включить звук', 'Enable sound') : t('Выключить звук', 'Mute sound')
            }
          >
            <HotelIcon name={muted ? 'muted' : 'sound'} />
          </button>
          <button
            className="hotel-icon-button"
            aria-label={t('Настройки', 'Settings')}
            onClick={() => setOptions(true)}
          >
            <HotelIcon name="settings" />
          </button>
          {inPlay && (
            <button
              className="hotel-icon-button"
              aria-label={t('Выйти в меню', 'Return to menu')}
              onClick={() => setConfirmExit(true)}
            >
              ×
            </button>
          )}
        </div>
      </header>
      {!inPlay && (
        <>
          <section className="hotel-intro">
            <p className="hotel-eyebrow">{t('ВЕЧЕРИНКА В ГРАНД-ОТЕЛЕ', 'A GRAND HOTEL PARTY')}</p>
            <h1>
              {t('Гранд-отель', 'Grand Hotel')}
              <span>{t('До утра', 'Until morning')}</span>
            </h1>
            <div className="hotel-gold-rule" />
            <p className="hotel-tagline">
              {t('Заселяйтесь с друзьями.', 'Check in with friends.')}
              <br />
              {t('Попробуйте дожить до завтра.', 'Try to make it to tomorrow.')}
            </p>
            <p className="hotel-intro-copy">
              {t(
                'Двенадцать испытаний за закрытыми дверями. Стреляйте, командуйте, танцуйте, спасайте спектакль. Утром отель назовёт победителя.',
                'Twelve trials behind locked doors. Shoot, command, dance, save the show. At dawn, the hotel will name its winner.',
              )}
            </p>
            <div className="hotel-amenities">
              <span>2–6 {t('гостей', 'guests')}</span>
              <span>12 {t('испытаний', 'trials')}</span>
              <span>{t('Каждый раунд — новая игра', 'A new game every round')}</span>
            </div>
            <nav className="hotel-menu-actions" aria-label={t('Начать игру', 'Start playing')}>
              {hasSave && (
                <button className="hotel-primary" onClick={resume}>
                  {t('Продолжить сохранённый вечер', 'Resume your evening')}
                </button>
              )}
              <button className={hasSave ? 'hotel-secondary' : 'hotel-primary'} onClick={() => setScreen('setup')}>
                {t('Начать вечер', 'Begin the evening')}
              </button>
              <a className="hotel-friends-button" href="/games">
                {t('С друзьями', 'With friends')}
                <span>{t('Комната на 2–6 гостей', 'A room for 2–6 guests')}</span>
              </a>
            </nav>
            <small className="hotel-age-note">
              {t('Чёрная комедия. Мультяшное насилие.', 'Dark comedy. Cartoon violence.')}
            </small>
          </section>
          <aside className="hotel-stage-plaque">
            <span>{t('СЕГОДНЯ НА СЦЕНЕ', 'TONIGHT ON STAGE')}</span>
            <strong>{gameDefinition(selected).name[locale]}</strong>
            <p>{gameDefinition(selected).subtitle[locale]}</p>
            <button
              onClick={() =>
                requestStart({
                  mode: 'custom',
                  playlist: [{ gameId: selected, rounds: 1 }],
                  shuffle: false,
                })
              }
            >
              {t('Попробовать испытание', 'Try this trial')}
            </button>
          </aside>
          <nav
            className="hotel-trial-strip"
            aria-label={t('Двенадцать испытаний', 'Twelve trials')}
          >
            {GAMES.map((g) => (
              <button
                key={g.id}
                onClick={() => {
                  setSelected(g.id);
                  const s = createPractice(
                    { mode: 'custom', playlist: [{ gameId: g.id, rounds: 1 }], shuffle: false },
                    3,
                  );
                  s.phase = 'playing';
                  const v = getHotelView(s, YOU);
                  setView(v);
                  viewRef.current = v;
                }}
                className={selected === g.id ? 'selected' : ''}
                aria-pressed={selected === g.id}
                style={{ '--trial-color': g.color } as CSSProperties}
              >
                <span className="hotel-trial-icon"><HotelIcon name={g.id} /></span>
                <span>
                  {g.name[locale]}
                  <small>{g.cooperative ? t('ВМЕСТЕ', 'CO-OP') : g.skill[locale]}</small>
                </span>
              </button>
            ))}
          </nav>
        </>
      )}
      {screen === 'setup' && !pendingStart && (
        <div className="hotel-modal-backdrop">
          <section
            className="hotel-dialog hotel-setup"
            role="dialog"
            aria-modal="true"
            aria-label={t('Программа вечера', 'Evening programme')}
          >
            <button
              className="hotel-dialog-close"
              onClick={() => setScreen('menu')}
              aria-label={t('Закрыть', 'Close')}
            >
              ×
            </button>
            <p className="hotel-eyebrow">{t('ЗАСЕЛЕНИЕ', 'CHECK-IN')}</p>
            <h2>{t('Ваш вечер в отеле', 'Your evening at the hotel')}</h2>
            <p>
              {t(
                'Тренировка без регистрации. Для игры с друзьями создайте комнату в каталоге Iva Games.',
                'Practice without an account. For friends, create a room in the Iva Games catalogue.',
              )}
            </p>
            <label className="hotel-bot-picker">
              {t('Компьютерные гости', 'Computer guests')}
              <select value={bots} onChange={(e) => setBots(Number(e.target.value))}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}{' '}
                    {locale === 'ru'
                      ? n === 1
                        ? 'бот'
                        : n < 5
                          ? 'бота'
                          : 'ботов'
                      : n === 1
                        ? 'bot'
                        : 'bots'}
                  </option>
                ))}
              </select>
            </label>
            <button className="hotel-short" onClick={() => requestStart({
              mode: 'custom',
              playlist: [
                { gameId: 'second-take', rounds: 1 },
                { gameId: 'prompter', rounds: 1 },
                { gameId: 'banquet', rounds: 1 },
              ],
              shuffle: false,
            })}>
              {t('Сыграть короткий вечер · 3 зала', 'Play a short evening · 3 trials')}
              <small>{t('Найти отличия, спасти напарника и сложить башню из посуды',
                'Spot the changes, save a teammate and stack the china')}</small>
            </button>
            <HotelSettingsFields value={settings} onChange={setSettings} locale={locale} />
            <button
              className="hotel-primary"
              disabled={!settings.playlist.length}
              onClick={() => requestStart()}
            >
              {t('Заселиться', 'Check in')}
            </button>
          </section>
        </div>
      )}
      {inPlay && (
        <>
          <section className="hotel-match-heading">
            <div>
              <p className="hotel-eyebrow">
                {def.cooperative
                  ? t('КОМАНДНОЕ ИСПЫТАНИЕ', 'COOPERATIVE TRIAL')
                  : def.skill[locale].toUpperCase()}
              </p>
              <h1>{def.name[locale]}</h1>
              {rehearsal.current ? (
                <button className="hotel-return" onClick={endRehearsal}>
                  {t('Закончить репетицию', 'End rehearsal')}
                </button>
              ) : <p>
                {t('Испытание', 'Trial')} {view.showIndex + 1}/{view.settings.playlist.length}
                <span>·</span>
                {t('Раунд', 'Round')} {view.roundIndex + 1}/
                {view.settings.playlist[view.showIndex].rounds}
              </p>}
            </div>
            <button
              className="hotel-help"
              onClick={() => setHelp(true)}
              aria-label={t('Правила испытания', 'Trial rules')}
            >
              ?
            </button>
            {view.phase === 'playing' && (
              <div
                className={`hotel-clock ${view.arena.duration - view.arena.elapsed < 8 ? 'urgent' : ''}`}
                aria-label={t('Осталось секунд', 'Seconds remaining')}
              >
                {Math.max(0, Math.ceil(view.arena.duration - view.arena.elapsed))}
                <small>{t('сек', 'sec')}</small>
              </div>
            )}
          </section>
          {view.phase === 'playing' && (
            <>
              {!rehearsal.current && <div className="hotel-roster">
                {own && <div className={`hotel-guest you ${!own.alive ? 'out' : ''}`}>
                  <i style={{ background: COLORS[own.seat % 6] }} />
                  <span>{t('ВЫ', 'YOU')}</span>
                  <strong>{view.arena.gameId === 'chandeliers' && own.data.finished
                    ? `${word(locale, 'Финиш', 'Finish')} ${Math.round(asNum(own.data.finishTime))}${word(locale, 'с', 's')}`
                    : Math.round(own.score)}</strong>
                  <em>{own.alive ? '♥'.repeat(Math.max(0, Math.min(5, Math.ceil(own.health)))) : '✝'}</em>
                </div>}
                {view.roundIndex === 0 && view.arena.elapsed < 3.5 && view.roster
                  .filter((p) => p.participantId !== view.you)
                  .map((p) => {
                    const state = view.arena.players.find((x) => x.id === p.participantId);
                    return <div
                      key={p.participantId}
                      className={`hotel-guest ${state && !state.alive ? 'out' : ''}`}
                      style={{ opacity: Math.max(0, Math.min(1, (3.5 - view.arena.elapsed) / 1.2)) }}
                    >
                      <i style={{ background: COLORS[p.seatIndex % 6] }} />
                      <span>{guestName(view, p.participantId, locale)}</span>
                      <strong>{state ? Math.round(state.score) : '—'}</strong>
                    </div>;
                  })}
              </div>}
              {(own?.alive || view.arena.gameId === 'prompter') && <>
              <GameControls
                view={view}
                locale={locale}
                act={act}
                dish={dish}
                setDish={setDish}
                touch={touch}
              />
              {view.arena.gameId !== 'prompter' && <div className="hotel-control-hint">{def.controls[locale]}</div>}
              </>}
              {own && !own.alive && view.arena.gameId !== 'prompter' && (
                <div className="hotel-ghost-message">
                  {t(
                    'Отель вернёт вас в следующем раунде. Пока болейте за друзей.',
                    'The hotel will bring you back next round. Cheer your friends on.',
                  )}
                </div>
              )}
            </>
          )}
          {view.phase === 'briefing' && (
            <section className="hotel-phase-panel hotel-briefing">
              <div className="hotel-brief-copy" key={view.phaseId}>
                <p className="hotel-eyebrow">{def.seconds} {t('СЕКУНД', 'SECONDS')}</p>
                <h2>{def.subtitle[locale]}</h2>
                <p>{def.instructions[0][locale]}</p>
                <div className="hotel-brief-controls">{def.controls[locale]}</div>
                <details>
                  <summary>{t('Правила и подсчёт очков', 'Rules and scoring')}</summary>
                  <p>{def.description[locale]}</p>
                  <ol>{def.instructions.slice(1).map((i, k) => <li key={k}>{i[locale]}</li>)}</ol>
                </details>
              </div>
              <footer className="hotel-start-row">
              <button
                className="hotel-primary"
                disabled={view.ready.includes(view.you)}
                onClick={() => act({ kind: 'ready' })}
              >
                {view.ready.includes(view.you)
                  ? t('Ждём остальных…', 'Waiting for the others…')
                  : t('Я готов. Открывайте!', 'Ready. Open the doors!')}
              </button>
              {!roomId ? (
                <button className="hotel-rehearse" onClick={rehearse}>
                  {t('Репетиция без очков', 'Rehearse without scoring')}
                </button>
              ) : (
                <span className="hotel-ready-count">
                  {view.ready.length}/{view.roster.filter((p) => p.controller.kind === 'human').length}{' '}
                  {t('гостей готовы', 'guests ready')}
                </span>
              )}
              </footer>
            </section>
          )}
          {['round-result', 'show-result', 'finished'].includes(view.phase) && (
            <Results
              replay={resultActions?.(locale)}
              view={view}
              locale={locale}
              onContinue={() => act({ kind: 'ready' })}
              onReplay={() => {
                if (roomId) {
                  exit();
                } else start(view.settings);
              }}
              online={!!roomId}
              onMenu={exit}
            />
          )}
          {roomId && status.state !== 'connected' && (
            <div className="hotel-connection-banner" role="status">
              {status.state === 'taken-over'
                ? t(
                    'Эта комната открыта в другой вкладке. Вернитесь туда или обновите эту страницу.',
                    'This room is open in another tab. Return there or reload this page.',
                  )
                : status.state === 'error'
                  ? t(
                      'Не удалось войти в комнату. Вернитесь в список комнат.',
                      'Could not enter the room. Return to your rooms.',
                    )
                  : t(
                      'Восстанавливаем соединение. Ваше место сохранено.',
                      'Reconnecting. Your seat is saved.',
                    )}
              <button onClick={() => location.reload()}>{t('Обновить', 'Reload')}</button>
            </div>
          )}
        </>
      )}
      {options && (
        <div className="hotel-modal-backdrop">
          <section
            className="hotel-dialog hotel-options"
            role="dialog"
            aria-modal="true"
            aria-label={t('Настройки отеля', 'Hotel settings')}
          >
            <button
              className="hotel-dialog-close"
              aria-label={t('Закрыть', 'Close')}
              onClick={() => setOptions(false)}
            >
              ×
            </button>
            <h2>{t('Удобства номера', 'Room amenities')}</h2>
            <label>
              {t('Язык', 'Language')}
              <select value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
                <option value="ru">Русский</option>
                <option value="en">English</option>
              </select>
            </label>
            <label>
              {t('Громкость', 'Volume')}
              <input
                type="range"
                min="0"
                max="1"
                step=".05"
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
              />
            </label>
            <label className="hotel-check">
              <input
                type="checkbox"
                checked={!muted}
                onChange={(e) => setMuted(!e.target.checked)}
              />
              {t('Музыка и звуки', 'Music and sound')}
            </label>
            <label>
              {t('Детализация', 'Detail')}
              <select
                value={quality}
                onChange={(e) => setQuality(e.target.value as 'high' | 'low')}
              >
                <option value="high">{t('Полная', 'Full')}</option>
                <option value="low">{t('Лёгкая', 'Light')}</option>
              </select>
            </label>
            <label className="hotel-check">
              <input
                type="checkbox"
                checked={reduced}
                onChange={(e) => setReduced(e.target.checked)}
              />
              {t('Меньше движения и вспышек', 'Reduce motion and flashes')}
            </label>
            {inPlay && !roomId && (
              <button
                className="hotel-secondary"
                onClick={() => {
                  setPaused(!paused);
                  setOptions(false);
                }}
              >
                {paused
                  ? t('Продолжить', 'Resume')
                  : t('Поставить тренировку на паузу', 'Pause practice')}
              </button>
            )}
            <button className="hotel-primary" onClick={() => setOptions(false)}>
              {t('Готово', 'Done')}
            </button>
            {inPlay && <p className="hotel-small-note">
              {roomId
                ? t('Онлайн-раунд продолжается, пока открыты настройки.', 'The online round continues while settings are open.')
                : t('Тренировка приостановлена. Закройте настройки, чтобы продолжить.', 'Practice is paused. Close settings to continue.')}
            </p>}
          </section>
        </div>
      )}
      {help && (
        <div className="hotel-modal-backdrop">
          <section
            className="hotel-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={t('Правила', 'Rules')}
          >
            <button
              className="hotel-dialog-close"
              aria-label={t('Закрыть', 'Close')}
              onClick={() => setHelp(false)}
            >
              ×
            </button>
            <h2>{def.name[locale]}</h2>
            <ol>
              {def.instructions.map((r, i) => (
                <li key={i}>{r[locale]}</li>
              ))}
            </ol>
            <p>{def.controls[locale]}</p>
            {roomId && (
              <small>
                {t(
                  'Онлайн-раунд продолжается, пока открыты правила.',
                  'The online round continues while the rules are open.',
                )}
              </small>
            )}
            <button className="hotel-primary" onClick={() => setHelp(false)}>
              {t('Понятно', 'Got it')}
            </button>
          </section>
        </div>
      )}
      {pendingStart && (
        <div className="hotel-modal-backdrop">
          <section className="hotel-dialog" role="dialog" aria-modal="true" aria-label={t('Начать заново?', 'Start a new evening?')}>
            <h2>{t('Вечер ещё не закончился', 'Your evening is still in progress')}</h2>
            <p>{t('Новая игра заменит сохранённый вечер на этом устройстве.', 'A new game will replace the saved evening on this device.')}</p>
            <button className="hotel-primary" onClick={() => setPendingStart(null)}>{t('Вернуться', 'Go back')}</button>
            <button className="hotel-secondary" onClick={() => start(pendingStart)}>{t('Заменить и начать', 'Replace and begin')}</button>
          </section>
        </div>
      )}
      {confirmExit && (
        <div className="hotel-modal-backdrop">
          <section className="hotel-dialog" role="dialog" aria-modal="true" aria-label={t('Покинуть сцену?', 'Leave the stage?')}>
            <h2>{t('Покинуть сцену?', 'Leave the stage?')}</h2>
            <p>
              {roomId
                ? t(
                    'Ваше место останется в комнате. Остальные продолжают играть.',
                    'Your seat stays in the room. The others keep playing.',
                  )
                : t(
                    'Вечер сохранится на этом устройстве. Вы сможете продолжить.',
                    'Your evening is saved on this device. You can resume later.',
                  )}
            </p>
            <button className="hotel-primary" onClick={exit}>
              {t('Выйти', 'Leave')}
            </button>
            <button className="hotel-secondary" onClick={() => setConfirmExit(false)}>
              {t('Остаться', 'Stay')}
            </button>
          </section>
        </div>
      )}
      {paused && inPlay && !options && (
        <div className="hotel-pause-overlay" role="dialog" aria-modal="true" aria-label={t('Антракт', 'Intermission')}>
          <h2>{t('Антракт', 'Intermission')}</h2>
          <button className="hotel-primary" onClick={() => setPaused(false)}>
            {t('Продолжить', 'Resume')}
          </button>
        </div>
      )}
      {error && (
        <div className="hotel-toast" role="status">
          {error}
        </div>
      )}
      {webglError && (
        <div className="hotel-webgl-error" role="alert">
          <h2>{t('Сцене нужна 3D-графика', 'This stage needs 3D graphics')}</h2>
          <p>
            {t(
              'Не удалось запустить графику. Обновите страницу или включите аппаратное ускорение браузера.',
              'Could not start graphics. Reload or enable browser hardware acceleration.',
            )}
          </p>
          <button onClick={() => location.reload()}>{t('Обновить', 'Reload')}</button>
          <details>
            <summary>{t('Подробности', 'Details')}</summary>
            {webglError}
          </details>
        </div>
      )}
    </main>
  );
}
function clampAxis(n: number) {
  return Math.max(-1, Math.min(1, n));
}

function GameControls({
  view: v,
  locale: l,
  act,
  dish,
  setDish,
  touch,
}: {
  view: HotelView;
  locale: Locale;
  act: (a: GameAction) => void;
  dish: string;
  setDish: (d: string) => void;
  touch: React.RefObject<{ x: number; z: number; held: boolean }>;
}) {
  const a = v.arena,
    p = a.players.find((p) => p.id === v.you),
    t = (ru: string, en: string) => word(l, ru, en);
  const [guess, setGuess] = useState('');
  // A lever becomes a cue only when someone actually relays the card.
  const relay = a.gameId === 'prompter'
    ? (a.data.messages as { from: string; to: string; lever: string; ru: string; en: string }[] | undefined)?.[0]
    : undefined;
  const myLever = relay?.to === v.you ? relay.lever : undefined;
  const stage = asText(a.data.stage);
  const props = (a.data.ownClip || {}) as CinemaClip;
  const nearAmmo = a.gameId === 'ricochet' && !!p && a.entities.some(
    (e) => e.kind === 'pedestal' && Math.hypot(e.x - p.x, e.z - p.z) < 1.05,
  );
  const ownSquads = a.gameId === 'full-house'
    ? a.entities.filter((e) => e.kind === 'squad' && e.owner === v.you)
    : [];
  const selectedSquad = (a.data.selected as Record<string, string>)?.[v.you];
  const selectedSquadAlive = ownSquads.some((e) => e.id === selectedSquad);
  const cabinDestinations = a.gameId === 'lift'
    ? [0, 1, 2, 3, 4].map((floor) => ({ floor, count: a.entities.filter(
      (e) => e.kind === 'passenger' && e.owner === v.you && Number(e.data?.destination) === floor,
    ).length })).filter((item) => item.count > 0)
    : [];
  const reachableChandeliers = a.gameId === 'chandeliers' && p?.alive
    ? a.entities.filter((e) => e.kind === 'chandelier' && e.interactive &&
      p.data.anchor !== e.id && asNum(p.data.grappleCooldown) <= 0 &&
      Math.hypot(p.x - e.x, p.y + CHANDELIER_HAND_HEIGHT - e.y, p.z - e.z) <= 3.4 &&
      Math.hypot(p.x - e.x, p.y + CHANDELIER_HAND_HEIGHT - e.y, p.z - e.z) >= 0.35)
    : [];
  const hold = (key: 'x' | 'z' | 'held', value: number | boolean) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      if (key === 'held') touch.current.held = !!value;
      else touch.current[key] = Number(value);
    },
    onPointerUp: () => {
      if (key === 'held') touch.current.held = false;
      else touch.current[key] = 0;
    },
    onPointerCancel: () => {
      if (key === 'held') touch.current.held = false;
      else touch.current[key] = 0;
    },
  });
  const movement = ['ricochet', 'chandeliers', 'lift', 'shadows', 'billiards'].includes(a.gameId);
  return (
    <>
      <section
        className={`hotel-game-controls controls-${a.gameId}`}
        aria-label={t('Управление испытанием', 'Trial controls')}
      >
        {a.gameId === 'second-take' && (
          <>
            <p className="hotel-control-title">
              {stage === 'study'
                ? t('Запоминайте. Свет погаснет через', 'Remember. Lights out in') +
                  ' ' +
                  Math.ceil(8 - a.elapsed)
                : stage === 'blackout'
                  ? t('Меняем декорации…', 'Changing the set…')
                  : t('Какие предметы изменились?', 'Which objects changed?')}
            </p>
            {stage === 'find' && (
              <>
                <span className="hotel-small-note">
                  {((p?.data.found as string[]) || []).length}/{asNum(a.data.foundCount)}{' '}
                  {t('найдено', 'found')}
                </span>
                <div className="hotel-object-buttons">
                  {a.entities
                    .filter((e) => e.interactive)
                    .map((e, i) => (
                      <button
                        disabled={
                          !p?.alive ||
                          [
                            ...((p.data.found as string[]) || []),
                            ...((p.data.wrong as string[]) || []),
                          ].includes(e.id)
                        }
                        key={e.id}
                        onClick={() => act({ kind: 'mark', target: e.id })}
                      >
                        {i + 1}. {label(PROP_NAMES, SECOND_TAKE_ORIGINAL_KINDS[Number(e.id.slice(5))] ?? e.kind, l)}
                      </button>
                    ))}
                </div>
              </>
            )}
          </>
        )}
        {a.gameId === 'ricochet' && (
          <>
            <p className="hotel-control-goal">{t('WASD — идти. Наведите мышь на соперника и нажмите левую кнопку на сцене, чтобы стрелять.', 'WASD to move. Aim at an opponent and left-click the scene to fire.')}</p>
            <p className="hotel-control-title">
              {t('Патроны', 'Bullets')} <strong>{asNum(p?.data.ammo)}/3</strong>
            </p>
            <button disabled={!p?.alive || !nearAmmo || asNum(p?.data.ammo) >= 3 || asNum(p?.data.reload) > 0} onClick={() => act({ kind: 'reload' })}>
              {asNum(p?.data.reload) > 0
                ? t('Перезаряжаемся…', 'Reloading…')
                : nearAmmo ? t('Взять патроны · R', 'Reload · R') : t('Подойдите к золотой стойке', 'Move beside a gold ammo stand')}
            </button>
          </>
        )}
        {a.gameId === 'full-house' && (
          <>
            <p className="hotel-control-title">
              {t('1. Выберите группу актёров. 2. Отправьте её на золотую площадку. Она пойдёт и сразится сама.', '1. Choose an actor team. 2. Send it to a gold stage. It moves and fights on its own.')}
            </p>
            <div className="hotel-action-row">
              {ownSquads.map((e) => (
                  <button
                    key={e.id}
                    className={
                      selectedSquad === e.id
                        ? 'selected'
                        : ''
                    }
                    onClick={() => act({ kind: 'select', target: e.id })}
                  >
                    {t('Группа', 'Team')} {Number(e.id.split('-').at(-1)) + 1} · {Math.ceil(asNum(e.data?.health, 1) * 100)}%
                  </button>
                ))}
            </div>
            <p className="hotel-control-title">{selectedSquadAlive ? t('Куда отправить выбранную группу?', 'Where should the selected team go?') : t('Выберите группу, которая ещё в игре.', 'Choose a team still in play.')}</p>
            <div className="hotel-action-row">
              {a.entities.filter((e) => e.kind === 'control-point').map((e, i) => (
                <button key={e.id} disabled={!selectedSquadAlive} onClick={() => act({ kind: 'command', target: selectedSquad, x: e.x, z: e.z })}>
                  {i === 0 ? t('Левая площадка', 'Left stage') : i === 1 ? t('Центр', 'Centre stage') : t('Правая площадка', 'Right stage')}
                </button>
              ))}
            </div>
          </>
        )}
        {a.gameId === 'chandeliers' && (
          <>
            <p className="hotel-control-goal">{asNum(p?.data.gate) < 3
              ? `${t('Следующее кольцо', 'Next hoop')} ${asNum(p?.data.gate) + 1}/3. ${t('W — качаться вперёд, A/D — в стороны. Отпустите трос в полёте.', 'W swings forward, A/D moves sideways. Release the cable in flight.')}`
              : t('Все кольца пройдены. Приземлитесь на дальнем балконе.', 'All hoops passed. Land on the far balcony.')}</p>
            <p className="hotel-control-title">
              {t('Кольца', 'Hoops')} {asNum(p?.data.gate)}/3 · {p?.data.finished
                ? t('Финиш', 'Finish')
                : p?.data.anchor
                  ? t('Вы уже висите на тросе', 'You are attached to a cable')
                  : t('Трос отпущен', 'Cable released')}
            </p>
            <div className="hotel-action-row">
              <button
                onClick={() => act({ kind: 'release' })}
                disabled={!p?.alive || !p.data.anchor}
              >
                {t('Отпустить трос · пробел', 'Release cable · Space')}
              </button>
              {reachableChandeliers.map((e) => (
                  <button
                    key={e.id}
                    onClick={() => act({ kind: 'grapple', target: e.id })}
                  >
                    {t('Зацепиться: люстра', 'Grab chandelier')} {Number(e.id.split('-')[1]) + 1} ·
                    {e.id.endsWith('-0') ? t(' слева', ' left') : t(' справа', ' right')}
                  </button>
                ))}
            </div>
            {p?.alive && reachableChandeliers.length === 0 && !p.data.finished && (
              <p className="hotel-small-note">{t('Пока не дотянуться до следующей люстры. Качайтесь к кольцу; кнопка захвата появится рядом с люстрой.',
                'No other chandelier in reach yet. Swing toward the hoop; a grab button appears when you get close.')}</p>
            )}
          </>
        )}
        {a.gameId === 'lift' && (
          <>
            <p className="hotel-control-goal">{t('Выберите этаж. У отметки удерживайте тормоз, пока гости не войдут или не выйдут.', 'Choose a floor. Hold the brake at its marker until guests board or leave.')}</p>
            <p className="hotel-control-title">
              {t('Груз', 'Load')}: {asNum(p?.data.weight)}/6{' '}
              <span>
                {t('Доставлено', 'Delivered')}: {asNum(p?.data.delivered)}
              </span>
            </p>
            <p className="hotel-small-note">
              {cabinDestinations.length
                ? `${t('В кабине до этажей', 'In the cabin, going to floors')}: ${cabinDestinations.map(({ floor, count }) => `${floor} × ${count}`).join(', ')}`
                : t('В кабине пока нет гостей. Остановитесь у ожидающих.', 'No passengers aboard. Stop beside waiting guests.')}
            </p>
            <div className="hotel-action-row">
              {[0, 1, 2, 3, 4].map((f) => (
                <button
                  key={f}
                  className={p?.data.target === f ? 'selected' : ''}
                  disabled={!p?.alive}
                  onClick={() => act({ kind: 'floor', value: f })}
                >
                  {t('Этаж', 'Floor')} {f}
                </button>
              ))}
              <button className="hotel-danger-control" {...hold('held', true)}>
                {t('Удерживать тормоз', 'Hold brake')}
              </button>
            </div>
          </>
        )}
        {a.gameId === 'prompter' && (
          <>
            <p className="hotel-control-title">
              {t('Актёры прошли', 'Actors passed')} {asNum(a.data.hits)}/8 ·{' '}
              {t('нужно 6', 'need 6')}
            </p>
            <p className="hotel-cue-window">
              {a.elapsed < asNum(a.data.stopUntil)
                ? t('Стоп. Сценические механизмы остановлены.', 'Stop. Stage machinery is frozen.')
                : a.data.privateCue && !relay
                  ? t('Передайте карточку сейчас', 'Send the cue now')
                  : a.elapsed < asNum(a.data.windowOpens)
                    ? t('Ждите золотую метку…', 'Wait for the gold mark…')
                    : myLever ? t('Сейчас! Нажмите золотой рычаг.', 'Now! Pull the gold lever.') : t('На метке', 'At the mark')}{' '}
              <b>{Math.max(0, Math.ceil(asNum(a.data.deadline) - a.elapsed))} {t('с', 's')}</b>
            </p>
            {relay ? (
              <div className="hotel-relay-message" role="status">
                <b>{myLever ? t('Это вам!', 'That is for you!') :
                  t('Играет ', 'At the lever · ') + guestName(v, relay.to, l)}</b>
                {relay[l]}
              </div>
            ) : a.data.privateCue ? (
              <button className="hotel-cue-card" onClick={() => act({ kind: 'relay' })}>
                <small>
                  {t('КОМУ ПОДСКАЗАТЬ', 'YOUR CUE FOR')}{' '}
                  {guestName(v, (a.data.privateCue as { to: string }).to, l)}
                </small>
                <strong>{(a.data.privateCue as { ru: string; en: string })[l]}</strong>
                <span>
                  {t('Нажмите, чтобы передать её напарнику', 'Click to relay it to your partner')}
                </span>
              </button>
            ) : (
              <p className="hotel-small-note">
                {t(
                  'Ждите подсказку. Ваш рычаг загорится золотым.',
                  'Wait for a cue. Your lever will light up gold.',
                )}
              </p>
            )}
            <div className="hotel-action-row">
              {((a.data.levers || []) as { id: string; owner: string; ru: string; en: string }[])
                .filter((lever) => lever.owner === v.you)
                .map((lever) => (
                  <button
                    key={lever.id}
                    className={myLever === lever.id ? 'hotel-lever-cued' : undefined}
                    disabled={
                      !p?.alive ||
                      a.elapsed < asNum(a.data.windowOpens) ||
                      a.elapsed < asNum(a.data.stopUntil)
                    }
                    onClick={() => act({ kind: 'lever', target: lever.id })}
                  >
                    {lever[l]}
                  </button>
                ))}
              <button
                className="hotel-danger-control"
                disabled={!a.data.stopAvailable}
                onClick={() => act({ kind: 'stop' })}
              >
                {a.data.stopAvailable
                  ? t('Аварийный стоп', 'Emergency stop')
                  : t('Стоп использован', 'Stop used')}
              </button>
            </div>
            {p && !p.alive && (
              <p>
                {t(
                  'Вы призрак. Передавайте свои подсказки — рычаги перешли к живым.',
                  'You are a ghost. Keep relaying cues; the living have your levers.',
                )}
              </p>
            )}
          </>
        )}
        {a.gameId === 'waltz' && (
          <div className="hotel-rhythm">
            <div className="hotel-rhythm-track">
              {(a.data.notes as RhythmNote[])
                .filter(
                  (n) =>
                    n.time - a.elapsed < 2.5 &&
                    n.time - a.elapsed > -0.32 &&
                    !((p?.data.judged as number[]) || []).includes(n.id),
                )
                .map((n) => (
                  <i
                    className={`hotel-note lane-${n.lane}`}
                    key={n.id}
                    style={{ bottom: `${12 + ((n.time - a.elapsed) / 2.5) * 80}%` }}
                  >
                    {n.lane === 0 ? 'A' : 'D'}
                  </i>
                ))}
              <div className="hotel-hit-line" />
              <span className="hotel-rhythm-feedback">
                {asNum(p?.data.feedbackAt) > a.elapsed - 0.45
                  ? asText(p?.data.feedback) === 'perfect'
                    ? t('ИДЕАЛЬНО', 'PERFECT')
                    : asText(p?.data.feedback) === 'good'
                      ? t('В РИТМ', 'IN TIME')
                      : t('МИМО', 'MISS')
                  : ''}
              </span>
            </div>
            <div className="hotel-rhythm-pads">
              <button
                onClick={(e) => {
                  if (e.detail === 0) act({ kind: 'beat', value: 0 });
                }}
                onPointerDown={() => act({ kind: 'beat', value: 0 })}
              >
                A <small>{t('ЛЕВАЯ', 'LEFT')}</small>
              </button>
              <button
                onClick={(e) => {
                  if (e.detail === 0) act({ kind: 'beat', value: 1 });
                }}
                onPointerDown={() => act({ kind: 'beat', value: 1 })}
              >
                D <small>{t('ПРАВАЯ', 'RIGHT')}</small>
              </button>
            </div>
            <span>
              {t('Серия', 'Streak')}: {asNum(p?.data.combo)}
            </span>
          </div>
        )}
        {a.gameId === 'shadows' && (
          <>
            <p className="hotel-control-title">
              {p?.data.covered
                ? t('Гость полностью в тени — ждите вспышки', 'Guest fully covered — wait for the flash')
                : asNum(p?.data.shadowX) < asNum(p?.data.targetX)
                  ? t('Тень левее гостя: сдвиньте ширму вправо', 'Shadow is left of your guest: move the screen right')
                  : t('Тень правее гостя: сдвиньте ширму влево', 'Shadow is right of your guest: move the screen left')}{' '}
              <span>
                {t('Вспышка через', 'Flash in')}{' '}
                {Math.max(0, Math.ceil(asNum(a.data.nextPulse) - a.elapsed))}
              </span>
            </p>
            <div className="hotel-shadow-meter">
              <span style={{ width: `${p?.data.covered ? 100 : 25}%` }} />
            </div>
          </>
        )}
        {a.gameId === 'billiards' && (
          <>
            <p className="hotel-control-title">
              {t('Двигайте ракетку стрелками / A D, чтобы отбить шар', 'Move the paddle with arrows / A D to block the ball')} · {asNum(p?.data.blocks)}{' '}
              {t('отбито', 'blocks')}
            </p>
            <button className="hotel-charge" {...hold('held', true)}>
              {t('Дополнительно: зажать и отпустить для сильного удара', 'Optional: hold and release for a stronger hit')}{' '}
              <span style={{ width: `${(asNum(p?.data.charge) / 1.5) * 100}%` }} />
            </button>
          </>
        )}
        {a.gameId === 'ballet' && (
          <>
            <p className="hotel-control-title">
              {stage === 'plan'
                ? t('Выберите до 4 команд. Шаг — вперёд; поворот не двигает.', 'Queue up to 4 moves. Step goes forward; turning does not move you.')
                : t('Механизм запущен', 'The machine is running')}{' '}
              · {Math.ceil(asNum(a.data.remaining))}
              {t('с', 's')}
            </p>
            <div className="hotel-program-slots">
              {[0, 1, 2, 3].map((i) => (
                <span key={i}>
                  {((p?.data.plan as string[]) || [])[i]
                    ? label(GESTURE_NAMES, (p?.data.plan as string[])[i], l)
                    : '·'}
                </span>
              ))}
            </div>
            <div className="hotel-ballet-backspace">
              <button disabled={stage !== 'plan' || !((p?.data.plan as string[]) || []).length}
                onClick={() => act({ kind: 'undo' })} aria-label={t('Стереть последнюю команду', 'Remove last command')}
                title="Backspace">⌫ <span>Backspace</span></button>
            </div>
            <div className="hotel-ballet-pad">
              <button disabled={stage !== 'plan' || !p?.alive || (p.data.plan as string[]).length === 4}
                onClick={() => act({ kind: 'program', target: 'forward' })}>↑ <span>{t('Шаг', 'Step')}</span></button>
              <div className="hotel-ballet-turns">
                <button disabled={stage !== 'plan' || !p?.alive || (p.data.plan as string[]).length === 4}
                  onClick={() => act({ kind: 'program', target: 'left' })}>← <span>{t('Влево', 'Left')}</span></button>
                <button disabled={stage !== 'plan' || !p?.alive || (p.data.plan as string[]).length === 4}
                  onClick={() => act({ kind: 'program', target: 'right' })}>→ <span>{t('Вправо', 'Right')}</span></button>
              </div>
              <button disabled={stage !== 'plan' || !p?.alive || (p.data.plan as string[]).length === 4}
                onClick={() => act({ kind: 'program', target: 'jump' })}>{t('Прыжок', 'Jump')}</button>
              <button disabled={stage !== 'plan' || !p?.alive || (p.data.plan as string[]).length === 4}
                onClick={() => act({ kind: 'program', target: 'wait' })}>{t('Пауза', 'Pause')}</button>
              <button disabled={stage !== 'plan' || !((p?.data.plan as string[]) || []).length}
                onClick={() => act({ kind: 'undo' })}>{t('Отменить', 'Undo')}</button>
            </div>
          </>
        )}
        {a.gameId === 'banquet' && (
          <>
            <p className="hotel-control-title">
              {a.elapsed >= 35
                ? t('Руки прочь. Фарфор решает.', 'Hands off. Let the china settle.')
                : t(
                    'Выберите посуду. Нажмите в своём секторе.',
                    'Choose china. Click your sector.',
                  )}
            </p>
            <div className="hotel-action-row">
              {['cup', 'plate', 'teapot'].map((d) => (
                <button
                  key={d}
                  disabled={
                    a.elapsed >= 35 ||
                    !p?.alive ||
                    !asNum((p.data.inventory as Record<string, number>)?.[d])
                  }
                  className={dish === d ? 'selected' : ''}
                  onClick={() => setDish(d)}
                >
                  {label(PROP_NAMES, d, l)}{' '}
                  <strong>{asNum((p?.data.inventory as Record<string, number>)?.[d])}</strong>
                </button>
              ))}
            </div>
          </>
        )}
        {a.gameId === 'silent-cinema' && (
          <>
            {stage === 'create' ? (
              <>
                <div className="hotel-cinema-prompt">
                  <small>{t('ВАШ СЕКРЕТНЫЙ СЮЖЕТ', 'YOUR SECRET PROMPT')}</small>
                  <strong>{(a.data.ownPrompt as { ru: string; en: string })?.[l]}</strong>
                  <span>
                    {t('До показа', 'Until screening')}: {Math.max(0, Math.ceil(25 - a.elapsed))}
                  </span>
                </div>
                <p className="hotel-small-note">
                  {t(
                    'До двух предметов и четырёх жестов. Порядок жестов — ваш фильм.',
                    'Up to two props and four gestures. Their order is your film.',
                  )}
                </p>
                <div className="hotel-action-row">
                  {CINEMA_PROPS.map((prop) => (
                    <button
                      key={prop}
                      className={props.props?.includes(prop) ? 'selected' : ''}
                      disabled={!props.props?.includes(prop) && props.props?.length >= 2}
                      onClick={() => act({ kind: 'prop', target: prop })}
                    >
                      {label(PROP_NAMES, prop, l)}
                    </button>
                  ))}
                </div>
                <div className="hotel-film-timeline">
                  {[0, 1, 2, 3].map((i) => (
                    <span key={i}>
                      {props.gestures?.[i] ? label(GESTURE_NAMES, props.gestures[i], l) : '·'}
                    </span>
                  ))}
                </div>
                <div className="hotel-action-row">
                  {CINEMA_GESTURES.map((g) => (
                    <button
                      key={g}
                      disabled={props.gestures?.length >= 4}
                      onClick={() => act({ kind: 'gesture', target: g })}
                    >
                      {label(GESTURE_NAMES, g, l)}
                    </button>
                  ))}
                  <button onClick={() => act({ kind: 'undo' })} disabled={!props.gestures?.length}>
                    {t('Убрать жест', 'Undo gesture')}
                  </button>
                </div>
              </>
            ) : stage === 'guess' ? (
              <>
                <p className="hotel-control-title">
                  {t('Что происходит в фильме', 'What is happening in the film')}{' '}
                  {guestName(v, asText(a.data.target), l)}?
                </p>
                <p className="hotel-small-note">
                  {t(
                    'Напишите действие, а не список предметов. Например: «прыгает через стул».',
                    'Describe the action, not just the objects. For example: “jumping over a chair”.',
                  )}
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    act({ kind: 'guess', text: guess });
                  }}
                >
                  <input
                    autoComplete="off"
                    aria-label={t('Ответ к фильму', 'Your film guess')}
                    placeholder={t('Что делает герой?', 'What is the guest doing?')}
                    value={guess}
                    onChange={(e) => setGuess(e.target.value)}
                    maxLength={120}
                  />
                  <button
                    className="hotel-primary"
                    disabled={
                      !guess.trim() ||
                      (a.data.shownClip as CinemaClip)?.solved ||
                      (a.data.shownClip as CinemaClip)?.attempts >= 4
                    }
                  >
                    {(a.data.shownClip as CinemaClip)?.solved
                      ? t('Угадано!', 'Solved!')
                      : t('Ответить', 'Guess')}
                  </button>
                </form>
                <p>
                  {t('Попыток осталось', 'Attempts left')}:{' '}
                  {4 - ((a.data.shownClip as CinemaClip)?.attempts || 0)}
                </p>
                {!!props.props?.length && (
                  <p className="hotel-small-note">
                    {t('Подсказка зрителю вашего фильма', 'Hint for the viewer of your film')}
                  </p>
                )}
                <div className="hotel-action-row">
                  {props.props?.map((prop) => (
                    <button
                      key={prop}
                      aria-pressed={props.highlight === prop}
                      className={props.highlight === prop ? 'selected' : ''}
                      onClick={() => act({ kind: 'highlight', target: prop })}
                    >
                      {t('Подсветить', 'Highlight')} {label(PROP_NAMES, prop, l)}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <p className="hotel-control-title">
                  {t('Общий просмотр', 'The screening')} · {asNum(a.data.solved)}/
                  {asNum(a.data.required)} {t('нужно угадать', 'required')}
                </p>
                <div className="hotel-film-results">
                  {(
                    (a.data.films || []) as {
                      id: string;
                      name: string;
                      prompt: { ru: string; en: string };
                      clip: CinemaClip;
                    }[]
                  ).map((f) => (
                    <div key={f.id}>
                      <strong>{guestName(v, f.id, l) || f.name}</strong>
                      <span>{f.prompt[l]}</span>
                      <small>
                        {f.clip.solved ? '✓ ' : ''}
                        {f.clip.guess || t('Без ответа', 'No answer')}
                      </small>
                      {f.id === v.you && !f.clip.solved && !!f.clip.guess && !f.clip.reviewed && (
                        <button onClick={() => act({ kind: 'accept' })}>
                          {t('Это верный синоним', 'Accept this synonym')}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </section>
      {movement && (
        <div className="hotel-touch-controls">
          <div className="hotel-dpad">
            <button aria-label={t('Вперёд', 'Forward')} {...hold('z', -1)}>
              ↑
            </button>
            <button aria-label={t('Влево', 'Left')} {...hold('x', -1)}>
              ←
            </button>
            <button aria-label={t('Назад', 'Back')} {...hold('z', 1)}>
              ↓
            </button>
            <button aria-label={t('Вправо', 'Right')} {...hold('x', 1)}>
              →
            </button>
          </div>
          {a.gameId === 'ricochet' && (
            <button className="hotel-touch-fire" {...hold('held', true)}>
              {t('ОГОНЬ', 'FIRE')}
            </button>
          )}
        </div>
      )}
    </>
  );
}

function Results({
  replay,
  view: v,
  locale: l,
  onContinue,
  onReplay,
  onMenu,
  online,
}: {
  view: HotelView;
  locale: Locale;
  onContinue: () => void;
  replay?: ReactNode;
  onReplay: () => void;
  onMenu: () => void;
  online: boolean;
}) {
  const t = (ru: string, en: string) => word(l, ru, en),
    final = v.phase === 'finished',
    round = v.phase === 'round-result',
    def = gameDefinition(v.arena.gameId),
    last = v.results.at(-1)!;
  const sorted = [...v.roster].sort(
    (a, b) =>
      (round ? last?.points[b.participantId] || 0 : v.scores[b.participantId]) -
      (round ? last?.points[a.participantId] || 0 : v.scores[a.participantId]),
  );
  const coop = v.results.filter((r) => gameDefinition(r.gameId).cooperative),
    success = coop.filter((r) => r.success).length;
  const coopTrials = [...new Set(coop.map((r) => r.gameId))];
  const coopPassed = coopTrials.filter((id) => {
    const list = coop.filter((r) => r.gameId === id);
    return list.filter((r) => r.success).length >= Math.ceil((list.length * 2) / 3);
  }).length;
  const competitive = v.results.some((r) => !gameDefinition(r.gameId).cooperative);
  const max = Math.max(...Object.values(v.scores));
  const winners = sorted.filter((p) => Math.abs(v.scores[p.participantId] - max) < 0.0001);
  return (
    <section className={`hotel-phase-panel hotel-results ${round && v.arena.gameId === 'second-take' && v.arena.events.some((event) => event.type === 'saw') ? 'hotel-saw-impact-result' : ''}`}>
      <p className="hotel-eyebrow">
        {final
          ? t('НАСТУПИЛО УТРО', 'MORNING HAS COME')
          : round
            ? t('РАУНД ОКОНЧЕН', 'ROUND COMPLETE')
            : t('ИСПЫТАНИЕ ПРОЙДЕНО', 'TRIAL COMPLETE')}
      </p>
      <h2>
        {final
          ? competitive
            ? winners.length === 1
              ? winners[0].participantId === v.you
                ? t('Вы побеждаете', 'You win')
                : `${guestName(v, winners[0].participantId, l)} ${t('побеждает', 'wins')}`
              : t('Несколько гостей набрали поровну очков', 'Several guests tied for first place')
            : coopPassed === coopTrials.length
              ? t('Вы спасли этот вечер', 'You saved the evening')
              : t('Отель ждёт реванша', 'The hotel awaits a rematch')
          : def.cooperative
            ? last.success
              ? t('Спектакль спасён', 'The show is saved')
              : t('Занавес упал слишком рано', 'The curtain fell too soon')
            : round
              ? t('Отель всё подсчитал', 'The hotel counted everything')
              : def.name[l]}
      </h2>
      {(!def.cooperative || final) && competitive && (
        <ol className="hotel-scoreboard">
          {sorted.map((p, i) => (
            <li key={p.participantId} className={p.participantId === v.you ? 'you' : ''}>
              <span className="hotel-place">{i + 1}</span>
              <i style={{ background: COLORS[p.seatIndex % 6] }} />
              <span>
                {guestName(v, p.participantId, l)}
                <small>
                  {p.controller.kind === 'bot'
                    ? t('Компьютерный гость', 'Computer guest')
                    : t('Гость отеля', 'Hotel guest')}
                </small>
              </span>
              <strong>
                {(round ? last.points[p.participantId] || 0 : v.scores[p.participantId]).toFixed(1)}
                <small>{t('очков', 'points')}</small>
              </strong>
            </li>
          ))}
        </ol>
      )}
      {def.cooperative && !final && (
        <p>
          {last.success
            ? t(
                'Каждый внёс свою часть. Личных очков здесь нет — это общий результат.',
                'Everyone played a part. This is a shared result, without individual points.',
              )
            : t(
                'Все возвращаются в следующем раунде. Обсудите, где не хватило подсказки.',
                'Everyone returns next round. Talk about the cue that went missing.',
              )}
        </p>
      )}
      {final && coop.length > 0 && (
        <div className="hotel-ending">
          <strong>
            {t('Общий финал', 'Shared ending')}:{' '}
            {coopPassed === coopTrials.length
              ? t('Гости встречают рассвет', 'The guests greet the dawn')
              : coopPassed > 0
                ? t('Отель отпускает неохотно', 'The hotel reluctantly lets you go')
                : t('Ваша бронь продлена', 'Your reservation has been extended')}
          </strong>
          <p>
            {coopPassed}/{coopTrials.length}{' '}
            {t('общих испытаний зачтено', 'cooperative trials passed')} · {success}/{coop.length}{' '}
            {t('удачных раундов', 'successful rounds')}
          </p>
        </div>
      )}
      {final ? (
        <div className="hotel-result-actions">
          {replay ?? <button className="hotel-primary" onClick={onReplay}>
            {online ? t('К комнатам', 'Back to rooms') : t('Ещё один вечер', 'One more evening')}
          </button>}
          <button className="hotel-secondary" onClick={onMenu}>
            {online ? t('К комнатам', 'Back to rooms') : t('В меню', 'Menu')}
          </button>
        </div>
      ) : (
        <>
          <button className="hotel-primary" disabled={v.ready.includes(v.you)} onClick={onContinue}>
            {v.ready.includes(v.you)
              ? t('Ждём друзей…', 'Waiting for friends…')
              : t('Продолжить', 'Continue')}
          </button>
          <small className="hotel-ready-count">
            {t('Следующая сцена через', 'Next scene in')} {Math.max(0, Math.ceil(10 - v.phaseTime))}
          </small>
        </>
      )}
    </section>
  );
}
