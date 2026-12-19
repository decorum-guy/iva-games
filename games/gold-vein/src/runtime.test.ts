import { it, expect } from 'vitest';
import type { StartMatchRequest } from '@iva-games/session-kit';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { VeinRuntime } from './runtime';
import { W, END } from './mine';
const request: StartMatchRequest = {
  roomId: 'a',
  startCommandId: 'one',
  rulesVersion: 'gold-vein@1',
  contentVersion: 'gold-vein-content@1',
  settings: { mode: 'crew' },
  participants: ['p', 'q'].map((playerId, seatIndex) => ({
    participantId: 'seat' + seatIndex,
    playerId,
    controller: { kind: 'human', playerId },
    seatIndex,
    displayName: playerId,
  })),
};
it('restores a co-op shift after a restart, rejects foreign controls, deduplicates and rematches', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'ivavein-')),
    path = join(folder, 'session');
  let r = new VeinRuntime(path, false);
  try {
    const { matchId: id } = await r.createMatch(request);
    expect((await r.createMatch(request)).matchId).toBe(id);
    await expect(r.liveConnect(id, 'unknown', 'a')).rejects.toThrow();
    const v = await r.liveConnect(id, 'p', 'a');
    const p = v.view.mine.rigs[0];
    expect(v.view.mine.rigs).toHaveLength(4);
    r.liveInput(id, 'p', { epoch: 'a', seq: 0, payload: { act: 'go', at: p.pos + W } });
    r.advanceTicks(80);
    const home = { epoch: 'a', seq: 1, payload: { act: 'home', at: 0 } };
    r.liveInput(id, 'p', home);
    r.advanceTicks(40);
    const buy = { epoch: 'a', seq: 2, payload: { act: 'buy', at: 0 } };
    r.liveInput(id, 'p', buy);
    r.liveInput(id, 'p', buy);
    await r.liveConnect(id, 'p', 'b');
    expect(() => r.liveInput(id, 'p', home)).toThrow();
    r.liveDisconnect(id, 'p', 'a');
    const before = await r.liveSnapshot(id, 'p', 'b');
    expect(before.view.mine.rigs[0].cash).toBe(29);
    r.close();
    r = new VeinRuntime(path, false);
    expect((await r.liveConnect(id, 'p', 'c')).view).toEqual(before.view);
    r.advanceTicks(END);
    expect((await r.status(id)).finished).toBe(true);
    expect((await r.createMatch({ ...request, startCommandId: 'two' })).matchId).not.toBe(id);
  } finally {
    r.close();
    rmSync(folder, { recursive: true, force: true });
  }
});
