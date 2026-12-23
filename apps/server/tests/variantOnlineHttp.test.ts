import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { connect } from 'node:net';
import { once } from 'node:events';
import { createOnlineServer } from '../src/http';
import { VariantStore } from '../src/variants/store';
import type { VariantId, VariantSnapshot } from '../src/variants/types';
import { createInitialState as wildcardInitial, legalActions as wildcardActions } from '@chess-2/wildcard/core';
import type { GameState as WildcardState, PlayerView } from '@chess-2/wildcard/core';
import type { State as ChorusState } from '@chess-2/chorus/core';
import type { State as DoublesState } from '@chess-2/doubles/core';
import type { State as ChimeraState } from '@chess-2/chimera/core';
import { Pawn, Rook, square } from '@chess-2/engine-sdk/geometry';
import { BASE_PERMIT_COST, Envoy, REFILL_ROUNDS, create as createPassage, currentMatchRules, positionFrom } from '@chess-2/right-of-passage/core';

type Snapshot = VariantSnapshot & { token?: string; ack?: { commandId: string; revision: number }; error?: string };
let app: ReturnType<typeof createOnlineServer>, directory: string, origin: string, now: number;
async function boot() {
  app = createOnlineServer({ databasePath: join(directory, 'remorse.sqlite'), now: () => now });
  const address = await app.listen(0); origin = 'http://127.0.0.1:' + address.port;
}
async function request(game: VariantId, path: string, data?: unknown, token?: string, requestOrigin = origin) {
  return fetch(origin + '/api/' + game + path, { method: data === undefined ? 'GET' : 'POST',
    headers: { Origin: requestOrigin, ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }) });
}
async function pair(game: VariantId) {
  const createdResponse = await request(game, '/rooms', { name: 'Alice' }); expect(createdResponse.status).toBe(201);
  const created = await createdResponse.json() as Snapshot;
  const joinedResponse = await request(game, '/rooms/' + created.roomId + '/join', { name: 'Bob' }); expect(joinedResponse.status).toBe(200);
  const joined = await joinedResponse.json() as Snapshot;
  return { id: created.roomId, white: created.token!, black: joined.token!, created, joined };
}
async function snapshot(game: VariantId, id: string, token: string): Promise<Snapshot> {
  const response = await request(game, '/rooms/' + id, undefined, token); expect(response.status).toBe(200);
  return response.json() as Promise<Snapshot>;
}
async function send(game: VariantId, id: string, token: string, command: unknown, revision?: number, commandId = randomUUID()) {
  const current = revision ?? (await snapshot(game, id, token)).revision;
  const envelope = { commandId, expectedRevision: current, command };
  const response = await request(game, '/rooms/' + id + '/commands', envelope, token);
  return { response, envelope, data: await response.json() as Snapshot };
}
beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'variants-http-')); now = 1_000_000; await boot(); });
afterEach(async () => { await app.close(); await rm(directory, { recursive: true, force: true }); });

