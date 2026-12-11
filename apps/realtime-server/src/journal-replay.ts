import { createHash } from 'node:crypto';
import { applyAction, deserializeWorld, resetInputStream, serializeWorld, setController, setRewindEstimate, stepWorld } from '@iva-games/forpost/core';
import type { Input, World } from '@iva-games/forpost/core';

export interface TickControl { id: string; generation: number; bot: boolean; rttMs: number }
export interface ControlChange { id: string; controller: boolean; input: boolean }
export interface TickAction { participantId: string; actionId: string; payload: Record<string, unknown> }
export interface RecordedTick { type: 'tick'; controls: TickControl[]; actions: TickAction[]; inputs: Record<string, Input>; controlChanges: ControlChange[] }
export interface JournalStep { tick: number; hash: string; journal: RecordedTick }

/** These are the exact controller transitions made by the live simulation worker. */
export function controlChanges(controls: TickControl[], previous: Map<string, { generation: number; bot: boolean }>): ControlChange[] {
  const changes = [];
  for (const control of controls) {
    const old = previous.get(control.id);
    const controller = !old || old.bot !== control.bot;
    const input = !old || old.generation !== control.generation;
    if (controller || input) changes.push({ id: control.id, controller, input });
    previous.set(control.id, { generation: control.generation, bot: control.bot });
  }
  return changes;
}
export function advanceForpost(world: World, step: Omit<RecordedTick, 'type'>, advance = true) {
  for (const control of step.controls) {
    const change = step.controlChanges.find(entry => entry.id === control.id);
    if (change?.controller) setController(world, control.id, control.bot ? 'bot' : 'human');
    if (change?.input) resetInputStream(world, control.id);
    setRewindEstimate(world, control.id, control.rttMs);
  }
  const results = step.actions.map(action => ({ actionId: action.actionId, participantId: action.participantId,
    result: applyAction(world, action.participantId, { ...action.payload, actionId: action.actionId }) }));
  if (advance) stepWorld(world, step.inputs);
  return results;
}
/** Exported in each retained runtime so later hosts replay with its original rules. */
export function replayJournal(snapshot: string, steps: JournalStep[]): string {
  const world = deserializeWorld(snapshot);
  let serialized = snapshot;
  for (const step of steps) {
    if (step.journal.type !== 'tick' || step.tick !== world.tick + 1) throw new Error('RECOVERY_CHECKSUM');
    advanceForpost(world, step.journal);
    serialized = serializeWorld(world);
    if (world.tick !== step.tick || createHash('sha256').update(serialized).digest('hex') !== step.hash) throw new Error('RECOVERY_CHECKSUM');
  }
  return serialized;
}
