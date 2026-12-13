import { forwardRef, useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode, RefObject } from 'react';
import type { CommandPayload, Locale, PlayerView } from '../core/types';
import { getLevel } from '../core/level';
import { KnockScene } from './KnockScene';
import { KnockAudio } from './audio';
import { KnockConnection } from './network';
import type { ConnectionState } from './network';
import { DEFAULT_SCENE_SETTINGS } from './sceneTypes';
import type { KnockControlInput, SceneAction, SceneContextStatus, SceneHandle, SceneSettings, SceneStats, SoundCaption, SoundTestKind } from './sceneTypes';
import { CARRY_FEEDBACK, copy, crewName, formatMissionTime, KNOCK_ACTION_COPY, label, lessonCopy, noticeText, PROMPTS } from './copy';
import { KnockLobby, RoutePlan } from './Lobby';
import { HudIcon } from './HudIcon';
import { lessonGuidance, recentSnag, type Snag } from './lessonGuidance';
import { helpSignals } from './helpSignals';
import { createMenuKeyboard } from './menuKeyboard';
import type { KnockFriend, KnockRoom, PortalRequest } from './Lobby';
import './knock-first.css';

interface Preferences extends SceneSettings { hudScale: number; crosshair: number; touch: boolean }
const STORE = 'iva.knock-first.preferences.v1';
function readPreferences(language: Locale): Preferences {
  const defaults: Preferences = { ...DEFAULT_SCENE_SETTINGS, language, hudScale: 100, crosshair: 1, touch: false };
  try {
    const stored = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Record<string, unknown>;
    // The old capture-error fallback persisted drag mode. Every desktop entry
    // now retries ordinary capture; a transient denial never changes this preference.
    for (const key of ['reducedMotion', 'softEcho', 'contrast', 'muted', 'mono', 'quietAudio', 'captions'] as const) if (typeof stored[key] === 'boolean') defaults[key] = stored[key];
    for (const [key, low, high] of [['sensitivity', 0.2, 3], ['fov', 52, 74], ['volume', 0, 1], ['hudScale', 80, 130], ['crosshair', 0.7, 2]] as const) if (typeof stored[key] === 'number' && Number.isFinite(stored[key])) defaults[key] = Math.max(low, Math.min(high, stored[key]));
    if (stored.quality === 'high' || stored.quality === 'low') defaults.quality = stored.quality;
    if (stored.language === 'ru' || stored.language === 'en') defaults.language = stored.language;
  } catch { /* Settings are optional; a damaged local preference never prevents a mission. */ }
  return defaults;
}
const timeLabel = formatMissionTime;
const MARK_CHOICES = [['here', 'Сюда', 'This way', '↗'], ['battery', 'Батарея', 'Battery', '▰'], ['danger', 'Опасно', 'Danger', '!'], ['handle', 'Возьми ручку', 'Take the handle', '⌁'], ['help', 'Нужна помощь', 'Need help', '+']] as const;

function Dialog({ title, onClose, children, language, initialFocus, keyboardHint = true }: { title: string; onClose: () => void; children: ReactNode; language: Locale; initialFocus?: string; keyboardHint?: boolean }) {
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const root = dialog.current; root?.querySelector<HTMLElement>(initialFocus ?? 'button,input,select')?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
      if (e.key !== 'Tab' || !root) return;
      const items = [...root.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]),select:not([disabled]),[tabindex="0"]')].filter(el => el.getClientRects().length);
      if (!items.length) return;
      if (e.shiftKey && document.activeElement === items[0]) { e.preventDefault(); items.at(-1)?.focus(); }
      else if (!e.shiftKey && document.activeElement === items.at(-1)) { e.preventDefault(); items[0].focus(); }
    };
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('keydown', key); previous?.focus(); };
  }, [onClose, initialFocus]);
  return <div className="kf-modal-shade"><div className="kf-dialog" ref={dialog} role="dialog" aria-modal="true" aria-label={title}><div className="kf-section-title"><h2>{title}</h2><button className="kf-close" aria-label={copy(language, 'Закрыть', 'Close')} onClick={onClose}>×</button></div>{children}{keyboardHint && <p className="kf-menu-hint">{copy(language, 'Tab — поле · E — готово · Esc — назад', 'Tab — field · E — done · Esc — back')}</p>}</div></div>;
}

function HearingPanel({ settings, setSettings, language, audio }: { settings: Preferences; setSettings: (p: Preferences) => void; language: Locale; audio: KnockAudio }) {
  const [last, setLast] = useState('');
  const t = (ru: string, en: string) => copy(language, ru, en);
  const test = async (kind: SoundTestKind) => {
    await audio.unlock(); await audio.test(kind);
    setLast(kind === 'left' ? t('← Шаги слева · близко', '← Footsteps left · near') : kind === 'door' ? t('↑ За дверью · приглушённо', '↑ Behind a door · muffled') : t('↑ Стук в соседней комнате · громко', '↑ Knock next door · loud'));
  };
  return <div className="kf-hearing"><p>{t('Откуда звук? Проверьте три сигнала. Направленные подписи передают те же сведения при выключенном звуке.', 'Where is the sound? Try three signals. Directional captions give the same information with sound muted.')}</p><div className="kf-hearing-tests">
    <button className="kf-button" onClick={() => void test('left')}>← {t('Шаги слева', 'Steps on the left')}</button><button className="kf-button" onClick={() => void test('door')}>↑ {t('За дверью', 'Behind a door')}</button><button className="kf-button" onClick={() => void test('neighbour')}>↑ {t('Соседняя комната', 'Next room')}</button>
  </div><div className="kf-caption-preview" role="status">{last || t('Нажмите на сигнал', 'Choose a signal')}</div>
    <label className="kf-check"><input type="checkbox" checked={settings.muted} onChange={e => setSettings({ ...settings, muted: e.target.checked })} />{t('Без звука', 'Mute')}</label>
    <label className="kf-check"><input type="checkbox" checked={settings.mono} onChange={e => setSettings({ ...settings, mono: e.target.checked })} />{t('Моно вместо стерео', 'Mono instead of stereo')}</label>
    <label className="kf-check"><input type="checkbox" checked={settings.captions} onChange={e => setSettings({ ...settings, captions: e.target.checked })} />{t('Направленные подписи', 'Directional captions')}</label>
    <label className="kf-check"><input type="checkbox" checked={settings.quietAudio} onChange={e => setSettings({ ...settings, quietAudio: e.target.checked })} />{t('Тихий режим · мягче резкие звуки', 'Quiet mode · softer sudden sounds')}</label>
  </div>;
}

