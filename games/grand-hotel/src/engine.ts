import { SessionError } from '@iva-games/session-kit';
import type { Participant } from '@iva-games/session-kit';
import { GAMES, HOTEL_RULES, STANDARD_PLAYLIST, gameDefinition } from './catalog';
import { clamp, neutralInput, publicArena, random } from './game-utils';
import { physicalModules } from './games/physical';
import { cognitiveModules } from './games/cognitive';
import { GAME_IDS } from './types';
import type {
  GameAction,
  GameId,
  GameModule,
  GamePlayer,
  HotelSettings,
  HotelState,
  HotelView,
  PlaylistEntry,
} from './types';
export { HOTEL_RULES, HOTEL_CONTENT } from './catalog';
export const modules = { ...physicalModules, ...cognitiveModules } as Record<GameId, GameModule>;
const fail = (code: string, message: string): never => {
  throw new SessionError(code, message);
};
export function normalizeHotelSettings(input: unknown): HotelSettings {
  const v = (input && typeof input === 'object' && !Array.isArray(input) ? input : {}) as Record<
    string,
    unknown
  >;
  if (Object.keys(v).some((k) => !['mode', 'playlist', 'shuffle'].includes(k)))
    fail('INVALID_SETTINGS', 'Неизвестная настройка программы.');
  if (v.mode !== undefined && v.mode !== 'standard' && v.mode !== 'custom')
    fail('INVALID_SETTINGS', 'Выберите программу.');
  if (v.shuffle !== undefined && typeof v.shuffle !== 'boolean')
    fail('INVALID_SETTINGS', 'Неверный порядок программы.');
  if (v.mode !== 'custom')
    return { mode: 'standard', playlist: structuredClone(STANDARD_PLAYLIST), shuffle: false };
  if (!Array.isArray(v.playlist) || !v.playlist.length || v.playlist.length > 12)
    fail('INVALID_SETTINGS', 'Выберите от одного до двенадцати испытаний.');
  const entries = v.playlist as unknown[];
  const seen = new Set<string>();
  const playlist: PlaylistEntry[] = entries.map((e) => {
    if (!e || typeof e !== 'object' || Array.isArray(e))
      return fail('INVALID_SETTINGS', 'Неверное испытание.');
    const p = e as Record<string, unknown>;
    if (
      Object.keys(p).some((k) => !['gameId', 'rounds'].includes(k)) ||
      !GAME_IDS.includes(p.gameId as GameId) ||
      !Number.isInteger(p.rounds) ||
      Number(p.rounds) < 1 ||
      Number(p.rounds) > 10 ||
      seen.has(String(p.gameId))
    )
      return fail(
        'INVALID_SETTINGS',
        'Выберите от одного до десяти раундов без повторов испытаний.'
      );
    seen.add(String(p.gameId));
    return { gameId: p.gameId as GameId, rounds: Number(p.rounds) };
  });
  return { mode: 'custom', playlist, shuffle: v.shuffle === true };
}
function players(roster: Participant[]): GamePlayer[] {
  return roster.map((p, i) => ({
    id: p.participantId,
    seat: i,
    name: p.displayName,
    bot: p.controller.kind === 'bot',
    ...(p.controller.kind === 'bot' ? { botDifficulty: p.controller.difficulty } : {}),
    x: (i - (roster.length - 1) / 2) * 1.6,
    y: 0,
    z: 2,
    vx: 0,
    vy: 0,
    vz: 0,
    angle: Math.PI,
    alive: true,
    health: 3,
    score: 0,
    progress: 0,
    pose: 'idle',
    data: {},
  }));
}
export function createHotelState({
  seed,
  participants,
  settings,
}: {
  seed: number;
  participants: Participant[];
  settings: unknown;
}): HotelState {
  if (
    participants.length < 2 ||
    participants.length > 6 ||
    new Set(participants.map((p) => p.participantId)).size !== participants.length
  )
    fail('INVALID_ROSTER', 'В отеле от двух до шести гостей.');
  const config = normalizeHotelSettings(settings);
  if (config.shuffle) {
    const rand = random(seed);
    for (let i = config.playlist.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [config.playlist[i], config.playlist[j]] = [config.playlist[j], config.playlist[i]];
    }
  }
  const arena = modules[config.playlist[0].gameId].create(seed, players(participants), 0);
  return {
    version: HOTEL_RULES,
    seed,
    tick: 0,
    revision: 0,
    elapsed: 0,
    settings: config,
    roster: structuredClone(participants),
    showIndex: 0,
    roundIndex: 0,
    phase: 'briefing',
    phaseTime: 0,
    phaseId: '0:0:briefing',
    arena,
    results: [],
    scores: Object.fromEntries(participants.map((p) => [p.participantId, 0])),
    ready: [],
    inputs: {},
    inputAge: {},
    botClock: 0,
    pendingBotActions: {},
  };
}
function phase(s: HotelState, p: HotelState['phase']) {
  s.phase = p;
  s.phaseTime = 0;
  s.ready = [];
  s.revision++;
  s.phaseId = `${s.tick}:${s.revision}:${s.showIndex}:${s.roundIndex}:${p}`;
  s.inputs = {};
  s.inputAge = {};
  s.pendingBotActions = {};
  s.botClock = 0;
}
function newRound(s: HotelState) {
  const id = s.settings.playlist[s.showIndex].gameId;
  s.arena = modules[id].create(
    (s.seed + s.showIndex * 631 + s.roundIndex * 197) >>> 0,
    players(s.roster),
    s.roundIndex
  );
  phase(s, 'briefing');
}
/** Tied competitors share the mean of their occupied places. */
export function rankPoints(scores: Record<string, number>): Record<string, number> {
  const list = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const points: Record<string, number> = {};
  for (let i = 0; i < list.length; ) {
    let j = i + 1;
    while (j < list.length && Math.abs(list[j][1] - list[i][1]) < 1e-6) j++;
    const place = (i + j - 1) / 2;
    for (let k = i; k < j; k++)
      points[list[k][0]] = list.length === 1 ? 10 : 10 * (1 - place / (list.length - 1));
    i = j;
  }
  return points;
}
function finishRound(s: HotelState) {
  const def = gameDefinition(s.arena.gameId);
  const scores = Object.fromEntries(
    s.arena.players.map((p) => [p.id, Number.isFinite(p.score) ? p.score : 0])
  );
  s.results.push({
    gameId: def.id,
    round: s.roundIndex,
    scores,
    points: def.cooperative ? {} : rankPoints(scores),
    success: s.arena.success,
  });
  for (const p of s.roster) {
    let total = 0;
    for (const g of GAMES.filter((g) => !g.cooperative)) {
      const results = s.results.filter((r) => r.gameId === g.id);
      if (results.length)
        total +=
          results.reduce((sum, r) => sum + (r.points[p.participantId] || 0), 0) / results.length;
    }
    s.scores[p.participantId] = total;
  }
  phase(s, 'round-result');
}
function next(s: HotelState) {
  if (s.phase === 'briefing') {
    phase(s, 'playing');
    return;
  }
  if (s.phase === 'round-result') {
    if (s.roundIndex + 1 < s.settings.playlist[s.showIndex].rounds) {
      s.roundIndex++;
      newRound(s);
    } else phase(s, 'show-result');
    return;
  }
  if (s.phase === 'show-result') {
    if (s.showIndex + 1 < s.settings.playlist.length) {
      s.showIndex++;
      s.roundIndex = 0;
      newRound(s);
    } else phase(s, 'finished');
  }
}
/** All levels use the same permitted observations and rule entry points.
 * Difficulty changes reaction delay and aim, never health, knowledge or score.
 * One delayed action per seat prevents impossible action bursts after a pause.
 */
