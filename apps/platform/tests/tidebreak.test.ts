import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { TidebreakRuntime } from '@iva-games/tidebreak/runtime';
import { PlatformService } from '../src/service';
import { MemoryMailbox } from '../src/mail';

it('locks choices to seats and starts exactly one new race after three distinct votes', async () => {
  const race = new TidebreakRuntime(':memory:', false);
  const mail = new MemoryMailbox();
  const platform = new PlatformService({
    databasePath: ':memory:', publicOrigin: 'http://tidebreak.test', mail, games: [race.registration()],
  });
  try {
    await platform.ready;
    const signup = await platform.register({
      email: 'pilot@example.test', handle: 'pilot', displayName: 'Pilot', password: randomUUID(),
    });
    platform.verifyEmail(new URL(mail.messages[0].text.match(/https?:\/\/\S+/)![0]).searchParams.get('token'));
    const host = signup.user.playerId;
    const { roomId } = platform.createRoom(host, { gameId: 'tidebreak', capacity: 4, settings: { track: 2 } });
    const room = () => platform.getRoom(host, roomId);
    const link = new URL(platform.createGuestLink(host, roomId).url).hash.slice(1);
    const ids = [host];
    for (const name of ['Two', 'Three']) {
      const guest = platform.createSession(null);
      platform.joinByGuestLink(guest.session, link, name);
      const session = platform.getSession(guest.token)!;
      platform.joinByGuestLink(session, link, name);
      ids.push(session.playerId!);
    }
    expect(room().members).toHaveLength(3);
    const pilot = (actor: string, input: Record<string, unknown>, key: string = randomUUID()) =>
      platform.mutation(actor, '/rooms/' + roomId + '/tidebreak', key, input,
        () => platform.tidebreakPilot(actor, roomId, input));
    const expectedRevision = room().revision;
    const ready = { expectedRevision, ready: true, hull: 2 };
    expect(() => pilot('stranger', ready)).toThrow();
    expect(() => pilot(host, { ...ready, hull: 6 })).toThrow();
    expect(() => pilot(host, { ...ready, expectedRevision: expectedRevision - 1 })).toThrow();
    expect(() => platform.changeSettings(host, roomId, { expectedRevision, settings: { hulls: {} } })).toThrow();
    expect(() => pilot(host, { ...ready, color: 6 })).toThrow();
    expect(() => pilot(host, { ...ready, color: -1 })).toThrow();
    pilot(host, { ...ready, ready:false, hull:1, color:4 });
    pilot(host, { ...ready, color:5 });
    pilot(ids[1], { ...ready, hull: 0, color:5 });
    const last = { ...ready, hull: 1, color:3 };
    const startKey = randomUUID();
    pilot(ids[2], last, startKey);
    pilot(ids[2], last, startKey);
    await platform.reconcile();
    const first = room();
    expect(first.state).toBe('playing');
    async function grid(id: string) {
      for (const player of ids) await race.liveConnect(id, player, randomUUID());
      race.advanceTicks(1);
      const snapshot = await race.viewForPlayer(id, host);
      expect(snapshot.phase).toBe('start');
      expect(snapshot.race.track).toBe(2);
      expect(snapshot.pilots.map(p=>p.paint)).toEqual(['#00e8ac','#00e8ac','#8c31eb']);
      expect(snapshot.pilots.map(p => p.hull)).toEqual([2, 0, 1]);
    }
    await grid(first.matchId!);
    race.advanceTicks(365 * 90);
    await platform.reconcile();
    const finished = room();
    const vote = { expectedRevision: finished.revision, matchId: finished.matchId };
    expect(() => pilot(host, { ...vote, matchId: 'earlier' })).toThrow();
    pilot(ids[1], vote);
    pilot(ids[1], vote);
    expect(room().settings.votes).toHaveLength(1);
    pilot(host, vote);
    expect(room().settings.votes).toHaveLength(2);
    expect(room().state).toBe('finished');
    const key = randomUUID();
    pilot(ids[2], vote, key);
    pilot(ids[2], vote, key);
    await platform.reconcile();
    expect(() => pilot(ids[2], vote)).toThrow();
    const second = room();
    expect(second.matchId).not.toBe(first.matchId);
    expect(second.members).toEqual(first.members);
    expect(second.settings).toEqual(first.settings);
    expect(second.capacity).toBe(4);
    await grid(second.matchId!);
    expect((await race.status(first.matchId!)).finished).toBe(true);
    race.advanceTicks(365 * 90);
    await platform.reconcile();
    const rev = room().revision;
    pilot(host, { expectedRevision: rev, matchId: second.matchId });
    const reopened = platform.rematch(host, roomId, { expectedRevision: rev });
    expect(reopened.settings.votes).toBeUndefined();
    expect(reopened.members.every(p => !p.ready)).toBe(true);
    const removed = reopened.members[2].participantId;
    const smaller = platform.kick(host, roomId, { expectedRevision: reopened.revision, participantId: removed });
    expect(smaller.settings.colors).not.toHaveProperty(removed);
    expect(smaller.settings.hulls).not.toHaveProperty(removed);
  } finally {
    platform.close();
    race.close();
  }
});
