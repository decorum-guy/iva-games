import * as wildcard from '@chess-2/wildcard/core';
import * as chorus from '@chess-2/chorus/core';
import * as chimera from '@chess-2/chimera/core';
import * as signal from '@chess-2/signal/core';
import type { VariantAdapter } from './types';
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

/** Thin adapters only: all movement and outcome decisions remain in the game's rules core. */
export const variantAdapters: readonly VariantAdapter[] = [
  {
    id: 'wildcard', rulesVersion: 'wildcard-v1', create: seed => wildcard.createInitialState(seed), valid: wildcard.validateState,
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
    legal: state => chorus.legalActions(state as chorus.State),
    accepts: (state, command) => chorus.isLegalAction(state as chorus.State, command as chorus.Action),
    apply: (state, command) => chorus.applyAction(state as chorus.State, command as chorus.Action),
    view: state => state,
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
      || (canonical(command) === canonical({ kind: 'claim-draw' }) && signal.canClaimDraw(state as signal.GameState)),
    apply: (state, command) => canonical(command) === canonical({ kind: 'claim-draw' })
      ? signal.claimDraw(state as signal.GameState) : signal.applyMove(state as signal.GameState, command as signal.Move),
    view: state => state,
    resign: (state, viewer) => signal.resign(state as signal.GameState, viewer),
  },
];