for (const game of ['tricky', 'wildcard', 'chorus', 'chimera', 'signal', 'echo', 'two-faced', 'doubles', 'borrowed-strike', 'right-of-passage', 'fms'] as const) describe(game + ' independent HTTP clients', () => {
  it('has versioned health, private seats, strict creation and a recoverable setup retry', async () => {
    expect(await (await request(game, '/health')).json()).toEqual({ ok: true, protocol: game + '-online-v1', rulesVersion: game + '-v1', diagnostics: { errors: 0, lastErrorAt: null } });
    expect((await request(game, '/rooms', { seed: 1 })).status).toBe(400);
    expect((await request(game, '/rooms', {}, undefined, 'https://evil.invalid')).status).toBe(403);
    const pending = randomBytes(32).toString('base64url');
    const first = await (await request(game, '/rooms', { name: 'Creator' }, pending)).json() as Snapshot;
    const again = await (await request(game, '/rooms', { name: 'Creator' }, pending)).json() as Snapshot;
    expect(again).toEqual(first); expect(first.token).toBe(pending); expect(first.legalActions).toEqual([]);
    expect((await request(game, '/rooms/' + first.roomId)).status).toBe(401);
    expect((await request(game, '/rooms/' + first.roomId + '?token=' + pending)).status).toBe(401);
    expect((await request(game, '/rooms/' + first.roomId, undefined, randomBytes(32).toString('base64url'))).status).toBe(403);
    const joinToken = randomBytes(32).toString('base64url');
    const joined = await (await request(game, '/rooms/' + first.roomId + '/join', {}, joinToken)).json() as Snapshot;
    const retry = await (await request(game, '/rooms/' + first.roomId + '/join', {}, joinToken)).json() as Snapshot;
    expect(retry).toEqual(joined); expect(joined.side).toBe('black'); expect(joined.legalActions).toEqual([]);
    expect((await request(game, '/rooms/' + first.roomId + '/join', {})).status).toBe(409);
    const stored = app.variants.services.get(game)!.store.load(first.roomId)!;
    expect(stored.players.white.tokenHash).not.toBe(pending); expect(JSON.stringify(stored)).not.toContain(pending);
    expect(JSON.stringify(joined)).not.toContain(stored.players.white.tokenHash);
  });

  it('plays alternating legal actions, rejects forged commands, and agrees after reconnect', async () => {
    const room = await pair(game);
    for (let turn = 0; turn < 4; turn++) {
      const actor = turn % 2 === 0 ? room.white : room.black;
      const other = turn % 2 === 0 ? room.black : room.white;
      const current = await snapshot(game, room.id, actor);
      expect(current.legalActions.length).toBeGreaterThan(0);
      expect((await snapshot(game, room.id, other)).legalActions).toEqual([]);
      const action = current.legalActions.find(a => !(a && typeof a === 'object' && 'kind' in a && String(a.kind).includes('draw'))) ?? current.legalActions[0];
      const wrongSeat = await send(game, room.id, other, action, current.revision); expect(wrongSeat.data.error).toBe('notYourTurn');
      const forged = await send(game, room.id, actor, { ...(action as object), actor: 'black', state: {} }, current.revision);
      expect(forged.response.status).toBe(400);
      const moved = await send(game, room.id, actor, action, current.revision); expect(moved.response.status, JSON.stringify(moved.data)).toBe(200);
      expect(moved.data.revision).toBe(current.revision + 1);
      const otherView = await snapshot(game, room.id, other);
      if (game !== 'wildcard') expect(otherView.state).toEqual(moved.data.state);
    }
    const before = await snapshot(game, room.id, room.white);
    await app.close(); await boot();
    expect(await snapshot(game, room.id, room.white)).toEqual(before);
    const ended = await send(game, room.id, room.white, game === 'wildcard' ? { type: 'resign' } : { kind: 'resign' });
    expect(ended.response.status).toBe(200); expect(ended.data.status).toBe('finished');
    const opponent = await snapshot(game, room.id, room.black); expect(opponent.status).toBe('finished');
    const result = opponent.state as Partial<Record<'result' | 'outcome' | 'end', { winner: string }>>;
    expect((result.result ?? result.outcome ?? result.end)?.winner).toBe('black');
    expect((await send(game, room.id, room.white, game === 'wildcard' ? { type: 'resign' } : { kind: 'resign' })).data.error).toBe('finished');
  });

  it('deduplicates atomically, preserves receipts on restart and rejects old revisions', async () => {
    const room = await pair(game), initial = await snapshot(game, room.id, room.white);
    const envelope = { commandId: randomUUID(), expectedRevision: initial.revision, command: initial.legalActions[0] };
    const responses = await Promise.all([request(game, '/rooms/' + room.id + '/commands', envelope, room.white), request(game, '/rooms/' + room.id + '/commands', envelope, room.white)]);
    expect(responses.map(r => r.status)).toEqual([200, 200]);
    const [a, b] = await Promise.all(responses.map(r => r.json() as Promise<Snapshot>));
    expect(a.ack).toEqual(b.ack); expect(a.revision).toBe(initial.revision + 1);
    const changed = await request(game, '/rooms/' + room.id + '/commands', { ...envelope, command: initial.legalActions[1] }, room.white);
    expect(await changed.json()).toEqual({ error: 'commandConflict' });
    const stolen = await request(game, '/rooms/' + room.id + '/commands', envelope, room.black); expect(stolen.status).toBe(409);
    const blackView = await snapshot(game, room.id, room.black);
    const stale = await send(game, room.id, room.black, blackView.legalActions[0], initial.revision); expect(stale.data.error).toBe('staleRevision');
    const next = await send(game, room.id, room.black, blackView.legalActions[0], blackView.revision); expect(next.response.status).toBe(200);
    await app.close(); await boot();
    const replay = await request(game, '/rooms/' + room.id + '/commands', envelope, room.white);
    const replayed = await replay.json() as Snapshot;
    expect(replayed.ack).toEqual(a.ack); expect(replayed.revision).toBe(next.data.revision);
    expect(replayed.state).toEqual((await snapshot(game, room.id, room.white)).state);
  });
});