function runBots(s: HotelState, module: GameModule, dt: number): void {
  s.pendingBotActions ??= {};
  for (const [id, pending] of Object.entries(s.pendingBotActions)) {
    if (pending.phaseId !== s.phaseId) {
      delete s.pendingBotActions[id];
      continue;
    }
    if (s.arena.elapsed + 1e-9 >= pending.executeAt) {
      delete s.pendingBotActions[id];
      module.act(s.arena, id, pending.action);
    }
  }
  s.botClock += dt;
  if (s.botClock < 0.1 - 1e-9) return;
  s.botClock = 0;
  for (const p of s.roster) {
    if (p.controller.kind !== 'bot') continue;
    const d = module.bot(s.arena, p.participantId),
      level = p.controller.difficulty;
    const player = s.arena.players.find((q) => q.id === p.participantId)!;
    const rand = random(s.seed + s.tick * 157 + (player.seat + 1) * 719);
    if (d.input) {
      const input = { ...neutralInput(s.phaseId), ...d.input };
      if (s.arena.gameId === 'ricochet') {
        const error = { easy: 0.7, normal: 0.25, hard: 0.035 }[level];
        input.aimX = clamp(input.aimX + (rand() - 0.5) * error * 2, -30, 30);
        input.aimZ = clamp(input.aimZ + (rand() - 0.5) * error * 2, -30, 30);
      }
      s.inputs[p.participantId] = input;
      s.inputAge[p.participantId] = 0;
    }
    if (d.action && !s.pendingBotActions[p.participantId]) {
      const delay =
        { easy: 0.27, normal: 0.12, hard: 0 }[level] +
        (level === 'easy' ? (rand() - 0.5) * 0.04 : 0);
      if (delay <= 0) module.act(s.arena, p.participantId, d.action);
      else
        s.pendingBotActions[p.participantId] = {
          phaseId: s.phaseId,
          executeAt: s.arena.elapsed + delay,
          action: structuredClone(d.action),
        };
    }
  }
}
export function advanceHotel(s: HotelState, dtMs: number): void {
  if (!Number.isFinite(dtMs) || dtMs <= 0 || s.phase === 'finished') return;
  // Never turn a suspended process into a giant physics step.
  let left = Math.min(250, dtMs) / 1000;
  while (left > 1e-6) {
    const dt = Math.min(0.05, left);
    left -= dt;
    s.elapsed += dt;
    s.phaseTime += dt;
    s.tick++;
    if (s.phase !== 'playing') {
      if (s.phase !== 'briefing' && s.phaseTime >= 10) next(s);
      continue;
    }
    s.arena.elapsed += dt;
    for (const p of s.roster) {
      s.inputAge[p.participantId] = (s.inputAge[p.participantId] || 0) + dt;
      if (s.inputAge[p.participantId] > 0.35) s.inputs[p.participantId] = neutralInput(s.phaseId);
    }
    const module = modules[s.arena.gameId];
    runBots(s, module, dt);
    module.step(s.arena, dt, s.inputs);
    if (s.arena.complete || s.arena.elapsed >= s.arena.duration) finishRound(s);
  }
}
function record(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v))
    return fail('INVALID_ACTION', 'Неверное действие.');
  return v as Record<string, unknown>;
}
export function setHotelInput(s: HotelState, id: string, payload: unknown): void {
  const v = record(payload);
  if (v.phaseId !== s.phaseId || s.phase !== 'playing') return;
  if (!s.roster.some((p) => p.participantId === id)) fail('NOT_A_PARTICIPANT', 'Гость не найден.');
  if (
    Object.keys(v).some(
      (k) => !['phaseId', 'moveX', 'moveZ', 'aimX', 'aimZ', 'held', 'secondary'].includes(k)
    )
  )
    fail('INVALID_INPUT', 'Неверное управление.');
  for (const k of ['moveX', 'moveZ', 'aimX', 'aimZ'])
    if (
      typeof v[k] !== 'number' ||
      !Number.isFinite(v[k]) ||
      Math.abs(v[k] as number) > (k.startsWith('move') ? 1 : 30)
    )
      fail('INVALID_INPUT', 'Неверное управление.');
  if (typeof v.held !== 'boolean' || typeof v.secondary !== 'boolean')
    fail('INVALID_INPUT', 'Неверное управление.');
  s.inputs[id] = {
    phaseId: s.phaseId,
    moveX: v.moveX as number,
    moveZ: v.moveZ as number,
    aimX: v.aimX as number,
    aimZ: v.aimZ as number,
    held: v.held as boolean,
    secondary: v.secondary as boolean,
  };
  s.inputAge[id] = 0;
}
export function applyHotelAction(s: HotelState, id: string, payload: unknown): void {
  if (!s.roster.some((p) => p.participantId === id)) fail('NOT_A_PARTICIPANT', 'Гость не найден.');
  const v = record(payload);
  if (Object.keys(v).some((k) => !['phaseId', 'action'].includes(k)))
    fail('INVALID_ACTION', 'Неверное действие.');
  if (v.phaseId !== s.phaseId) fail('STALE_PHASE', 'Этот раунд уже закончился.');
  const a = record(v.action);
  if (
    typeof a.kind !== 'string' ||
    a.kind.length > 40 ||
    Object.keys(a).some((k) => !['kind', 'target', 'x', 'z', 'value', 'text', 'items'].includes(k))
  )
    fail('INVALID_ACTION', 'Неверное действие.');
  for (const k of ['x', 'z', 'value'])
    if (
      a[k] !== undefined &&
      (typeof a[k] !== 'number' || !Number.isFinite(a[k]) || Math.abs(a[k] as number) > 100)
    )
      fail('INVALID_ACTION', 'Неверные координаты.');
  for (const k of ['target', 'text'])
    if (
      a[k] !== undefined &&
      (typeof a[k] !== 'string' || (a[k] as string).length > (k === 'text' ? 120 : 80))
    )
      fail('INVALID_ACTION', 'Слишком длинный ответ.');
  if (
    a.items !== undefined &&
    (!Array.isArray(a.items) ||
      a.items.length > 12 ||
      a.items.some((x) => typeof x !== 'string' || x.length > 40))
  )
    fail('INVALID_ACTION', 'Неверный план.');
  if (a.kind === 'ready' && s.phase !== 'playing' && s.phase !== 'finished') {
    if (!s.ready.includes(id)) {
      s.ready.push(id);
      s.revision++;
    }
    const humans = s.roster.filter((p) => p.controller.kind === 'human');
    if (humans.every((p) => s.ready.includes(p.participantId))) next(s);
    return;
  }
  if (s.phase !== 'playing') fail('WRONG_PHASE', 'Дождитесь начала раунда.');
  if (!modules[s.arena.gameId].act(s.arena, id, a as unknown as GameAction))
    fail('INVALID_ACTION', 'Сейчас это действие недоступно.');
  s.revision++;
}
export function getHotelView(s: HotelState, id: string): HotelView {
  if (!s.roster.some((p) => p.participantId === id)) fail('NOT_A_PARTICIPANT', 'Гость не найден.');
  let arena = modules[s.arena.gameId].view?.(s.arena, id) || publicArena(s.arena);
  arena.seed = 0;
  // No target answers or future cues during the briefing, including inspecting network frames.
  if (s.phase === 'briefing') {
    arena = { ...arena, secrets: {} };
    arena.data = { briefing: true };
    arena.entities = [];
    for (const p of arena.players) p.data = {};
  }
  return {
    version: s.version,
    tick: s.tick,
    revision: s.revision,
    phase: s.phase,
    phaseTime: s.phaseTime,
    phaseId: s.phaseId,
    settings: structuredClone(s.settings),
    roster: structuredClone(s.roster),
    showIndex: s.showIndex,
    roundIndex: s.roundIndex,
    arena,
    results: structuredClone(s.results),
    scores: { ...s.scores },
    ready: [...s.ready],
    you: id,
  };
}