function PreferencesPanel({ settings, update, language, audio }: { settings: Preferences; update: (p: Preferences) => void; language: Locale; audio: KnockAudio }) {
  const t = (ru: string, en: string) => copy(language, ru, en);
  return <div className="kf-preferences"><fieldset><legend>{t('Вид и управление', 'View and controls')}</legend>
    <label>{t('Чувствительность', 'Sensitivity')}<output>{settings.sensitivity.toFixed(1)}</output><input type="range" min="0.2" max="3" step="0.1" value={settings.sensitivity} onChange={e => update({ ...settings, sensitivity: Number(e.target.value) })} /></label>
    <label>{t('Поле зрения', 'Field of view')}<output>{settings.fov}°</output><input type="range" min="52" max="74" value={settings.fov} onChange={e => update({ ...settings, fov: Number(e.target.value) })} /></label>
    <label>{t('Размер интерфейса', 'HUD scale')}<output>{settings.hudScale}%</output><input type="range" min="80" max="130" value={settings.hudScale} onChange={e => update({ ...settings, hudScale: Number(e.target.value) })} /></label>
    <label>{t('Размер прицела', 'Reticle size')}<input type="range" min="0.7" max="2" step="0.1" value={settings.crosshair} onChange={e => update({ ...settings, crosshair: Number(e.target.value) })} /></label>
    <label>{t('Качество', 'Quality')}<select value={settings.quality} onChange={e => update({ ...settings, quality: e.target.value as Preferences['quality'] })}><option value="high">{t('Высокое', 'High')}</option><option value="low">{t('Экономное', 'Low')}</option></select></label>
    <label className="kf-check"><input type="checkbox" checked={settings.reducedMotion} onChange={e => update({ ...settings, reducedMotion: e.target.checked })} />{t('Уменьшить движение камеры', 'Reduce camera motion')}</label>
    <label className="kf-check"><input type="checkbox" checked={settings.softEcho} onChange={e => update({ ...settings, softEcho: e.target.checked })} />{t('Мягкая яркость эха', 'Soft echo brightness')}</label>
    <label className="kf-check"><input type="checkbox" checked={settings.contrast} onChange={e => update({ ...settings, contrast: e.target.checked })} />{t('Контрастные контуры', 'High-contrast outlines')}</label>
    <label>{t('Язык', 'Language')}<select value={settings.language} onChange={e => update({ ...settings, language: e.target.value as Locale })}><option value="ru">Русский</option><option value="en">English</option></select></label>
  </fieldset><fieldset><legend>{t('Звук', 'Audio')}</legend><label>{t('Громкость', 'Volume')}<input type="range" min="0" max="1" step="0.05" value={settings.volume} onChange={e => update({ ...settings, volume: Number(e.target.value) })} /></label><HearingPanel settings={settings} setSettings={update} language={language} audio={audio} /></fieldset></div>;
}

const TouchControls = forwardRef<HTMLDivElement, { scene: RefObject<SceneHandle | null>; language: Locale; view: PlayerView; onKnock: () => void; onTimer: () => void; onMark: () => void; onMenu: () => void }>(function TouchControls({ scene, language, view, onKnock, onTimer, onMark, onMenu }, ref) {
  const [stick, setStick] = useState({ x: 0, y: 0 }), [run, setRun] = useState(false), [quiet, setQuiet] = useState(false);
  const origin = useRef<{ x: number; y: number; id: number } | null>(null), look = useRef<{ x: number; y: number; id: number } | null>(null);
  const joystick = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!origin.current || origin.current.id !== e.pointerId) return;
    let x = e.clientX - origin.current.x, y = e.clientY - origin.current.y; const scale = Math.max(1, Math.hypot(x, y) / 36); x /= scale; y /= scale;
    setStick({ x, y }); scene.current?.move(x / 36, -y / 36);
  };
  const stop = () => { origin.current = null; setStick({ x: 0, y: 0 }); scene.current?.move(0, 0); };
  return <div className="kf-touch" ref={ref}>
    <div className="kf-look-pad" aria-label={copy(language, 'Обзор', 'Look around')} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); look.current = { x: e.clientX, y: e.clientY, id: e.pointerId }; }} onPointerMove={e => { if (look.current?.id === e.pointerId) { scene.current?.look(e.clientX - look.current.x, e.clientY - look.current.y); look.current = { x: e.clientX, y: e.clientY, id: e.pointerId }; } }} onPointerUp={() => { look.current = null; }} onPointerCancel={() => { look.current = null; }} />
    <div className="kf-stick" aria-label={copy(language, 'Движение', 'Move')} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); origin.current = { x: e.clientX, y: e.clientY, id: e.pointerId }; joystick(e); }} onPointerMove={joystick} onPointerUp={stop} onPointerCancel={stop}><span style={{ transform: `translate(${stick.x}px,${stick.y}px)` }} /></div>
    <div className="kf-touch-modes"><button aria-pressed={run} onClick={() => { setRun(!run); scene.current?.setRun(!run); }}>{copy(language, 'Бег', 'Run')}</button><button aria-pressed={quiet} onClick={() => { setQuiet(!quiet); scene.current?.setQuiet(!quiet); }}>{copy(language, 'Тихо', 'Quiet')}</button><button onClick={onMenu}>{copy(language, 'Меню', 'Menu')}</button></div>
    <div className="kf-touch-actions"><button className="kf-touch-knock" onClick={onKnock} disabled={view.self.knockReadyIn > 0}>{label(KNOCK_ACTION_COPY[view.knockKind], language)}</button><button className={`kf-touch-hand ${view.prompt.duration ? 'hold' : ''}`} disabled={view.prompt.type === 'none'} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); scene.current?.setInteract(true); }} onPointerUp={() => scene.current?.setInteract(false)} onPointerCancel={() => scene.current?.setInteract(false)}>{view.prompt.type === 'none' ? copy(language, 'Действие', 'Action') : label(PROMPTS[view.prompt.type], language)}{view.prompt.duration ? <small>{copy(language, 'удерживать', 'hold')}</small> : null}</button><button onClick={onTimer} disabled={!view.self.timer}>{copy(language, 'Таймер', 'Timer')} {view.self.timer ? '1' : '0'}</button><button onClick={onMark}>{copy(language, 'Метка', 'Mark')}</button></div>
  </div>;
});