describe('variant security and lifecycle', () => {
  it('keeps the FMS profile, permit and application across a server restart and clears paperwork on rematch', async () => {
    const game = 'fms';
    expect((await request(game, '/rooms', { profile: 'unregistered' })).status).toBe(400);
    const created = await (await request(game, '/rooms', { name: 'Alice', profile: 'sponsor' })).json() as Snapshot;
    const id = created.roomId, white = created.token!;
    expect((await request(game, '/rooms/' + id + '/join', { name: 'Bob', profile: 'standard' })).status).toBe(400);
    const black = ((await (await request(game, '/rooms/' + id + '/join', { name: 'Bob' })).json()) as Snapshot).token!;
    // The bishop on d2 stamps b4 through c3. That pawn sponsors c5.
    for (const [i, move] of ['d2d3','b8c6','c1d2','c6b8','b2b4','b8c6','c2c4','c6b8','c4c5'].entries()) {
      const at = (index: number) => move.charCodeAt(index) - 97 + 8 * (Number(move[index + 1]) - 1);
      const command = { kind: 'move', move: { from: at(0), to: at(2) } };
      expect((await send(game, id, i % 2 ? black : white, command)).response.status).toBe(200);
    }
    const before = await snapshot(game, id, black);
    expect(before.state).toMatchObject({ version: 'fms@1', profile: 'sponsor', pending: [34], files: {25: 1} });
    await app.close(); await boot();
    expect(await snapshot(game, id, black)).toEqual(before);
    const approval = await send(game, id, black, {kind: 'move', move: {from: 57, to: 42}});
    expect(approval.data.state).toMatchObject({filled: [34], pending: []});
    expect((await send(game, id, black, {kind: 'resign'})).data.status).toBe('finished');
    await send(game, id, white, {kind: 'rematch'});
    expect((await send(game, id, black, {kind: 'rematch'})).data.state).toEqual(created.state);
  });

  it('pins the Diplomat room rules across creation retry, play, restart and rematch', async () => {
    const game = 'right-of-passage';
    const white = randomBytes(32).toString('base64url');
    const input = { name: 'Alice', profile: 'permit' };
    expect((await request(game, '/rooms', { profile: 'unknown' })).status).toBe(400);
    expect((await request('signal', '/rooms', input)).status).toBe(400);
    const response = await request(game, '/rooms', input, white);
    expect(response.status).toBe(201);
    const created = await response.json() as Snapshot, id = created.roomId;
    expect(created.state).toMatchObject({ version: 'right-of-passage@3', rules: currentMatchRules,
      variant: { profile: 'permit', pending: null } });
    expect(await (await request(game, '/rooms', input, white)).json()).toEqual(created);
    expect((await request(game, '/rooms', { ...input, profile: 'reserve' }, white)).status).toBe(409);
    expect((await request(game, '/rooms/' + id + '/join', { name: 'Bob', profile: 'reserve' })).status).toBe(400);
    const joined = await (await request(game, '/rooms/' + id + '/join', { name: 'Bob' })).json() as Snapshot;
    expect(joined.state).toEqual(created.state);
    const black = joined.token!;
    for (const token of [white, black]) {
      const current = await snapshot(game, id, token);
      expect((await send(game, id, token, current.legalActions[0])).response.status).toBe(200);
    }
    const before = await snapshot(game, id, black);
    await app.close(); await boot();
    expect(await snapshot(game, id, black)).toEqual(before);
    expect((await send(game, id, black, { kind: 'resign' })).response.status).toBe(200);
    expect((await send(game, id, white, { kind: 'rematch' })).response.status).toBe(200);
    const rematch = await send(game, id, black, { kind: 'rematch' });
    expect(rematch.response.status).toBe(200);
    expect(rematch.data.state).toEqual(created.state);
  });

  it('resumes saved Diplomat v2 rooms and starts their rematch under the same rules', async () => {
    const game = 'right-of-passage';
    const room = await pair(game);
    const store = app.variants.services.get(game)!.store;
    const saved = store.load(room.id)!;
    const legacy = createPassage(undefined, { profile: 'reserve' });
    store.save({ ...saved, state: legacy });
    await app.close(); await boot();
    const restored = await snapshot(game, room.id, room.white);
    expect(restored.state).toEqual(legacy);
    expect((await send(game, room.id, room.white, restored.legalActions[0])).response.status).toBe(200);
    expect((await send(game, room.id, room.black, { kind: 'resign' })).response.status).toBe(200);
    expect((await send(game, room.id, room.white, { kind: 'rematch' })).response.status).toBe(200);
    expect((await send(game, room.id, room.black, { kind: 'rematch' })).data.state).toEqual(legacy);
  });

  it('rejects unpaid deportation, then commits the paid move once across a retry and restart', async () => {
    const game = 'right-of-passage';
    const room = await pair(game);
    const store = app.variants.services.get(game)!.store;
    const saved = store.load(room.id)!;
    const position = positionFrom({ g7: Envoy, g8: -Rook, a8: -Envoy, a7: -Pawn });
    const command = { kind: 'move', move: { from: square('g7'), to: square('g8'), deportation: true } };
    const early = createPassage(position, { rules: currentMatchRules, ply: 78, passes: { white: 4, black: 4 } });
    store.save({ ...saved, state: early });
    expect((await send(game, room.id, room.white, command)).response.status).toBe(400);
    expect(await snapshot(game, room.id, room.white)).toMatchObject({ revision: saved.revision, state: early });

    const ready = createPassage(position, { rules: currentMatchRules, ply: 80, passes: { white: 5, black: 5 } });
    store.save({ ...saved, state: ready });
    const first = await send(game, room.id, room.white, command);
    expect(first.response.status).toBe(200);
    expect(first.data.state).toMatchObject({ passes: { white: 0, black: 5 }, ply: 81, end: null });
    expect((await snapshot(game, room.id, room.black)).state).toEqual(first.data.state);
    await app.close(); await boot();
    const retry = await (await request(game, '/rooms/' + room.id + '/commands', first.envelope, room.white)).json() as Snapshot;
    expect(retry.ack).toEqual(first.data.ack);
    expect(retry.state).toEqual(first.data.state);
    const reply = { kind: 'move', move: { from: square('a7'), to: square('a6') } };
    expect((await send(game, room.id, room.black, reply)).data.state).toMatchObject({ end: { winner: 'white', reason: 'gate' } });
  });

  it('creates a priced standard Diplomat room and preserves a paid permit through a restart', async () => {
    const game = 'right-of-passage';
    const room = await pair(game);
    const variant = { profile: 'standard', permitCost: BASE_PERMIT_COST, pending: null };
    expect(room.joined.state).toMatchObject({ version: 'right-of-passage@4', variant });
    const store = app.variants.services.get(game)!.store;
    const saved = store.load(room.id)!;
    const position = positionFrom({ g7: Envoy, a8: -Envoy, a7: -Pawn, h6: -Rook });
    const command = { kind: 'move', move: { from: square('g7'), to: square('g8'), priorityEntry: true } };
    const ply = (BASE_PERMIT_COST - 1) * REFILL_ROUNDS * 2;
    const stock = { white: BASE_PERMIT_COST, black: BASE_PERMIT_COST };
    const underfunded = createPassage(position, {
      permitCost: BASE_PERMIT_COST, ply, passes: { ...stock, white: stock.white - 1 },
    });
    store.save({ ...saved, state: underfunded });
    expect((await send(game, room.id, room.white, command)).response.status).toBe(400);

    const ready = createPassage(position, { permitCost: BASE_PERMIT_COST, ply, passes: stock });
    store.save({ ...saved, state: ready });
    const entered = await send(game, room.id, room.white, command);
    expect(entered.data.state).toMatchObject({ variant: { ...variant, pending: 'white' }, passes: { ...stock, white: 0 }, end: null });
    await app.close(); await boot();
    const retry = await (await request(game, '/rooms/' + room.id + '/commands', entered.envelope, room.white)).json() as Snapshot;
    expect(retry.state).toEqual(entered.data.state);
    expect(retry.ack).toEqual(entered.data.ack);
    const reply = { kind: 'move', move: { from: square('h6'), to: square('h8') } };
    expect((await send(game, room.id, room.black, reply)).data.state).toMatchObject({ end: { winner: 'white', reason: 'permit-exit' } });
  });

  it('executes a simultaneous chorus and a fusion/split through the same authoritative HTTP path', async () => {
    const chorusRoom = await pair('chorus');
    const order = await send('chorus', chorusRoom.id, chorusRoom.white, { kind: 'order', piece: 'P', order: 'QUIET_1' });
    expect(order.response.status).toBe(200);
    const chorusState = order.data.state as ChorusState;
    expect(chorusState.pieces.filter(p => p.side === 'white' && p.type === 'P').map(p => Math.floor(p.square / 8))).toEqual(Array(8).fill(2));
    expect(chorusState.history.at(-1)?.moves).toHaveLength(8);
    const room = await pair('chimera');
    const fused = await send('chimera', room.id, room.white, { kind: 'fuse', from: 0, to: 1 });
    expect(fused.response.status).toBe(200);
    expect((fused.data.state as ChimeraState).board[1]?.components.map(c => c.kind).sort()).toEqual(['N', 'R']);
    expect((await send('chimera', room.id, room.black, { kind: 'fuse', from: 56, to: 57 })).response.status).toBe(200);
    const split = await send('chimera', room.id, room.white, { kind: 'split', from: 1, to: 16, componentId: 'wb1' });
    expect(split.response.status).toBe(200);
    const splitState = split.data.state as ChimeraState;
    expect(splitState.board[1]?.components.map(c => c.kind)).toEqual(['R']);
    expect(splitState.board[16]?.components.map(c => c.kind)).toEqual(['N']);
  });

  it('commits a WILDCARD card and its ordinary move once without exposing the next draw', async () => {
    const room = await pair('wildcard'), service = app.variants.services.get('wildcard')!;
    const stored = service.store.load(room.id)!;
    let initial = wildcardInitial(0), action = wildcardActions(initial).find(a => a.type === 'play');
    for (let seed = 1; !action && seed < 100; seed++) { initial = wildcardInitial(seed); action = wildcardActions(initial).find(a => a.type === 'play'); }
    expect(action).toBeDefined(); stored.state = initial; service.store.save(stored);
    const played = await send('wildcard', room.id, room.white, action);
    expect(played.response.status).toBe(200);
    expect((played.data.state as PlayerView).handCounts.white).toBe(2);
    expect((played.data.state as PlayerView).discards.white).toHaveLength(1);
    expect((played.data.state as PlayerView).turnSerial).toBe(1);
    const reply = await snapshot('wildcard', room.id, room.black);
    expect((reply.state as PlayerView).discards.white).toEqual((played.data.state as PlayerView).discards.white);
    expect(JSON.stringify(reply)).not.toContain('"decks"');
    const previousTurn = (played.data.state as PlayerView).lastTurn;
    expect(previousTurn).toMatchObject({ pieces: initial.pieces, effects: initial.effects });
    expect((reply.state as PlayerView).lastTurn).toEqual(previousTurn);

    await app.close();
    await boot();
    for (const token of [room.white, room.black]) {
      const reconnect = await snapshot('wildcard', room.id, token);
      expect(reconnect.revision).toBe(played.data.revision);
      expect((reconnect.state as PlayerView).lastTurn).toEqual(previousTurn);
    }
  });

  it('never reveals WILDCARD hidden hands, deck order, repetition or tokens in HTTP snapshots', async () => {
    const room = await pair('wildcard'), white = await snapshot('wildcard', room.id, room.white), black = await snapshot('wildcard', room.id, room.black);
    const privateState = app.variants.services.get('wildcard')!.store.load(room.id)!.state as WildcardState;
    const whiteView = white.state as PlayerView, blackView = black.state as PlayerView;
    expect(whiteView.hand).toEqual(privateState.hands.white); expect(blackView.hand).toEqual(privateState.hands.black);
    expect(whiteView.legalActions.length).toBeGreaterThan(0); expect(blackView.legalActions).toEqual([]);
    for (const [view, hiddenSide] of [[white, 'black'], [black, 'white']] as const) {
      const text = JSON.stringify(view);
      for (const key of ['hands','decks','repetition','seed','tokenHash','token']) expect(text).not.toContain('"' + key + '"');
      for (const card of [...privateState.hands[hiddenSide], ...privateState.decks[hiddenSide]]) expect(text).not.toContain('"' + card.id + '"');
    }
    const moved = await send('wildcard', room.id, room.white, white.legalActions[0]);
    for (const key of ['hands','decks','repetition','tokenHash']) expect(JSON.stringify(moved.data)).not.toContain('"' + key + '"');
    // Draw negotiations use the authenticated side, even between that side's turns.
    const offered = await send('wildcard', room.id, room.white, { type: 'offerDraw' }); expect(offered.response.status).toBe(200);
    const accepted = await send('wildcard', room.id, room.black, { type: 'acceptDraw' }); expect(accepted.response.status).toBe(200);
    expect((accepted.data.state as PlayerView).outcome).toEqual({ winner: null, reason: 'agreement' });
  });

  it('accepts side-authenticated draw agreements between turns and never accepts a player’s own offer', async () => {
    for (const game of ['chorus', 'chimera', 'signal'] as const) {
      const room = await pair(game);
      const offer = await send(game, room.id, room.black, { kind: 'offer-draw' });
      expect(offer.response.status).toBe(200);
      expect((offer.data.state as { drawOffer: string }).drawOffer).toBe('black');
      const self = await send(game, room.id, room.black, { kind: 'accept-draw' }); expect(self.response.status).toBe(400);
      const accept = await send(game, room.id, room.white, { kind: 'accept-draw' });
      expect(accept.response.status).toBe(200); expect(accept.data.status).toBe('finished');
      expect((accept.data.state as { result: unknown }).result).toEqual({ winner: null, reason: 'agreement' });
    }
  });

  it('rejects malformed Chorus enum values without throwing or changing the position', async () => {
    const room = await pair('chorus'), before = await snapshot('chorus', room.id, room.white);
    const commands = [
      { kind: 'order', piece: 'P', order: ['QUIET_2'] },
      { kind: 'order', piece: ['P'], order: 'QUIET_2' },
      { kind: { toString: null } },
      { kind: ['resign'] },
      { kind: 'order', piece: 'P', order: { toString: null } },
      { kind: 'order', piece: 'P', order: 'QUIET_1', promotions: { victim: ['Q'] } },
    ];
    for (const command of commands) expect((await send('chorus', room.id, room.white, command, before.revision)).response.status).toBe(400);
    expect(await snapshot('chorus', room.id, room.white)).toEqual(before);
  });

  it('resolves competing joins atomically and rejects cross-game credentials', async () => {
    const created = await (await request('signal', '/rooms', {})).json() as Snapshot;
    const joins = await Promise.all([request('signal', '/rooms/' + created.roomId + '/join', { name: 'One' }), request('signal', '/rooms/' + created.roomId + '/join', { name: 'Two' })]);
    expect(joins.map(r => r.status).sort()).toEqual([200, 409]);
    const other = await pair('chimera');
    expect((await request('chimera', '/rooms/' + other.id, undefined, created.token)).status).toBe(403);
    const db = join(directory, 'isolation.sqlite'), store = new VariantStore(db, 'signal'); store.close();
    expect(() => new VariantStore(db, 'chimera')).toThrow('protocolMismatch');
  });

  it('retains accepted in-flight commands until HTTP drains and recovers the receipt', async () => {
    const room = await pair('signal'), state = await snapshot('signal', room.id, room.white);
    const input = { commandId: randomUUID(), expectedRevision: state.revision, command: state.legalActions[0] }, body = JSON.stringify(input);
    const address = new URL(origin), socket = connect(Number(address.port), address.hostname);
    socket.on('error', () => {}); let response = ''; socket.on('data', chunk => { response += chunk.toString(); });
    try {
      await once(socket, 'connect'); const accepted = once(app.server, 'request');
      socket.write(`POST /api/signal/rooms/${room.id}/commands HTTP/1.1\r\nHost: ${address.host}\r\nOrigin: ${origin}\r\nAuthorization: Bearer ${room.white}\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n` + body.slice(0, 1));
      await accepted; const received = once(socket, 'end'), closing = app.close(); expect(app.close()).toBe(closing);
      socket.write(body.slice(1)); await Promise.all([closing, received]); expect(response).toContain('200 OK');
      await boot(); const replay = await request('signal', '/rooms/' + room.id + '/commands', input, room.white);
      expect(replay.status).toBe(200); expect((await replay.json() as Snapshot).ack?.revision).toBe(state.revision + 1);
    } finally { socket.destroy(); }
  });

  it('rejects oversized bodies and expires inactive seats without declaring a winner', async () => {
    const oversized = await request('chorus', '/rooms', { name: 'x'.repeat(17_000) }); expect(oversized.status).toBe(413);
    const room = await pair('signal');
    let nested: unknown = 0; for (let depth = 0; depth < 30; depth++) nested = { nested };
    expect((await send('signal', room.id, room.white, { nested })).response.status).toBe(400);
    now += 86_400_001;
    expect((await request('signal', '/rooms/' + room.id, undefined, room.white)).status).toBe(404);
    expect((app.variants.services.get('signal')!.store.load(room.id)!.state as { result: unknown }).result).toBeNull();
    // Credentials are hashed before SQLite; raw bearer bytes never enter persistent files.
    await app.close();
    const bytes = await readFile(join(directory, 'remorse.sqlite.signal.sqlite'));
    expect(bytes.includes(Buffer.from(room.white))).toBe(false); expect(bytes.includes(Buffer.from(room.black))).toBe(false);
  });
});

