import { HUNT_BOSSES, bodyDistance, applyAction, createGame, getActiveActor, legalActions, replayGame, validateState } from '../core';
import type { Action, DeploymentPiece, Difficulty, GameState, HuntBossId } from '../core';
import { suggestAction } from './search';

export { bossDifficulties, huntFormation, BOSSES, bossCells, BUILDER_PRICES, BUILDER_CAPS, builderBudget, BUILDER_MAX_PURCHASES, builderCanPlace } from '../core';
export const balanceBosses = HUNT_BOSSES;
export interface BalanceOptions { boss: HuntBossId; difficulty: Difficulty; seed: number; bossCards: boolean; shadowPawns?: boolean; armyCards?: boolean; deployment?: DeploymentPiece[]; formation?: string[]; nodeCap?: number; maxActions?: number; mode?: 'hunt' | 'campaign' | 'builder'; policy?: 'sdk' | 'reckless' | 'random' }
/** Stored reports include the original limit even when generated before unlimited hunts. */
export function replayBalanceGame(report: {
  options: BalanceOptions;
  log: readonly { action: Action }[];
  finalState: Pick<GameState, 'roundLimit'>;
}): GameState {
  const initial = createGame(report.options);
  initial.roundLimit = report.finalState.roundLimit;
  return replayGame(initial, report.log);
}

export function playBalanceGame(options: BalanceOptions) {
  const initial = createGame({ ...options, mode: options.mode ?? 'hunt' });
  let state = initial;
  const allowAction = options.armyCards === false ? (a: Action) => a.type !== 'card' : undefined;
  const shadows = { waves: 0, pawns: 0, captures: 0, kingHits: 0, kingHpLost: 0 };
  let lastWave: string | null = null;
  let ignitions = 0, burnsCleansed = 0;
  let eclipse: string | null = null;
  let randomState = (options.seed || 1) >>> 0;
  const random = () => { randomState ^= randomState << 13; randomState ^= randomState >>> 17; randomState ^= randomState << 5; return (randomState >>> 0) / 4294967296; };
  const log: Array<{ action: Action; revision: number; round: number; bossHp: number; bossArmor: number; depth: number; nodes: number }> = [];
  const fail = (errors: string[], s: GameState) => { if (errors.length) throw new Error(`Invalid state at revision ${s.revision}: ${errors.join(',')}`); };
  for (let i = 0; i < (options.maxActions ?? 240) && state.phase !== 'finished'; i++) {
    fail(validateState(state), state);
    if (state.shadowPawns?.length) {
      const wave = `${state.campaignIndex}/${state.round}`;
      if (wave !== lastWave) {
        shadows.waves++;
        shadows.pawns += state.shadowPawns.length;
        lastWave = wave;
      }
    }
    // Deliberately weak control policy: no cards, no threat forecast, only immediate damage and approach.
    // It measures whether carelessly walking into an announced attack has consequences.
    const result = options.policy === 'reckless' ? reckless(state) : options.policy === 'random' ? randomChoice(state, random) : suggestAction(state, { maxDepth: 2, maxNodes: options.nodeCap ?? 300, maxTimeMs: Infinity, temperature: 0 }, allowAction);
    const action = result.action ?? legalActions(state).find(a => a.type === 'end');
    if (!action) break;
    if (action.type === 'card' && action.cardId === 'bandage'
      && state.units.some(unit => unit.burn && action.targets?.includes(unit.id))) burnsCleansed++;
    state = applyAction(state, action, getActiveActor(state));
    for (const event of state.events) {
      if (event.key === 'shadow-capture') shadows.captures++;
      if (event.key === 'shadow-king') {
        shadows.kingHits++;
        shadows.kingHpLost += event.amount ?? 0;
      }
    }
    ignitions += state.events.filter(event => event.key === 'ignited').length;
    const pulse = state.events.find(event => event.type === 'eclipse');
    if (pulse?.key) eclipse = pulse.key;
    fail(validateState(state), state);
    log.push({ action, revision: state.revision, round: state.round, bossHp: state.boss.hp, bossArmor: state.boss.armor, depth: result.diagnostics.depth, nodes: result.diagnostics.nodes });
  }
  const replay = replayBalanceGame(JSON.parse(JSON.stringify({ options, log, finalState: state })));
  if (JSON.stringify(replay) !== JSON.stringify(state)) throw new Error('Replay mismatch');
  return {
    options, finished: state.phase === 'finished', outcome: state.outcome, rounds: state.round, actions: log.length,
    bossHp: state.boss.hp, bossArmor: state.boss.armor, kingHp: state.units.find(u => u.type === 'K')!.hp,
    survivors: state.units.filter(u => u.hp > 0).length, bossCardsPlayed: state.bossDiscard.length,
    depths: log.reduce<Record<string, number>>((r, e) => { r[e.depth] = (r[e.depth] ?? 0) + 1; return r; }, {}),
    ...(options.shadowPawns === undefined ? {} : { shadows }),
    ignitions, burnsCleansed, eclipse,
    armyCardsPlayed: log.filter(entry => entry.action.type === 'card').length,
    movesPlayed: log.filter(entry => entry.action.type === 'move').length,
    replayVerified: true, log, finalState: state,
  };
}

function reckless(state: GameState) {
  const candidates = legalActions(state).filter(action => !['surrender', 'transfer', 'card'].includes(action.type));
  const score = (action: Action) => {
    if (action.type === 'attack') return 100 + ({ Q: 3, R: 3, B: 2, N: 2, P: 2, K: 1 }[state.units.find(unit => unit.id === action.unitId)!.type]);
    if (action.type === 'move') return 20 - bodyDistance(state.boss, action.to);
    if (action.type === 'promote' || action.type === 'discard' || action.type === 'camp') return 200;
    return action.type === 'guard' ? 1 : 0;
  };
  candidates.sort((a, b) => score(b) - score(a));
  return { action: candidates[0] ?? null, diagnostics: { depth: 0, nodes: candidates.length } };
}

function randomChoice(state: GameState, random: () => number) {
  const actions = legalActions(state).filter(action => !['surrender', 'transfer'].includes(action.type));
  return { action: actions[Math.floor(random() * actions.length)] ?? null, diagnostics: { depth: 0, nodes: actions.length } };
}
