import * as match from '@iva-games/chess-match/rules';
import { randomInt } from 'node:crypto';
import * as wildcard from '@chess-2/wildcard/core';
import * as chorus from '@chess-2/chorus/core';
import * as chimera from '@chess-2/chimera/core';
import * as echo from '@chess-2/echo/core';
import * as signal from '@chess-2/signal/core';
import * as borrowed from '@chess-2/borrowed-strike/core';
import * as fms from '@chess-2/fms/core';
import * as passage from '@chess-2/right-of-passage/core';
import * as doubles from '@chess-2/doubles/core';
import * as twoFaced from '@chess-2/two-faced/core';
import * as veil from '@chess-2/veil/core';
import * as umbra from '@chess-2/umbra/core';
import * as tricky from '@chess-2/tricky/core';
import * as paradox from '@chess-2/paradox/core';
import * as synchro from '@chess-2/synchro/core';
import type { Side, VariantAdapter, VariantId } from './types';
import { canonical } from './types';

function equalCommand(options: readonly unknown[], command: unknown): boolean {
  const key = canonical(command);
  return options.some(option => canonical(option) === key);
}

function wildcardAccepts(state: wildcard.GameState, command: unknown): boolean {
  // Identical cards share a displayed move set, but every owned physical card ID is valid.
  let candidate = command;
  if (command && typeof command === 'object' && 'type' in command && command.type === 'play' && 'cardId' in command) {
    const card = state.hands[state.side].find(item => item.id === command.cardId);
    if (card) candidate = { ...command, cardId: state.hands[state.side].find(item => item.type === card.type)!.id };
  }
  return equalCommand(wildcard.legalActions(state), candidate);
}