describe('Veil · private scouting and durable rematch', () => {
  it('keeps the opposing revision, saves a spent scout and preserves both seats', async () => {
    const room = await pair('veil')
    const before = await snapshot('veil', room.id, room.black)
    const scout = await send('veil', room.id, room.white, { kind: 'scout', center: 28 })
    expect(scout.response.status).toBe(200)
    expect(scout.data.state).toMatchObject({ scout: 28, charges: 1, ply: 0 })
    expect(await snapshot('veil', room.id, room.black)).toEqual(before)
    await app.close(); await boot()
    const replay = await request('veil', '/rooms/' + room.id + '/commands', scout.envelope, room.white)
    expect((await replay.json()).ack).toEqual(scout.data.ack)
    expect(await snapshot('veil', room.id, room.black)).toEqual(before)
    const move = await send('veil', room.id, room.white, { kind: 'move', move: { from: 12, to: 28 } })
    expect(move.response.status).toBe(200)
    const otherTurn = await snapshot('veil', room.id, room.black)
    expect(otherTurn.revision).toBe(before.revision + 1)
    expect(otherTurn.state).toMatchObject({ scout: null, charges: 2, turn: 'black' })
    const resigned = await send('veil', room.id, room.black, { kind: 'resign' })
    expect(resigned.data.status).toBe('finished')
    expect((await send('veil', room.id, room.black, { kind: 'rematch' })).data.rematch).toEqual(['black'])
    const newGame = await send('veil', room.id, room.white, { kind: 'rematch' })
    expect(newGame.data).toMatchObject({ side: 'white', status: 'playing', rematch: [] })
    const newBlack = await snapshot('veil', room.id, room.black)
    expect(newBlack.revision).toBe(resigned.data.revision + 2)
    expect(newBlack.state).toMatchObject({ scout: null, charges: 2, turn: 'white', ply: 0 })
  })
})

