import { expect, it } from 'vitest';
import { TestBenchRuntime } from '@iva-games/test-bench/runtime';
import { STEP } from '@iva-games/test-bench/types';
import { MemoryMailbox } from '../src/mail';
import { PlatformService } from '../src/service';

it('leaves a finished Test Bench cup intact when its same-room rematch endpoint is requested', async () => {
  let now = 1000;
  const runtime = new TestBenchRuntime({ databasePath: ':memory:', autoTick: false, now: () => now });
  const mail = new MemoryMailbox();
  const platform = new PlatformService({ databasePath: ':memory:', publicOrigin: 'http://rematch.test',
    mail, now: () => now, games: [runtime.registration()] });
  try {
    await Promise.all([platform.ready, runtime.ready]);
    const created = await platform.register({ email: 'rematch@example.test', handle: 'rematch',
      displayName: 'Rematch', password: 'Isolated local test password 1234' });
    platform.verifyEmail(new URL(mail.messages[0].text.match(/https?:\/\/\S+/)![0]).searchParams.get('token'));
    const playerId = created.user.playerId;
    let room = platform.createRoom(playerId, { gameId: 'test-bench', capacity: 2 });
    room = platform.addBot(playerId, room.roomId, { expectedRevision: room.revision, difficulty: 'normal' });
    room = platform.setReady(playerId, room.roomId, { expectedRevision: room.revision, ready: true });
    platform.startRoom(playerId, room.roomId, { expectedRevision: room.revision });
    await platform.reconcile();
    const started = platform.getRoom(playerId, room.roomId);
    expect(started.state).toBe('playing');
    const matchId = started.matchId!;
    let actionId = 0;
    const act = async (type: 'confirm' | 'ready') => {
      const view = await runtime.viewForPlayer(matchId, playerId);
      return runtime.applyAction(matchId, playerId, { actionId: `rematch-${++actionId}`,
        expectedRevision: view.revision, payload: { type, phaseId: view.phaseId, ...(type === 'ready' ? { ready: true } : {}) } });
    };
    // Complete the real runtime without a renderer; this is a targeted API regression, not browser play.
    for (let stage = 0; stage < 3; stage++) {
      await act('confirm');
      await act('ready');
      const steps = 241 + 3900;
      now += steps * STEP * 1000;
      await runtime.advanceSimulation(steps);
      expect((await runtime.viewForPlayer(matchId, playerId)).phase).toBe('debrief');
      await act('confirm');
    }
    expect((await runtime.status(matchId)).finished).toBe(true);
    await platform.reconcile();
    const finished = platform.getRoom(playerId, room.roomId);
    expect(finished.state).toBe('finished');
    await platform.clearRoomHistory(playerId);
    const hiddenBefore = platform.listRooms(playerId);
    expect(() => platform.rematch(playerId, room.roomId, { expectedRevision: finished.revision }))
      .toThrowError(expect.objectContaining({ code: 'ACTION_UNAVAILABLE', status: 409 }));
    expect(platform.getRoom(playerId, room.roomId)).toEqual(finished);
    expect(platform.listRooms(playerId)).toEqual(hiddenBefore);
    expect((await runtime.viewForPlayer(matchId, playerId)).phase).toBe('finished');
    // A replay ballot can start a fresh cup with bots without reopening the old cup.
    expect(platform.voteRematch(playerId, room.roomId, matchId).state).toBe('starting');
    now += 3100;
    await platform.reconcile();
    const again = platform.getRoom(playerId, room.roomId);
    expect(again.state).toBe('playing');
    expect(again.matchId).not.toBe(matchId);
    expect((await runtime.viewForPlayer(again.matchId!, playerId)).roomId).toBe(room.roomId);
    expect((await runtime.viewForPlayer(matchId, playerId)).phase).toBe('finished');
  } finally {
    await platform.settle();
    await runtime.close();
    platform.close();
  }
});
