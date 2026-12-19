import { expect, it } from 'vitest';
import { helionRuntime } from './runtime';
import { END } from './engine';

it('keeps energy bids private and handles one sale per offer over a full orbit session', async () => {
  const server = helionRuntime(':memory:', false);
  try {
    const { matchId: id } = await server.createMatch({
      roomId: 'vista',
      startCommandId: 'one',
      rulesVersion: 'helion@1',
      contentVersion: 'helion-content@1',
      settings: { mode: 'rivals' },
      participants: ['A', 'B', 'C'].map((playerId, seatIndex) => ({
        playerId,
        seatIndex,
        displayName: playerId,
        participantId: 'p' + seatIndex,
        controller: { kind: 'human', playerId },
      })),
    });
    await server.liveConnect(id, 'A', 'a');
    await server.liveConnect(id, 'B', 'b');
    server.liveInput(id, 'A', { epoch: 'a', seq: 0, payload: { act: 'toggle', site: 0 } });
    server.advanceTicks(150);
    server.liveInput(id, 'A', {
      epoch: 'a',
      seq: 1,
      payload: {
        act: 'offer',
        bid: { kind: 'energy', station: 0, amount: 5, price: 31, seller: 0, buyer: 1 },
      },
    });
    const buyer = await server.viewForPlayer(id, 'B');
    expect(buyer.state.offers).toHaveLength(1);
    expect((await server.viewForPlayer(id, 'C')).state.offers).toEqual([]);
    const before = buyer.state.firms[1].cash;
    for (const seq of [1, 1, 2])
      server.liveInput(id, 'B', {
        epoch: 'b',
        seq,
        payload: { act: 'accept', id: buyer.state.offers[0].id },
      });
    expect((await server.viewForPlayer(id, 'B')).state.firms[1]).toMatchObject({
      cash: before - 31,
      stock: 5,
    });
    server.advanceTicks(END);
    expect(Object.keys((await server.status(id)).outcome!.scores)).toEqual(['p0', 'p1', 'p2']);
  } finally {
    server.close();
  }
});