describe('Synchro · simultaneous HTTP orders', () => {
  it('accepts both revisions concurrently, reveals a stable round and restores it from disk', async () => {
    const room = await pair('synchro')
    const white = await snapshot('synchro', room.id, room.white)
    const black = await snapshot('synchro', room.id, room.black)
    const [a, b] = await Promise.all([
      send('synchro', room.id, room.white, { kind: 'order', mode: 'move', move: { from: 12, to: 28 } }, white.revision),
      send('synchro', room.id, room.black, { kind: 'order', mode: 'move', move: { from: 52, to: 36 } }, black.revision),
    ])
    expect([a.response.status, b.response.status]).toEqual([200, 200])
    const revealed = await snapshot('synchro', room.id, room.white)
    expect(revealed.state).toMatchObject({ round: 1, pending: null })
    await app.close(); await boot()
    expect(await snapshot('synchro', room.id, room.white)).toEqual(revealed)
  })
})
describe('Two-Faced guest room', () => {
  it('pins the rules, records a knight changing form, and restarts only after both seats agree', async () => {
    const game = 'two-faced';
    const room = await pair(game);
    const first = await send(game, room.id, room.white, { kind: 'move', move: { from: 1, to: 18 } });
    expect(first.response.status).toBe(200);
    expect(first.data).toMatchObject({
      rulesVersion: 'two-faced-v1',
      state: { version: 'two-faced@1', ply: 1, position: { turn: 'black' },
        log: [{ side: 'white', move: { from: 1, to: 18 } }] },
    });
    const replied = await send(game, room.id, room.black, { kind: 'move', move: { from: 62, to: 45 } });
    expect(replied.response.status).toBe(200);
    expect((await snapshot(game, room.id, room.white)).state).toEqual(replied.data.state);
    expect((await send(game, room.id, room.black, { kind: 'offer-draw' })).response.status).toBe(200);
    expect((await send(game, room.id, room.black, { kind: 'accept-draw' })).response.status).toBe(400);
    const draw = await send(game, room.id, room.white, { kind: 'accept-draw' });
    expect(draw.data).toMatchObject({ status: 'finished', state: { end: { reason: 'agreement', winner: null } } });
    const waiting = await send(game, room.id, room.black, { kind: 'rematch' });
    expect(waiting.data).toMatchObject({ status: 'finished', rematch: ['black'] });
    await app.close(); await boot();
    expect((await snapshot(game, room.id, room.white)).rematch).toEqual(['black']);
    const tooEarly = await send(game, room.id, room.white, { kind: 'rematch' }, draw.data.revision - 1);
    expect(tooEarly.data.error).toBe('staleRevision');
    const again = await send(game, room.id, room.white, { kind: 'rematch' }, draw.data.revision);
    expect(again.data).toMatchObject({
      roomId: room.id, status: 'playing', rematch: [], revision: draw.data.revision + 2,
      state: { version: 'two-faced@1', ply: 0, end: null, position: { turn: 'white' } },
    });
    expect((await snapshot(game, room.id, room.black)).state).toEqual(again.data.state);
  });
});


