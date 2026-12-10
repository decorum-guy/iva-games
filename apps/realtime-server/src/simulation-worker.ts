import { parentPort } from 'node:worker_threads';
import { performance } from 'node:perf_hooks';
import { createWorld, deserializeWorld, serializeWorld, viewForPlayer } from '@iva-games/forpost/core';
import { advanceForpost, controlChanges } from './journal-replay.js';
import type { TickAction, TickControl } from './journal-replay.js';
import type { CreateWorldOptions, Input, World } from '@iva-games/forpost/core';
const worlds = new Map<string, World>();
const controllerStates = new Map<string, Map<string, { generation: number; bot: boolean }>>();
function result(world: World) {
  return { world: serializeWorld(world), tick: world.tick, phase: world.phase,
    outcome: world.phase === 'finished' ? { winner: world.winner, resultId: world.resultId, operations: world.operations } : null,
    views: Object.fromEntries(world.participants.filter(p => p.controller === 'human').map(p => [p.id, viewForPlayer(world, p.id)])) };
}
parentPort!.on('message', (message: {id: number; op: string; args: unknown[]}) => {
  const started = performance.now(), cpu = process.threadCpuUsage();
  try {
    const args = message.args; let value: unknown;
    if (message.op === 'create') {
      const world = createWorld(args[0] as CreateWorldOptions); worlds.set(world.matchId, world); controllerStates.set(world.matchId, new Map()); value = result(world);
    } else if (message.op === 'load') {
      const world = deserializeWorld(args[0] as string); worlds.set(world.matchId, world); controllerStates.set(world.matchId, new Map()); value = result(world);
    } else if (message.op === 'drop') { worlds.delete(args[0] as string); controllerStates.delete(args[0] as string); value = null;
    } else {
      const world = worlds.get(args[0] as string); if (!world) throw new Error('MATCH_UNAVAILABLE');
      if (message.op === 'step') {
        const controls = args[3] as TickControl[];
        const changes = controlChanges(controls, controllerStates.get(world.matchId)!);
        const results = advanceForpost(world, { controls, controlChanges: changes, actions: args[2] as TickAction[], inputs: args[1] as Record<string, Input> }, args[4] !== false);
        value = { ...result(world), results, controlChanges: changes };
      } else if (message.op === 'view') value = result(world);
      else throw new Error('UNKNOWN_SIMULATION_OPERATION');
    }
    if (message.op === 'step') {
      const consumed = process.threadCpuUsage(cpu);
      value = { ...(value as object), workMs: performance.now() - started, workCpuMs: (consumed.user + consumed.system) / 1000 };
    }
    parentPort!.postMessage({ id: message.id, value });
  } catch (error) { parentPort!.postMessage({ id: message.id, error: error instanceof Error ? error.message : 'SIMULATION_FAILED' }); }
});
