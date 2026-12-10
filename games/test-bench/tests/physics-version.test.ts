import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import type { Participant } from '@iva-games/session-kit';
import { PRESETS } from '../src/catalog';
import { createPhysicsLane, NEUTRAL_INPUT } from '../src/physics';
import { createBenchState } from '../src/rules';
import { TestBenchRuntime } from '../src/runtime';
import { BenchStore } from '../src/store';
import { getTrack } from '../src/tracks';
import { CONTENT_VERSION, LEGACY_PHYSICS_VERSION, PHYSICS_VERSION, RULES_VERSION, STEP } from '../src/types';

const players: Participant[] = [0, 1].map(seatIndex => ({
  participantId: `seat-${seatIndex}`, playerId: `player-${seatIndex}`, displayName: `Driver ${seatIndex}`,
  seatIndex, controller: { kind: 'human', playerId: `player-${seatIndex}` },
}));

describe('versioned tire force and recovery', () => {
  it('pins new checkpoints and restores an untagged candidate-v1 checkpoint with the old physics', async () => {
    const legacy = await createPhysicsLane({ blueprint: PRESETS.universal, track: getTrack('fragile'), physicsVersion: LEGACY_PHYSICS_VERSION });
    const current = await createPhysicsLane({ blueprint: PRESETS.universal, track: getTrack('fragile') });
    let restored: Awaited<ReturnType<typeof createPhysicsLane>> | undefined;
    try {
      expect(current.checkpoint().physicsVersion).toBe(PHYSICS_VERSION);
      for (let tick = 0; tick < 75; tick++) legacy.advance({ throttle: 0.4, steering: 0.1, brake: false });
      const oldCheckpoint = legacy.checkpoint();
      delete oldCheckpoint.physicsVersion;
      restored = await createPhysicsLane({ blueprint: PRESETS.universal, track: getTrack('fragile'), snapshot: oldCheckpoint });
      expect(restored.checkpoint().physicsVersion).toBe(LEGACY_PHYSICS_VERSION);
      for (let tick = 0; tick < 180; tick++) {
        const input = { throttle: 0.55, steering: -0.1, brake: false };
        legacy.advance(input); restored.advance(input);
      }
      expect(restored.snapshot()).toEqual(legacy.snapshot());
      await expect(createPhysicsLane({ blueprint: PRESETS.universal, track: getTrack('fragile'), snapshot: current.checkpoint(), physicsVersion: LEGACY_PHYSICS_VERSION })).rejects.toThrow('Unsupported Test Bench physics checkpoint');
    } finally { legacy.dispose(); current.dispose(); restored?.dispose(); }
  });

  it('recovers a real candidate-v1 SQLite cup, continues it deterministically and creates v2 cups separately', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'iva-bench-physics-version-'));
    const path = join(directory, 'bench.sqlite');
    let now = 1000;
    const oldState = createBenchState({ matchId: 'legacy-match', roomId: 'legacy-room', participants: players, seed: 5, now });
    oldState.physicsVersion = LEGACY_PHYSICS_VERSION;
    oldState.phase = 'racing'; oldState.phaseId = 4;
    oldState.phaseEndsAt = now + 65_000;
    const lanes = await Promise.all(players.map(player => createPhysicsLane({
      blueprint: PRESETS.universal, track: getTrack('fragile', oldState.variants[0]),
      participantId: player.participantId, physicsVersion: LEGACY_PHYSICS_VERSION,
    })));
    for (const [index, lane] of lanes.entries()) {
      for (let tick = 0; tick < 60; tick++) lane.advance(NEUTRAL_INPUT);
      const checkpoint = lane.checkpoint();
      delete checkpoint.physicsVersion;
      oldState.lanes[players[index].participantId] = checkpoint;
    }
    const store = new BenchStore(path);
    store.create(oldState, 'legacy-start', 'legacy-request-hash'); store.close();
    const runtime = new TestBenchRuntime({ databasePath: path, autoTick: false, now: () => now });
    try {
      let view = await runtime.viewForPlayer('legacy-match', 'player-0');
      expect(view.phase).toBe('recovering');
      expect(view.physicsVersion).toBe(LEGACY_PHYSICS_VERSION);
      expect(view.you.lane).toEqual(lanes[0].snapshot());
      now += 301 * STEP * 1000; await runtime.advanceSimulation(301);
      view = await runtime.viewForPlayer('legacy-match', 'player-0');
      expect(view.phase).toBe('racing');
      for (let tick = 60; tick < view.you.lane!.tick; tick++) lanes[0].advance(NEUTRAL_INPUT);
      expect(view.you.lane).toEqual(lanes[0].snapshot());
      await runtime.liveConnect('legacy-match', 'player-0', 'restored-controller');
      for (let seq = 1; seq <= 6; seq++) {
        const input = { throttle: 0.55, steering: 0.05, brake: false };
        await runtime.liveInput('legacy-match', 'player-0', { epoch: 'restored-controller', seq, payload: { phaseId: view.phaseId, ...input } });
        now += 10 * STEP * 1000; await runtime.advanceSimulation(10);
        for (let tick = 0; tick < 10; tick++) lanes[0].advance(input);
      }
      expect((await runtime.viewForPlayer('legacy-match', 'player-0')).you.lane).toEqual(lanes[0].snapshot());
      const created = await runtime.createMatch({ startCommandId: 'current-start', roomId: 'current-room', participants: players, rulesVersion: RULES_VERSION, contentVersion: CONTENT_VERSION, settings: {} });
      expect((await runtime.viewForPlayer(created.matchId, 'player-0')).physicsVersion).toBe(PHYSICS_VERSION);
    } finally {
      await runtime.close();
      for (const lane of lanes) lane.dispose();
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