it('Paradox persists the chosen half and the original coin receipt across a server restart', async () => {
  const room = await pair('paradox');
  expect((await send('paradox', room.id, room.white, {kind:'split',from:12,to:20,twin:28})).response.status).toBe(200);
  expect((await send('paradox', room.id, room.black, {kind:'move',from:51,to:35})).response.status).toBe(200);
  const probe = await send('paradox', room.id, room.white, {kind:'move',from:28,to:35});
  expect(probe.response.status).toBe(200);
  expect((probe.data.state as {history:{coins:unknown[]}[]}).history.at(-1)?.coins).toHaveLength(1);
  await app.close(); await boot();
  expect((await snapshot('paradox', room.id, room.black)).state).toEqual(probe.data.state);
  const replay = await (await request('paradox','/rooms/'+room.id+'/commands',probe.envelope,room.white)).json();
  expect(replay.state).toEqual(probe.data.state); expect(replay.ack).toEqual(probe.data.ack);
});

it('Umbra restores the same layers and anchor for both seats after restart and duplicate delivery', async () => {
  const room = await pair('umbra')
  const shifted = await send('umbra', room.id, room.white, {kind:'shift',layer:0,from:12})
  expect(shifted.response.status).toBe(200)
  expect(shifted.data.state).toMatchObject({anchors:[76]})
  await app.close(); await boot()
  expect((await snapshot('umbra',room.id,room.black)).state).toEqual(shifted.data.state)
  const retry=await (await request('umbra','/rooms/'+room.id+'/commands',shifted.envelope,room.white)).json()
  expect(retry.ack).toEqual(shifted.data.ack)
  expect((await send('umbra',room.id,room.black,{kind:'move',layer:0,from:52,to:36})).response.status).toBe(200)
  expect((await send('umbra',room.id,room.white,{kind:'shift',layer:1,from:12})).response.status).toBe(400)
  const step=await send('umbra',room.id,room.white,{kind:'move',layer:1,from:12,to:28})
  expect(step.data.state).toMatchObject({anchors:[],epLayer:1})
})