function createPrivateWildcard(): wildcard.GameState {
  // Deterministic 32-bit seeds are for repeatable simulations, not online secrecy.
  const state = wildcard.createInitialState(0);
  for (const side of ['white', 'black'] as const) {
    const deck = wildcard.createDeck(side, () => 0);
    for (let i = deck.length - 1; i > 0; i--) { const j = randomInt(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    state.hands[side] = deck.splice(0, 3); state.decks[side] = deck;
  }
  state.repetition = { [wildcard.positionKey(state)]: 1 };
  return state;
}

/** Full-information board variants use the same commands and publish the authoritative board. */
function openBoardAdapter<State extends { position: { turn: Side }; end: unknown }, Command>(
  id: VariantId, create: () => State,
  rules: {
    valid(value: unknown): value is State;
    actions(state: State): Command[];
    accepts(state: State, command: unknown, actor: Side): command is Command;
    apply(state: State, command: Command, actor: Side): State;
  },
): VariantAdapter {
  return {
    id, rulesVersion: id + '-v1', create, valid: rules.valid, rematch: true,
    turn: state => (state as State).position.turn,
    finished: state => Boolean((state as State).end),
    legal: state => rules.actions(state as State),
    accepts: (state, command, side) => rules.accepts(state as State, command, side),
    outOfTurn: (_state, command) => equalCommand([{ kind: 'resign' }, { kind: 'offer-draw' }, { kind: 'accept-draw' }], command),
    apply: (state, command, side) => rules.apply(state as State, command as Command, side),
    view: state => state,
  };
}

/** Thin adapters only: all movement and outcome decisions remain in the game's rules core. */
function chessMatch(id: match.Game): VariantAdapter {
  const meta = [{ kind: 'offer-draw' }, { kind: 'accept-draw' }];
  return {
    id, rulesVersion: id + '-v1', create: () => match.initial(id), rematch: true,
    valid: state => match.validState(state) && state.special.game === id,
    turn: state => match.actor(state as match.State), finished: state => !!(state as match.State).result,
    legal: state => match.actions(state as match.State),
    accepts: (state, command) => equalCommand(meta, command) || equalCommand(match.actions(state as match.State), command),
    outOfTurn: (_state, command) => equalCommand(meta, command),
    apply: (state, command, side) => match.apply(state as match.State, command as match.Command, side),
    view: (state, side) => match.view(state as match.State, side),
    resign: (state, side) => match.apply(state as match.State, { kind: 'resign' }, side),
  };
}
export const variantAdapters: readonly VariantAdapter[] = [
  ...match.games.map(chessMatch),
  openBoardAdapter('tricky', () => tricky.create(), tricky),
  {
    id: 'echo', rulesVersion: echo.version, create: () => echo.start(), valid: echo.valid,
    turn: state => (state as echo.State).pos.turn, finished: state => Boolean((state as echo.State).result),
    legal: state => echo.actions(state as echo.State),
    accepts: (state, command) => equalCommand(echo.actions(state as echo.State), command)
      || equalCommand([{ kind: 'offerDraw' }, { kind: 'acceptDraw' }], command),
    apply: (state, command, viewer) => canonical(command) === canonical({ kind: 'offerDraw' }) ? echo.offerDraw(state as echo.State, viewer)
      : canonical(command) === canonical({ kind: 'acceptDraw' }) ? echo.acceptDraw(state as echo.State, viewer)
      : echo.apply(state as echo.State, command as echo.Action),
    outOfTurn: (_state, command) => equalCommand([{ kind: 'offerDraw' }, { kind: 'acceptDraw' }], command),
    view: state => state,
    resign: (state, viewer) => echo.resign(state as echo.State, viewer),
  },
  {
    id: 'wildcard', rulesVersion: 'wildcard-v1', create: createPrivateWildcard, valid: wildcard.validateState,
    turn: state => (state as wildcard.GameState).side, finished: state => Boolean((state as wildcard.GameState).outcome),
    legal: state => wildcard.legalActions(state as wildcard.GameState),
    accepts: (state, command) => wildcardAccepts(state as wildcard.GameState, command)
      || equalCommand([{ type: 'resign' }, { type: 'offerDraw' }, { type: 'acceptDraw' },
        { type: 'claimDraw', reason: 'repetition' }, { type: 'claimDraw', reason: 'fiftyMoves' }], command),
    apply: (state, command, viewer) => wildcard.applyCommand(state as wildcard.GameState, command as wildcard.Command, viewer).state,
    outOfTurn: (_state, command) => equalCommand([{ type: 'resign' }, { type: 'offerDraw' }, { type: 'acceptDraw' }], command),
    view: (state, viewer) => wildcard.projectState(state as wildcard.GameState, viewer),
  },
  {
    id: 'chorus', rulesVersion: 'chorus-v1', create: () => chorus.createInitialState(), valid: chorus.validateState,
    turn: state => (state as chorus.State).turn, finished: state => Boolean((state as chorus.State).result),
    legal: state => chorus.representativeActions(state as chorus.State),
    accepts: (state, command) => equalCommand([{ kind: 'offer-draw' }, { kind: 'accept-draw' }], command)
      || chorus.isLegalAction(state as chorus.State, command as chorus.Action),
    apply: (state, command, viewer) => canonical(command) === canonical({ kind: 'offer-draw' }) ? chorus.offerDraw(state as chorus.State, viewer)
      : canonical(command) === canonical({ kind: 'accept-draw' }) ? chorus.acceptDraw(state as chorus.State, viewer)
      : chorus.applyAction(state as chorus.State, command as chorus.Action),
    outOfTurn: (_state, command) => equalCommand([{ kind: 'offer-draw' }, { kind: 'accept-draw' }], command),
    view: state => state,
    resign: (state, viewer) => chorus.resign(state as chorus.State, viewer),
  },
  {
    id: 'chimera', rulesVersion: 'chimera-v1', create: seed => chimera.createGame(seed), valid: chimera.validateState,
    turn: state => (state as chimera.State).turn, finished: state => Boolean((state as chimera.State).result),
    legal: state => chimera.legalActions(state as chimera.State),
    accepts: (state, command) => equalCommand(chimera.legalActions(state as chimera.State), command)
      || equalCommand([{ kind: 'resign' }, { kind: 'offer-draw' }, { kind: 'accept-draw' }], command),
    apply: (state, command, viewer) => canonical(command) === canonical({ kind: 'offer-draw' }) ? chimera.offerDraw(state as chimera.State, viewer)
      : canonical(command) === canonical({ kind: 'accept-draw' }) ? chimera.acceptDraw(state as chimera.State, viewer)
      : chimera.applyAction(state as chimera.State, command as chimera.Action),
    outOfTurn: (_state, command) => equalCommand([{ kind: 'offer-draw' }, { kind: 'accept-draw' }], command),
    view: state => state,
    resign: (state, viewer) => chimera.resign(state as chimera.State, viewer),
  },
  {
    id: 'signal', rulesVersion: 'signal-v1', create: () => signal.createGame(), valid: signal.validateState,
    turn: state => (state as signal.GameState).turn, finished: state => Boolean((state as signal.GameState).result),
    legal: state => signal.legalMoves(state as signal.GameState),
    accepts: (state, command) => equalCommand(signal.legalMoves(state as signal.GameState), command)
      || equalCommand([{ kind: 'offer-draw' }, { kind: 'accept-draw' }], command)
      || (canonical(command) === canonical({ kind: 'claim-draw' }) && signal.canClaimDraw(state as signal.GameState)),
    apply: (state, command, viewer) => canonical(command) === canonical({ kind: 'offer-draw' }) ? signal.offerDraw(state as signal.GameState, viewer)
      : canonical(command) === canonical({ kind: 'accept-draw' }) ? signal.acceptDraw(state as signal.GameState, viewer)
      : canonical(command) === canonical({ kind: 'claim-draw' }) ? signal.claimDraw(state as signal.GameState)
      : signal.applyMove(state as signal.GameState, command as signal.Move),
    outOfTurn: (_state, command) => equalCommand([{ kind: 'offer-draw' }, { kind: 'accept-draw' }], command),
    view: state => state,
    resign: (state, viewer) => signal.resign(state as signal.GameState, viewer),
  },
  {
    id: 'veil', rulesVersion: 'veil-v1', create: () => veil.create(), valid: veil.valid, rematch: true,
    turn: state => (state as veil.State).position.turn, finished: state => Boolean((state as veil.State).end),
    legal: state => veil.actions(veil.view(state as veil.State, (state as veil.State).position.turn)),
    accepts: (state, command) => equalCommand(veil.actions(veil.view(state as veil.State, (state as veil.State).position.turn)), command)
      || equalCommand([{ kind: 'offer-draw' }, { kind: 'accept-draw' }], command),
    outOfTurn: (_state, command) => equalCommand([{ kind: 'offer-draw' }, { kind: 'accept-draw' }], command),
    apply: (state, command, side) => veil.apply(state as veil.State, command as veil.Command, side),
    view: (state, side) => veil.view(state as veil.State, side),
    revision: (state, side, revision) => veil.revision(state as veil.State, side, revision),
    resign: (state, side) => veil.apply(state as veil.State, { kind: 'resign' }, side),
  },
  {
    id: 'synchro', rulesVersion: 'synchro-v1', create: () => synchro.create(), valid: synchro.valid, rematch: true,
    turn: () => 'white', finished: state => Boolean((state as synchro.State).end),
    canAct: (state, side) => synchro.canOrder(state as synchro.State, side),
    legal: (state, side) => synchro.orders((state as synchro.State).position, side),
    accepts: (state, command, side) => equalCommand(synchro.orders((state as synchro.State).position, side), command)
      || equalCommand([{ kind: 'offer-draw' }, { kind: 'accept-draw' }], command),
    outOfTurn: (_state, command) => equalCommand([{ kind: 'offer-draw' }, { kind: 'accept-draw' }], command),
    apply: (state, command, side) => synchro.apply(state as synchro.State, command as synchro.Command, side),
    view: (state, side) => synchro.view(state as synchro.State, side),
    revision: (state, side, revision) => synchro.revision(state as synchro.State, side, revision),
    resign: (state, side) => synchro.apply(state as synchro.State, { kind: 'resign' }, side),
  },
  {
    id: 'paradox', rulesVersion: paradox.VERSION, create: () => paradox.create(), valid: paradox.valid, rematch: true,
    turn: state => (state as paradox.State).position.turn, finished: state => Boolean((state as paradox.State).end),
    legal: state => paradox.orders(state as paradox.State),
    accepts: (state, command) => equalCommand(paradox.orders(state as paradox.State), command)
      || equalCommand([{ kind: 'offer-draw' }, { kind: 'accept-draw' }], command),
    outOfTurn: (_state, command) => equalCommand([{ kind: 'offer-draw' }, { kind: 'accept-draw' }], command),
    apply: (state, command, side) => paradox.apply(state as paradox.State, command as paradox.Command, () => randomInt(2) === 1, side),
    view: state => state,
    resign: (state, side) => paradox.apply(state as paradox.State, {kind:'resign'}, () => false, side),
  },
  {
    id: 'umbra', rulesVersion: umbra.VERSION, create: () => umbra.create(), valid: umbra.valid, rematch: true,
    turn: state => (state as umbra.State).position.turn, finished: state => Boolean((state as umbra.State).end),
    legal: state => umbra.orders(state as umbra.State),
    accepts: (state, command) => equalCommand(umbra.orders(state as umbra.State), command)
      || equalCommand([{ kind: 'offer-draw' }, { kind: 'accept-draw' }], command),
    outOfTurn: (_state, command) => equalCommand([{ kind: 'offer-draw' }, { kind: 'accept-draw' }], command),
    apply: (state, command, side) => umbra.apply(state as umbra.State, command as umbra.Command, side),
    view: state => state,
    resign: (state, side) => umbra.apply(state as umbra.State, {kind:'resign'}, side),
  },
  {
    ...openBoardAdapter('fms', () => fms.create(), fms),
    profiles: {
      ids: fms.profiles, default: fms.profiles[0],
      create: profile => fms.create(undefined, { profile: profile as fms.Profile }),
      current: state => (state as fms.State).profile,
    },
  },
  openBoardAdapter('two-faced', () => twoFaced.create(), twoFaced),
  openBoardAdapter('borrowed-strike', () => borrowed.create(), borrowed),
  {
    ...openBoardAdapter('right-of-passage', () => passage.createMatch(), passage),
    profiles: {
      ids: passage.profiles, default: 'standard',
      create: (profile, _seed, previous) => passage.createMatch(profile as passage.Profile, previous as passage.State | undefined),
      current: state => passage.profileOf(state as passage.State),
    },
  },
  openBoardAdapter('doubles', () => doubles.create(doubles.startPosition(max => randomInt(max))), doubles),
];