export function KnockFirst({ room, userId, friends = [], language, request, refresh, onExit, onChooseMission, resultActions, renderGuestLink }: {
  room: KnockRoom; userId: string; friends?: KnockFriend[]; language: Locale; request: PortalRequest; refresh: () => Promise<void>; onExit: () => void; onChooseMission: () => void;
  resultActions?: (language: Locale) => ReactNode;
  renderGuestLink?: (language: Locale) => ReactNode;
}) {
  const [settings, setSettings] = useState(() => readPreferences(language)), settingsRef = useRef(settings); settingsRef.current = settings;
  const uiRoot = useRef<HTMLDivElement>(null);
  const keyboardContext = useRef<Parameters<typeof createMenuKeyboard>[0]>(() => null);
  const lang = settings.language, t = (ru: string, en: string) => copy(lang, ru, en);
  const [snag, setSnag] = useState<Snag | null>(null);
  const [view, setView] = useState<PlayerView | null>(null), viewRef = useRef<PlayerView | null>(null);
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const [menu, setMenu] = useState<'none' | 'settings' | 'hearing' | 'map' | 'marks'>('none');
  const [controlled, setControlled] = useState(false), [context, setContext] = useState<SceneContextStatus>('ready');
  const contextWasLost = useRef(false);
  const [notice, setNotice] = useState(''), [captions, setCaptions] = useState<SoundCaption[]>([]), [stats, setStats] = useState<SceneStats | null>(null);
  const [rematchBusy, setRematchBusy] = useState(false), rematchPending = useRef(false);
  const scene = useRef<SceneHandle | null>(null), net = useRef<KnockConnection | null>(null);
  const audio = useRef<KnockAudio | null>(null), commandFeedback = useRef(0);
  const activeMatch = !!room.matchId && (room.state === 'playing' || room.state === 'finished');
  const resumeAfterMenu = useRef(false);
  const controlState = useRef({ controlled, context, connection }); controlState.current = { controlled, context, connection };
  const openMenu = useCallback((next: Exclude<typeof menu, 'none'>) => {
    resumeAfterMenu.current = controlState.current.controlled;
    setMenu(next);
  }, []);
  const closeMenu = useCallback(() => {
    setMenu('none');
    const resume = resumeAfterMenu.current; resumeAfterMenu.current = false;
    const state = controlState.current;
    if (resume && !document.hidden && state.context === 'ready' && state.connection === 'connected'
      && viewRef.current && viewRef.current.phase !== 'finished') {
      setControlled(true); scene.current?.requestControl();
    }
  }, []);
  useEffect(() => { try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch { /* A private or full browser store must not interrupt play. */ } }, [settings]);
  useEffect(() => {
    document.body.classList.add('kf-active');
    const ownAudio = new KnockAudio(() => settingsRef.current, caption => setCaptions(previous => [...previous.filter(c => c.id !== caption.id).slice(-3), caption]));
    audio.current = ownAudio;
    return () => { document.body.classList.remove('kf-active'); ownAudio.dispose(); if (audio.current === ownAudio) audio.current = null; };
  }, []);
  useEffect(() => { audio.current?.updateSettings(); }, [settings]);
  useEffect(() => {
    setNotice(''); setCaptions([]); viewRef.current = null; setView(null); setSnag(null); setControlled(false);
    if (!activeMatch || !room.matchId) return;
    const channel = new KnockConnection(room.roomId, room.matchId, next => {
      viewRef.current = next;
      setView(next);
      setSnag(previous => recentSnag(next, previous));
    }, setConnection, code => {
      // A successful rematch replaces the finished room while its old socket
      // is still unwinding. That old scope cannot report a new-game failure.
      if (code === 'MATCH_NOT_STARTED' && (rematchPending.current || viewRef.current?.phase === 'finished')) return;
      setNotice(noticeText(code, settingsRef.current.language));
    });
    net.current = channel; channel.start();
    return () => { channel.close(); if (net.current === channel) net.current = null; };
  }, [activeMatch, room.roomId, room.matchId]);
  useEffect(() => {
    const blur = () => { resumeAfterMenu.current = false; setControlled(false); net.current?.neutral(); scene.current?.releaseControl(); };
    const hidden = () => { if (document.hidden) blur(); };
    window.addEventListener('blur', blur); document.addEventListener('visibilitychange', hidden);
    return () => { window.removeEventListener('blur', blur); document.removeEventListener('visibilitychange', hidden); };
  }, []);
  useEffect(() => { if (menu !== 'none') { net.current?.neutral(); scene.current?.releaseControl(); setControlled(false); } }, [menu]);
  useEffect(() => { if (connection !== 'connected') resumeAfterMenu.current = false; }, [connection]);
  useEffect(() => { if (!notice) return; const timer = setTimeout(() => setNotice(''), 4000); return () => clearTimeout(timer); }, [notice]);
  useEffect(() => { const timer = setInterval(() => setCaptions(prev => prev.filter(c => c.until > performance.now())), 250); return () => clearInterval(timer); }, []);
  useEffect(() => { if (view?.phase === 'finished') { setControlled(false); setMenu('none'); scene.current?.releaseControl(); void refresh(); } }, [view?.phase, refresh]);
  const command = useCallback((payload: CommandPayload, expectedRevision?: number) => {
    const channel = net.current, givesFeedback = payload.type !== 'hand' || payload.down;
    // Releasing E cancels a hold; it does not make an unsuccessful E press succeed.
    const feedback = givesFeedback ? ++commandFeedback.current : commandFeedback.current;
    if (givesFeedback) setNotice('');
    void channel?.command(payload, expectedRevision).then(receipt => {
      if (givesFeedback && net.current === channel && feedback === commandFeedback.current && viewRef.current?.phase !== 'finished' && !receipt.ok) setNotice(noticeText(receipt.code, settingsRef.current.language));
    }).catch(error => {
      if (givesFeedback && net.current === channel && feedback === commandFeedback.current && viewRef.current?.phase !== 'finished' && error instanceof Error && error.message !== 'CLOSED') setNotice(noticeText(error.message, settingsRef.current.language));
    });
  }, []);
  const input = useCallback((value: KnockControlInput) => {
    net.current?.input({ ...value, moveX: Math.cos(value.yaw) * value.moveX - Math.sin(value.yaw) * value.moveZ, moveZ: -Math.sin(value.yaw) * value.moveX - Math.cos(value.yaw) * value.moveZ, hand: value.interact });
  }, []);
  const action = useCallback((kind: SceneAction, down = true) => {
    if (kind === 'interact') { command({ type: 'hand', down }); return; }
    if (!down) return;
    if (kind === 'knock') command({ type: viewRef.current?.self.carrying ? 'call' : 'knock' });
    else if (kind === 'timer') command({ type: 'placeTimer' });
    else if (kind === 'map') openMenu('map');
    else if (kind === 'mark') openMenu('marks');
    else if (kind === 'pause') { setControlled(false); scene.current?.releaseControl(); }
  }, [command, openMenu]);
  const enter = () => {
    // Keep requestPointerLock inside the actual click/key gesture.
    setControlled(true); setMenu('none'); scene.current?.requestControl();
    void audio.current?.unlock(); void scene.current?.unlockAudio();
    if (!settingsRef.current.captions && (settingsRef.current.muted || settingsRef.current.volume === 0)) setSettings(previous => ({ ...previous, captions: true }));
    if (view?.tutorial?.step === 0) command({ type: 'tutorial', action: 'sound' });
    if (view?.phase === 'preparation' && !view.team.find(member => member.id === view.self.id)?.ready) command({ type: 'ready' });
    if (view?.paused) command({ type: 'pause', paused: false });
  };
  const contextChanged = useCallback((state: SceneContextStatus) => {
    setContext(state);
    if (state === 'lost' || state === 'unavailable') {
      resumeAfterMenu.current = false;
      contextWasLost.current = true;
      setControlled(false); net.current?.neutral(); net.current?.suspend();
    } else if (state === 'ready' && contextWasLost.current) { contextWasLost.current = false; net.current?.resume(); }
  }, []);
  const toggleLocale = () => setSettings(previous => ({ ...previous, language: previous.language === 'ru' ? 'en' : 'ru' }));
  const caption = useCallback((value: SoundCaption) => setCaptions(previous => [...previous.filter(c => c.id !== value.id && !(c.label === value.label && c.direction === value.direction && c.vertical === value.vertical && c.occluded === value.occluded && c.strength === value.strength)).slice(-3), value]), []);
  const pointer = useCallback((locked: boolean) => { if (!locked && settingsRef.current.pointerLock && !settingsRef.current.touch) setControlled(false); }, []);
  const pointerUnavailable = useCallback(() => {
    setNotice(copy(settingsRef.current.language, 'Мышь — обзор · Esc — меню', 'Mouse — look · Esc — menu'));
  }, []);
  const result = view?.outcome;
  const initialSceneLoad = context === 'restoring' && !contextWasLost.current;
  const lessonResult = result?.reason === 'tutorialSkipped' ? 'skipped' : result?.reason === 'tutorialComplete' ? 'complete' : null;
  const heldBattery = view?.batteries.find(battery => battery.id === view.self.carrying);
  const otherHolder = heldBattery?.holders.find(holder => holder && holder !== view?.self.id);
  const otherCarrier = view?.team.find(member => member.id === otherHolder);
  const carryFeedback = heldBattery?.obstruction ? label(CARRY_FEEDBACK[heldBattery.obstruction], lang)
    : heldBattery ? otherHolder ? `${t('Вторая рукоять: ', 'Other handle: ')}${otherCarrier ? crewName(otherCarrier, lang) : t('Напарник', 'Partner')}` : t('Свободна дальняя рукоять', 'Far handle is free') : '';
  const tutorialSenses = view?.tutorial?.step === 0;
  const touchLesson: [string, string][] = [
    ['Включите звук или подписи.', 'Enable sound or captions.'],
    ['Включите «Тихо» и пройдите несколько шагов.', 'Enable Quiet and take a few steps.'],
    ['Подойдите к трубе и нажмите «Ударить по трубе».', 'Approach the pipe and tap Strike the pipe.'],
    ['Найдите дверь и нажмите «Открыть».', 'Find the door and tap Open.'],
    ['Пройдите через проём. Справа — обзор.', 'Walk through. Look with the right side.'],
    ['Возьмите рукоять. Метка → «Возьми ручку».', 'Take a handle. Mark → Take the handle.'],
    ['Нажмите «Отпустить рукоять».', 'Tap Release handle.'],
    ['Подойдите к боту и удерживайте «Помочь».', 'Approach the bot and hold Help.'],
    ['Постучите по стене и посмотрите на эхо.', 'Knock on a wall and watch the echo.'],
    ['Подойдите к трубе и ударьте ещё раз.', 'Approach the pipe and strike again.'],
  ];
  const guide = view && !snag ? lessonGuidance(view, lang) : null;
  const lesson = view ? lessonCopy(view, !!snag) : null;
  const guidedTutorial = view?.tutorial?.soloDistance !== undefined;
  const objectiveSockets = guidedTutorial ? [view?.sockets.find(Boolean) ?? null] : view?.sockets ?? [];
  const activeMarks = view?.marks.filter(mark => mark.expiresAt > view.time).slice(-3) ?? [];
  const help = view ? helpSignals(view, lang) : [];
  const nearestHelp = view?.self.status === 'active' && (!view.tutorial || view.tutorial.completed) ? help[0] : undefined;
  const soundOn = !settings.muted && settings.volume > 0;
  const toggleSound = () => {
    if (!soundOn) void scene.current?.unlockAudio();
    setSettings(previous => ({ ...previous, muted: soundOn, volume: !soundOn && previous.volume === 0 ? 0.75 : previous.volume }));
  };
  const onRematch = async () => {
    if (rematchPending.current) return;
    rematchPending.current = true; setRematchBusy(true);
    try { await request(`/rooms/${room.roomId}/rematch`, { expectedRevision: room.revision }); await refresh(); }
    catch { setNotice(t('Обновите комнату и повторите', 'Refresh the room and retry')); }
    finally { rematchPending.current = false; setRematchBusy(false); }
  };
  keyboardContext.current = () => {
    if (!view || controlled && menu === 'none' && !result && context === 'ready' && connection === 'connected') return null;
    const panel = uiRoot.current?.querySelector<HTMLElement>(menu !== 'none' ? '.kf-dialog' : result ? '.kf-result' : context !== 'ready' ? '.kf-recovery' : connection !== 'connected' ? '.kf-network' : '.kf-return-panel');
    if (!panel) return null;
    return { panel, numbered: menu === 'marks',
      cancel: menu !== 'none' ? closeMenu : result ? onChooseMission : tutorialSenses || context !== 'ready' || connection !== 'connected' ? onExit : enter,
      confirm: menu === 'map' || menu === 'settings' || menu === 'hearing' ? closeMenu : undefined };
  };
  useEffect(() => {
    const keys = createMenuKeyboard(() => keyboardContext.current());
    window.addEventListener('keydown', keys.down, true); window.addEventListener('keyup', keys.up, true); window.addEventListener('blur', keys.reset);
    return () => { window.removeEventListener('keydown', keys.down, true); window.removeEventListener('keyup', keys.up, true); window.removeEventListener('blur', keys.reset); };
  }, []);
  return <div ref={uiRoot} className={`kf ${activeMatch ? 'kf-match' : 'kf-room'} ${controlled && menu === 'none' ? 'kf-controlled' : ''} ${settings.reducedMotion ? 'kf-reduced' : ''}`} style={{ '--kf-hud': settings.hudScale / 100, '--kf-reticle': settings.crosshair, '--kf-team-count': view?.team.length ?? 2 } as CSSProperties}>
    {!activeMatch ? <KnockLobby room={room} userId={userId} friends={friends} guestLink={renderGuestLink?.(lang)} language={lang} request={request} refresh={refresh} onExit={onExit} onLanguage={toggleLocale} onSound={() => openMenu('hearing')} /> : <>
      {view && <KnockScene ref={scene} view={view} settings={settings} enabled={controlled && menu === 'none' && connection === 'connected' && context === 'ready' && view.phase !== 'finished'} onInput={input} onAction={action} onPointerLockChange={pointer} onPointerLockUnavailable={pointerUnavailable} onContextStatus={contextChanged} onCaption={caption} onStats={setStats} />}
      {!view ? <div className="kf-loading"><div className="kf-loader" /><p>{t('Проверяем лифт…', 'Checking the lift…')}</p><button className="kf-button" onClick={onExit}>{t('Вернуться в комнату', 'Back to rooms')}</button></div> : <>
        <div className="kf-hud-top"><div className={`kf-reserve ${view.remaining < 60 ? 'urgent' : ''}`}><small>{view.phase === 'preparation' ? t('ДО СПУСКА', 'UNTIL DESCENT') : t('РЕЗЕРВ', 'RESERVE')}</small><strong>{timeLabel(view.phase === 'preparation' ? view.preparationRemaining : view.remaining)}</strong><div className="kf-reserve-bar"><i style={{ width: `${Math.max(0, view.remaining / 840 * 100)}%` }} /></div></div>
          <div className="kf-objective"><span className="kf-sockets">{objectiveSockets.map((socket, i) => <i key={i} className={socket ? 'filled' : ''} />)}<b>{objectiveSockets.filter(Boolean).length}/{objectiveSockets.length}</b></span><strong>{guidedTutorial ? t('Принесите учебную батарею в лифт', 'Bring a training battery to the lift') : view.sockets.every(Boolean) ? t('Вернитесь в лифт', 'Return to the lift') : view.sockets.some(Boolean) ? t('Доставьте вторую батарею', 'Deliver the second battery') : t('Доставьте две батареи', 'Deliver two batteries')}</strong><small>{getLevel(view.levelId).name[lang]} · {getLevel(view.levelId).zones.find(z => z.id === view.self.zoneId)?.name[lang]}</small></div>
          <div className="kf-hud-buttons">
            <button aria-label={t('Схема комплекса', 'Complex map')} title={t('Схема комплекса', 'Complex map')} onClick={() => openMenu('map')}><HudIcon kind="map" /></button>
            <button aria-label={t('Настройки', 'Settings')} title={t('Настройки', 'Settings')} onClick={() => openMenu('settings')}><HudIcon kind="settings" /></button>
            <button aria-label={soundOn ? t('Выключить звук', 'Mute sound') : t('Включить звук', 'Enable sound')}
              title={soundOn ? t('Выключить звук', 'Mute sound') : t('Включить звук', 'Enable sound')}
              aria-pressed={soundOn} onClick={toggleSound}><HudIcon kind="audio" muted={!soundOn} /></button>
          </div>
        </div>
        <div className="kf-team-strip">{view.team.map(m => <div key={m.id} className={`kf-team-seat seat-${m.seatIndex} ${m.status}`}><span className="kf-team-dot" /><strong>{crewName(m, lang)}</strong>{(m.kind === 'bot' || m.assistant) && <small>{t('бот', 'bot')}</small>}<span>{m.status === 'downed' ? `${Math.ceil(m.downedRemaining)}s` : m.status === 'returning' ? '↩' : m.inLift ? '⌂' : m.carrying ? '▰' : m.connected ? '·' : '…'}</span></div>)}</div>
        {activeMarks.length > 0 && <aside className="kf-team-log" role="log" aria-live="polite" aria-label={t('Команды команде', 'Crew signals')}>{activeMarks.map(mark => {
          const sender = view.team.find(member => member.id === mark.actorId);
          const choice = MARK_CHOICES.find(item => item[0] === mark.kind);
          return <div key={mark.id}><small>{mark.actorId === view.self.id ? t('Вы', 'You') : sender ? crewName(sender, lang) : t('Напарник', 'Partner')} → {t('всей команде', 'whole crew')}</small><strong><span aria-hidden="true">{choice?.[3]}</span>{choice ? choice[lang === 'ru' ? 1 : 2] : t('Метка', 'Signal')}</strong></div>;
        })}</aside>}
        {view.self.status === 'downed' && view.phase !== 'finished' && <aside className="kf-downed"><strong>{t('Вам нужна помощь', 'You need help')}</strong><b>{Math.ceil(view.self.downedRemaining)} {t('с', 's')}</b><p>{t('Вы можете отползти в укрытие.', 'You can crawl to cover.')}</p><button className="kf-button" onClick={() => command({ type: 'mark', kind: 'help' })}>{t('Позвать на помощь', 'Call for help')}</button></aside>}
        {view.self.status === 'returning' && <div className="kf-returning"><strong>{t('Маяк возвращает вас в лифт', 'Your beacon is returning you to the lift')}</strong><p>{t('Груз остался на месте', 'Your cargo stayed where it fell')}</p></div>}
        {nearestHelp && <section className="kf-tutorial kf-help-guide" aria-label={t('Сигнал помощи', 'Help signal')}>
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 3v14M3 10h14" /></svg>
          <div><h2>{nearestHelp.name}</h2><p>{t('Сигнал помощи', 'Help signal')}</p>
            <small className="kf-lesson-guide"><svg viewBox="0 0 20 20" aria-hidden="true" style={{ transform: `rotate(${nearestHelp.rotation}deg)` }}><path d="M10 2 17 10h-4v8H7v-8H3Z" /></svg>
              {nearestHelp.direction} · {nearestHelp.distance < 1 ? t('рядом', 'nearby') : `${Math.round(nearestHelp.distance)} ${t('м', 'm')}`}</small>
            {nearestHelp.zoneLabel && <small className="kf-help-zone">{nearestHelp.zoneLabel}</small>}
          </div>
        </section>}
        <div className="kf-crosshair" aria-hidden="true">+</div>
        {(view.prompt.type !== 'none' || carryFeedback || view.self.hold) && <div className={`kf-action-prompt${view.self.carrying ? ' carrying' : ''}`}>{!settings.touch && view.prompt.type !== 'none' && view.prompt.label !== 'doorMoving' && <span className="kf-key">E</span>}<div>{view.prompt.type !== 'none' && <strong>{view.prompt.type === 'door'
          ? view.prompt.label === 'doorMoving' ? t('Дверь движется', 'Door moving')
            : view.prompt.label === 'openDoor' ? t('Открыть дверь', 'Open door') : t('Закрыть дверь', 'Close door')
          : label(PROMPTS[view.prompt.type], lang)}</strong>}{view.prompt.duration && <small>{t('Удерживайте', 'Hold')} {view.prompt.duration} {t('с', 's')}</small>}{carryFeedback && <small className={`kf-carry-feedback ${heldBattery?.obstruction ? 'obstructed' : ''}`} role="status">{carryFeedback}</small>}</div>{view.self.hold && <div className="kf-hold-progress"><i style={{ width: `${view.self.hold.progress / view.self.hold.duration * 100}%` }} /></div>}</div>}
        {view.self.notice && noticeText(view.self.notice, lang) !== notice && <div className="kf-world-notice" role="status">{noticeText(view.self.notice, lang)}</div>}
        <div className="kf-hud-bottom"><div className="kf-body-status"><span>{view.self.carrying ? t('Рукоять занята', 'Holding a handle') : t('Руки свободны', 'Hands free')}</span><div className="kf-stamina"><i style={{ width: `${view.self.stamina / 5.5 * 100}%` }} /></div><small>{t('Бег', 'Sprint')} · {t('Возвраты в лифт: ', 'Lift returns: ')}{view.charges}</small></div>
          {!settings.touch && <div className="kf-keyboard-hints"><span><kbd>Q</kbd>{label(KNOCK_ACTION_COPY[view.knockKind], lang)}{view.self.knockReadyIn > 0 && ` · ${view.self.knockReadyIn.toFixed(1)}`}</span><span><kbd>F</kbd>{t('Таймер', 'Timer')} {view.self.timer ? '1' : '0'}</span><button onClick={() => openMenu('marks')}><kbd>G</kbd>{t('Метка', 'Mark')}</button><button onClick={() => { setControlled(false); scene.current?.releaseControl(); }}><kbd>Esc</kbd>{t('Меню', 'Menu')}</button></div>}
        </div>
        {settings.captions && <div className="kf-captions" aria-live="polite">{captions.map(c => <div key={c.id} className={`kf-caption ${c.strength}`}><b>{({ left: '←', right: '→', front: '↑', behind: '↓', near: '◉' })[c.direction]}</b><span>{c.label}<small>{c.occluded ? t('за преградой · ', 'behind an obstacle · ') : ''}{c.vertical === 'above' ? t('выше · ', 'above · ') : c.vertical === 'below' ? t('ниже · ', 'below · ') : ''}{c.strength === 'loud' ? t('громко', 'loud') : c.strength === 'clear' ? t('отчётливо', 'clear') : t('тихо', 'faint')}</small></span></div>)}</div>}
        {settings.touch && controlled && menu === 'none' && <TouchControls scene={scene} language={lang} view={view} onKnock={() => action('knock')} onTimer={() => action('timer')} onMark={() => openMenu('marks')} onMenu={() => { setControlled(false); scene.current?.releaseControl(); }} />}
        {view.tutorial && !view.tutorial.completed && lesson && <section className="kf-tutorial"><span>{String(guidedTutorial && view.tutorial.step >= 9 ? 10 : view.tutorial.step + 1).padStart(2, '0')} / 10</span><div><h2>{lesson[lang === 'ru' ? 0 : 1]}</h2><p>{settings.touch ? touchLesson[Math.min(view.tutorial.step, 9)][lang === 'ru' ? 0 : 1] : lesson[lang === 'ru' ? 2 : 3]}</p>{guide && <small className="kf-lesson-guide"><svg viewBox="0 0 20 20" aria-hidden="true" style={{ transform: guide.action === 'aim' ? undefined : 'rotate(' + guide.rotation + 'deg)' }}>{guide.action === 'aim' ? <g fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="10" cy="10" r="5" /><path d="M10 1v5m0 8v5M1 10h5m8 0h5" /></g> : <path d="M10 2 17 10h-4v8H7v-8H3Z" />}</svg>{guide.label}</small>}</div></section>}
        {view.phase === 'preparation' && controlled && <div className="kf-preparation"><strong>{t('Готовы к спуску: ', 'Ready to descend: ')}{view.team.filter(member => member.ready).length}/{view.team.length}</strong><p>{t('В шкафу два шумовых таймера. Они сработают через 4 секунды после установки.', 'There are two noise timers in the cabinet. Each sounds 4 seconds after placement.')}</p><small>{settings.touch ? t('Готовность можно подтвердить в меню.', 'Confirm readiness in the menu.') : t('Esc — подтвердить готовность в меню.', 'Esc — confirm readiness in the menu.')}</small></div>}
        {view.resumeRemaining > 0 && !view.paused && <div className="kf-recovery"><strong>{t('Вылазка восстановлена', 'Mission restored')}</strong><b>{Math.ceil(view.resumeRemaining)}</b><span>{t('Продолжаем с того же места', 'Continuing where you left off')}</span></div>}
        {!controlled && !result && menu === 'none' && context === 'ready' && connection === 'connected' && <div className="kf-return-panel">
          <p className="kf-eyebrow">{view.phase === 'preparation' ? t('КАБИНА ЛИФТА', 'LIFT CABIN') : t('ВЫЛАЗКА ПРОДОЛЖАЕТСЯ', 'MISSION IN PROGRESS')}</p>
          <h2>{tutorialSenses ? t('Верните питание лифту', 'Restore power to the lift') : view.paused ? t('Практика на паузе', 'Practice paused') : view.phase === 'preparation' ? t('Готовы к спуску?', 'Ready to descend?') : t('Продолжим?', 'Continue?')}</h2>
          <p>{tutorialSenses ? guidedTutorial ? t('Лифт без питания. В обычной вылазке нужны две батареи и вся команда в лифте. В уроке доставьте одну — без спешки и Слушателя.', 'The lift has no power. A regular mission needs two batteries and the whole crew in the lift. In this lesson, deliver one — no rush and no Listener.') : t('Найдите две батареи, принесите их в лифт и вернитесь всей командой. Сейчас попробуем стук, переноску и помощь без опасности.', 'Find two batteries, bring them to the lift and return with the whole crew. First, practise knocking, carrying and helping without danger.') : settings.touch ? t('Левый стик — движение · правая область — обзор · кнопка руки — действие', 'Left stick — move · right area — look · hand button — interact') : t('WASD — движение · мышь — обзор · E — взять или отпустить · Q — стук', 'WASD — move · mouse — look · E — take or release · Q — knock')}</p>
          <div className="kf-return-main-actions"><button className="kf-button primary" onClick={enter}>{tutorialSenses ? t('Начать урок', 'Start lesson') : view.phase === 'preparation' ? t('К спуску готов', 'Ready to descend') : t('Продолжить', 'Continue')} →</button>
          </div>
          <div className="kf-return-options"><button className="kf-text-button" onClick={() => openMenu('settings')}>{t('Настройки', 'Settings')}</button>{view.settings.practice && <button className="kf-text-button" onClick={() => command({ type: 'pause', paused: !view.paused })}>{view.paused ? t('Снять паузу', 'Unpause') : t('Пауза практики', 'Pause practice')}</button>}{view.tutorial && !view.tutorial.completed && <button className="kf-text-button" onClick={() => command({ type: 'tutorial', action: 'skip' })}>{t('Пропустить урок', 'Skip lesson')}</button>}<button className="kf-text-button" onClick={onExit}>{t('К комнатам', 'Rooms')}</button></div>
          <p className="kf-menu-hint">{t('↑↓ — выбор · E / Enter / пробел — подтвердить · Esc — назад', '↑↓ — choose · E / Enter / Space — confirm · Esc — back')}</p>
        </div>}
        {connection !== 'connected' && context === 'ready' && <div className="kf-network" role="status"><strong>{connection === 'superseded' ? t('Вы продолжили в другом окне', 'You continued in another window') : connection === 'closed' ? t('Соединение закрыто', 'Connection closed') : t('Восстанавливаем связь…', 'Reconnecting…')}</strong><span>{t('Ваше место и груз сохранены', 'Your place and cargo are kept')}</span>{connection === 'closed' && <button className="kf-button" onClick={() => location.reload()}>{t('Обновить', 'Reload')}</button>}{connection === 'superseded' && <button className="kf-button" onClick={() => net.current?.reclaim()}>{t('Продолжить здесь', 'Continue here')}</button>}</div>}
        {context !== 'ready' && <div className="kf-recovery" role="status">
          <h2>{initialSceneLoad ? t('Готовим спуск…', 'Preparing the descent…') : context === 'unavailable' ? t('Не удалось открыть 3D', 'Could not open 3D') : t('Восстанавливаем изображение', 'Restoring the image')}</h2>
          <p>{initialSceneLoad ? t('Загружаем комплекс и снаряжение.', 'Loading the complex and equipment.') : t('Проверьте поддержку WebGL 2 и загрузку ресурсов. Ваше место сохранено.', 'Check WebGL 2 support and resource loading. Your place is kept.')}</p>
          {!initialSceneLoad && <button className="kf-button" onClick={() => location.reload()}>{t('Повторить', 'Retry')}</button>}
          <button className="kf-button" onClick={onExit}>{t('Вернуться в комнату', 'Back to rooms')}</button>
        </div>}
        {result && <div className="kf-result"><div className="kf-result-paper"><p className="kf-eyebrow">№ 017 / {lessonResult ? t('ЖУРНАЛ ОБУЧЕНИЯ', 'TRAINING LOG') : t('ЖУРНАЛ СМЕНЫ', 'SHIFT LOG')}</p><span className={`kf-result-seal ${lessonResult ?? result.kind}`}>{lessonResult === 'skipped' ? '↗' : result.kind === 'full' ? '✓' : result.kind === 'partial' ? '◒' : '×'}</span><h1>{lessonResult === 'skipped' ? t('Урок пропущен', 'Lesson skipped') : lessonResult === 'complete' ? t('Урок пройден', 'Lesson complete') : result.kind === 'full' ? t('Все вышли', 'Everyone made it') : result.kind === 'partial' ? t('Вышли не все', 'Partial evacuation') : t('Вылазка прервана', 'Mission interrupted')}</h1><p>{lessonResult === 'skipped' ? t('Вы можете повторить урок или выбрать маршрут обычной вылазки.', 'You can repeat the lesson or choose a regular mission route.') : lessonResult === 'complete' ? guidedTutorial ? t('Вы доставили батарею: сначала волокли сами, затем позвали напарника. В вылазке нужны две батареи и вся команда в лифте.', 'You delivered a battery: dragged it alone, then called a partner. A mission needs two batteries and the whole crew in the lift.') : t('Стук, дверь, две рукояти и помощь — вы проверили каждое действие. Выберите маршрут или повторите урок.', 'You tried knocking, doors, both handles and helping a partner. Choose a route or repeat the lesson.') : getLevel(view.levelId).name[lang]}</p>
          {!lessonResult && <><div className="kf-result-numbers"><div><strong>{result.batteries}/2</strong><span>{t('Батареи', 'Batteries')}</span></div><div><strong>{result.evacuated.length}/{view.team.length}</strong><span>{t('В лифте', 'In the lift')}</span></div><div><strong>{timeLabel(result.remaining)}</strong><span>{t('Остаток', 'Remaining')}</span></div><div><strong>{result.saves}</strong><span>{t('Спасения', 'Rescues')}</span></div></div>
            <ul className="kf-evacuated">{view.team.map(m => <li key={m.id}><span>{result.evacuated.includes(m.id) ? '✓' : '—'}</span>{crewName(m, lang)}{(m.kind === 'bot' || m.assistant) && <small>{t('бот', 'bot')}</small>}<b>{result.evacuated.includes(m.id) ? t('Вернулся', 'Returned') : t('Остался внизу', 'Left below')}</b></li>)}</ul>
            <div className="kf-key-echoes"><h3>{t('Эхо этой смены', 'Echoes of this shift')}</h3>{result.echoes.map(e => <p key={e.id}><time>{timeLabel(e.at)}</time><span>{e.type.toLowerCase().includes('reson') ? t('Сильный удар', 'Resonant strike') : e.type.toLowerCase().includes('reviv') ? t('Напарник поднят', 'Partner rescued') : e.type.toLowerCase().includes('install') ? t('Батарея установлена', 'Battery installed') : t('Сигнал команды', 'Crew signal')}</span>{e.zoneId && <b>{e.zoneId}</b>}</p>)}</div>
          </>}
          <div className="kf-result-actions"><button className={`kf-button ${lessonResult ? 'primary' : ''}`} disabled={rematchBusy} onClick={onChooseMission}>{t('Выбрать вылазку', 'Choose a mission')}</button>{!lessonResult && resultActions ? resultActions(lang) : room.hostPlayerId === userId && <button className={`kf-button ${lessonResult ? '' : 'primary'}`} disabled={rematchBusy} onClick={() => void onRematch()}>{rematchBusy ? t('Готовим комнату…', 'Preparing room…') : lessonResult ? t('Повторить урок', 'Repeat lesson') : t('Ещё одна смена', 'Another shift')} ↻</button>}</div>
        </div></div>}
      </>}
    </>}
    {notice && <div className="kf-notice" role="status">{notice}</div>}
    {menu === 'settings' && audio.current && <Dialog title={t('Настройки вылазки', 'Mission settings')} language={lang} onClose={closeMenu}><PreferencesPanel settings={settings} update={setSettings} language={lang} audio={audio.current} />{stats && <p className="kf-device-note">{stats.width} × {stats.height} · {settings.quality === 'high' ? t('Высокое качество', 'High quality') : t('Экономное качество', 'Low quality')}</p>}</Dialog>}
    {menu === 'hearing' && audio.current && <Dialog title={t('Проверка слуха', 'Hearing check')} language={lang} onClose={closeMenu}><HearingPanel settings={settings} setSettings={setSettings} language={lang} audio={audio.current} /></Dialog>}
    {menu === 'map' && view && <Dialog title={t('Проявленная схема', 'Revealed plan')} language={lang} onClose={closeMenu}><div className="kf-map"><RoutePlan route={view.levelId} discovered={view.discoveredZones} current={view.self.zoneId} viewerYaw={view.self.yaw} viewerPosition={view.self.position} helpMarkers={help} /><div><h3>{t('Секторы батарей', 'Battery sectors')}</h3>{view.objectiveSectors.map((zones, i) => <p key={i} className={view.objectiveCompleted?.[i] ? 'kf-objective-done' : undefined}>{view.objectiveCompleted?.[i] && <span role="img" aria-label={t('Батарея установлена', 'Battery installed')} title={t('Батарея установлена', 'Battery installed')}><HudIcon kind="check" /></span>}0{i + 1} · {zones.map(zone => getLevel(view.levelId).zones.find(z => z.id === zone)?.name[lang] ?? zone).join(' / ')}</p>)}<p>{t('Схема запоминает пройденный путь.', 'The plan remembers your route.')}</p><p>{t('Вы здесь: ', 'You are here: ')}{getLevel(view.levelId).zones.find(zone => zone.id === view.self.zoneId)?.name[lang] ?? view.self.zoneId}<br />{t('Стрелка отмечает ваше место и направление взгляда.', 'The arrow marks your position and viewing direction.')}</p>{help.length > 0 && <div className="kf-map-help-list"><h3>{t('Метки помощи', 'Help signals')}</h3>{help.map(signal => <p key={signal.actorId}><strong>+ {signal.name}</strong><span>{signal.zoneLabel ?? signal.direction} · {Math.round(signal.distance)} {t('м', 'm')}</span></p>)}</div>}</div></div></Dialog>}
    {menu === 'marks' && view && <Dialog title={t('Метка команде', 'Mark for the crew')} language={lang} onClose={closeMenu} initialFocus=".kf-mark-options button" keyboardHint={false}><p>{t('Метки видны всей команде. Бот подходит по команде «Возьми ручку».', 'The whole crew sees these marks. Take the handle calls the bot to your cargo.')}</p><div className="kf-mark-options">{MARK_CHOICES.map(([kind, ru, en, symbol], index) => <button className="kf-button" key={kind} onClick={() => { command({ type: 'mark', kind }); closeMenu(); }}><b>{symbol}</b>{t(ru, en)}<kbd aria-hidden="true">{index + 1}</kbd></button>)}{view.self.carrying && <button className="kf-button" onClick={() => { command({ type: 'call' }); closeMenu(); }}>{t('Позвать голосом', 'Call out')}</button>}</div><p className="kf-menu-hint">{t('↑↓ — выбор · E — отправить · 1–5 — сразу отправить', '↑↓ — choose · E — send · 1–5 — send directly')}</p></Dialog>}
  </div>;
}

export default KnockFirst;
