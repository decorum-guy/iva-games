import { expect, it } from 'vitest';
import { revelRuntime } from './runtime';
import { END } from './engine';

it('keeps bids private, transfers one share, and settles two teams on reconnect', async () => {
  const server = revelRuntime(':memory:', false);
  try {
    const { matchId: id } = await server.createMatch({
      roomId: 'carnival',
      startCommandId: 'one',
      rulesVersion: 'revel@1',
      contentVersion: 'revel-content@1',
      settings: { mode: 'pairs' },
      participants: ['A', 'B', 'C', 'D'].map((playerId, seatIndex) => ({
        playerId,
        seatIndex,
        displayName: playerId,
        participantId: 'p' + seatIndex,
        controller: { kind: 'human', playerId },
      })),
    });
    await server.liveConnect(id, 'A', 'a');
    await server.liveConnect(id, 'B', 'b');
    server.liveInput(id, 'A', { epoch: 'a', seq: 0, payload: { act: 'loan' } });
    server.liveInput(id, 'A', { epoch: 'a', seq: 1, payload: { act: 'buy' } });
    server.liveInput(id, 'A', {
      epoch: 'a',
      seq: 2,
      payload: { act: 'offer', to: 1, site: 12, units: 1, price: 200, buy: false },
    });
    const buyer = await server.viewForPlayer(id, 'B');
    expect(buyer.state.bids).toHaveLength(1);
    expect((await server.viewForPlayer(id, 'C')).state.bids).toEqual([]);
    server.liveDisconnect(id, 'B', 'b');
    await server.liveConnect(id, 'B', 'new');
    for (const seq of [1, 1, 2])
      server.liveInput(id, 'B', { epoch: 'new', seq, payload: { act: 'yes', at: buyer.state.bids[0].id } });
    expect((await server.viewForPlayer(id, 'B')).state.sites[12].shares).toEqual([3, 1, 0, 0]);
    server.advanceTicks(END);
    const scores = (await server.status(id)).outcome!.scores;
    expect(scores[0]).toBe(scores[2]);
    expect(scores[1]).toBe(scores[3]);
  } finally {
    server.close();
  }
});