describe('Doubles guest room', () => {
  it('shares all six actual pairs before the first move and deals them once per game', async () => {
    const room = await pair('doubles');
    const before = room.created.state as DoublesState;
    expect(before.initialPairs).toHaveLength(6);
    expect(before.position.pairs).toEqual(before.initialPairs);
    expect(room.joined.state).toEqual(before);
    const white = await send('doubles', room.id, room.white, { kind: 'move', move: { from: 12, to: 28 } });
    expect(white.response.status).toBe(200);
    const black = await send('doubles', room.id, room.black, { kind: 'move', move: { from: 51, to: 35 } });
    expect(black.response.status).toBe(200);
    const capture = await send('doubles', room.id, room.white, { kind: 'move', move: { from: 28, to: 35 } });
    expect(capture.response.status).toBe(200);
    expect((capture.data.state as DoublesState).initialPairs).toEqual(before.initialPairs);
    await app.close(); await boot();
    expect((await snapshot('doubles', room.id, room.black)).state).toEqual(capture.data.state);
    await send('doubles', room.id, room.black, { kind: 'resign' });
    const first = await send('doubles', room.id, room.white, { kind: 'rematch' });
    expect(first.data.status).toBe('finished');
    const second = await send('doubles', room.id, room.black, { kind: 'rematch' }, first.data.revision - 1);
    expect(second.data.status).toBe('playing');
    const fresh = second.data.state as DoublesState;
    expect(fresh.ply).toBe(0);
    expect(fresh.initialPairs).toHaveLength(6);
    expect(fresh.position.pairs).toEqual(fresh.initialPairs);
    const retry = await request('doubles', '/rooms/' + room.id + '/commands', second.envelope, room.black);
    const repeated = await retry.json() as Snapshot;
    expect(repeated.ack).toEqual(second.data.ack);
    expect(repeated.state).toEqual(fresh);
    expect((await snapshot('doubles', room.id, room.white)).state).toEqual(fresh);
  });
});

describe('Borrowed Strike guest room', () => {
  it('lets a knight take a queen along her diagonal, retains its type, and restores both players', async () => {
    const game = 'borrowed-strike';
    const room = await pair(game);
    for (const [actor, from, to] of [
      [room.white, 1, 18], [room.black, 51, 43], [room.white, 18, 33], [room.black, 59, 51],
    ] as const) {
      expect((await send(game, room.id, actor, { kind: 'move', move: { from, to } })).response.status).toBe(200);
    }
    const capture = await send(game, room.id, room.white, { kind: 'move', move: { from: 33, to: 51 } });
    expect(capture.response.status).toBe(200);
    const state = capture.data.state as { version: string; position: { board: number[] }; log: unknown[] };
    expect(state.version).toBe('borrowed-strike@1');
    expect(state.log.at(-1)).toMatchObject({ side: 'white', borrowed: true, piece: 2, captured: -5 });
    expect(state.position.board[51]).toBe(2);
    const answer = await send(game, room.id, room.black, { kind: 'move', move: { from: 57, to: 51 } });
    expect(answer.response.status).toBe(200);
    await app.close(); await boot();
    const repeated = await request(game, '/rooms/' + room.id + '/commands', capture.envelope, room.white);
    const retry = await repeated.json() as Snapshot;
    expect(retry.ack).toEqual(capture.data.ack);
    expect(retry.state).toEqual(answer.data.state);
    expect((await snapshot(game, room.id, room.black)).state).toEqual(retry.state);
  });
});
describe('Market, Seam and Impostor guest rooms', () => {
  for (const game of ['market', 'seam', 'impostor'] as const) {
    it(game + ' combines two votes from the same final revision and deduplicates a delayed retry', async () => {
      const room = await pair(game);
      const ended = await send(game, room.id, room.white, { kind: 'resign' });
      expect(ended.data.status).toBe('finished');
      const revision = ended.data.revision;
      const vote = { kind: 'rematch' };
      const first = await send(game, room.id, room.white, vote, revision);
      expect(first.data.rematch).toEqual(['white']);
      expect((await send(game, room.id, room.black, vote, revision - 1)).data.error).toBe('staleRevision');
      const next = await send(game, room.id, room.black, vote, revision);
      expect(next.data).toMatchObject({ status: 'playing', rematch: [], revision: revision + 2 });
      const retry = await request(game, '/rooms/' + room.id + '/commands', first.envelope, room.white);
      expect(await retry.json()).toMatchObject({ ack: first.data.ack, status: 'playing', revision: revision + 2 });
      expect((await send(game, room.id, room.black, vote, revision)).data.error).toBe('staleRevision');
    });
  }

  it('keeps Impostor recruits private to their seats after restarting the server', async () => {
    const room = await pair('impostor');
    await send('impostor', room.id, room.white, { kind: 'recruit', origin: 57 });
    await send('impostor', room.id, room.black, { kind: 'recruit', origin: 1 });
    await app.close(); await boot();
    const [white, black] = await Promise.all([room.white, room.black].map(token => snapshot('impostor', room.id, token)));
    expect(white.state).toMatchObject({ special: { picks: { white: 57, black: null } } });
    expect(black.state).toMatchObject({ special: { picks: { white: null, black: 1 } } });
    for (const seat of [white, black]) {
      expect(seat.state).not.toHaveProperty('repetitions');
      expect(seat.state).not.toHaveProperty('publicCounts');
    }
    expect(black.legalActions).toEqual([]);
  });
});

it('Tricky Chess accepts no engine input, gives no analysis, and retains the same final record for both seats', async () => {
  const room = await pair('tricky');
  expect((await request('tricky','/rooms',{elo:800})).status).toBe(400);
  const a = await send('tricky',room.id,room.white,{kind:'analyse'});
  expect(a.response.status).toBe(400);
  const moves = ['f2f3','e7e5','g2g4','d8h4'];
  for (const [ply,uci] of moves.entries()) {
    const turn = ply%2 ? room.black : room.white;
    const r = await send('tricky',room.id,turn,{kind:'move',uci});
    expect(r.response.status).toBe(200);
    expect(JSON.stringify(r.data)).not.toMatch(/"(profile|eval|cp|elo|hint|trap|analysis|best|pv|score|maia)"/i);
    expect(r.data.status).toBe(ply===3?'finished':'playing');
  }
  await app.close(); await boot();
  const white=await snapshot('tricky',room.id,room.white);
  const black=await snapshot('tricky',room.id,room.black);
  expect(white.state).toMatchObject({moves,end:{winner:'black',reason:'mate'}});
  expect(white.state).toEqual(black.state);
  expect((await send('tricky',room.id,room.white,{kind:'rematch'})).data.status).toBe('finished');
  expect((await send('tricky',room.id,room.black,{kind:'rematch'})).data.status).toBe('playing');
});
