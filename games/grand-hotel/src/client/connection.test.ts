import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HotelConnection } from './connection';
import type { HotelView } from '../types';

/** A transport unit double, separate from the real ws/HTTP integration suite. */
class SocketDouble {
  static OPEN = 1;
  static instances: SocketDouble[] = [];
  readyState = 0;
  bufferedAmount = 0;
  sent: Record<string, unknown>[] = [];
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly url: string) {
    SocketDouble.instances.push(this);
  }
  send(data: string) {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }
  close(code = 1000) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
  message(value: unknown) {
    this.readyState = 1;
    this.onmessage?.({ data: JSON.stringify(value) });
  }
}
const connections: HotelConnection[] = [];
function view(tick = 0, phaseId = 'round-one'): HotelView {
  return {
    version: 'grand-hotel-v1',
    tick,
    revision: tick,
    phase: 'playing',
    phaseTime: 0,
    phaseId,
    settings: { mode: 'custom', playlist: [{ gameId: 'ricochet', rounds: 1 }], shuffle: false },
    roster: [],
    showIndex: 0,
    roundIndex: 0,
    arena: {
      gameId: 'ricochet',
      seed: 0,
      elapsed: 0,
      duration: 40,
      variant: 0,
      players: [],
      entities: [],
      data: {},
      secrets: {},
      events: [],
      eventSeq: 0,
      complete: false,
      success: false,
    },
    results: [],
    scores: {},
    ready: [],
    you: 'seat-one',
  };
}
function frame(value: HotelView, epoch = 'epoch-one') {
  return {
    protocol: 'iva-live@1',
    wireVersion: 'grand-hotel-wire@1',
    roomId: 'room-one',
    matchId: 'match-one',
    epoch,
    gameId: 'grand-hotel',
    rulesVersion: 'grand-hotel-v1',
    contentVersion: 'grand-hotel-2026.1',
    type: 'snapshot',
    tick: value.tick,
    serverTime: Date.now(),
    lastAcceptedSeq: -1,
    view: value,
  };
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(10000);
  SocketDouble.instances = [];
  vi.stubGlobal('WebSocket', SocketDouble);
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false }));
  vi.stubGlobal('location', { protocol: 'https:', host: 'iva.example' });
});
afterEach(() => {
  connections.forEach((c) => c.dispose());
  connections.length = 0;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
function connect() {
  const onView = vi.fn(),
    onStatus = vi.fn();
  const connection = new HotelConnection('room-one', onView, onStatus);
  connections.push(connection);
  return { connection, onView, onStatus, socket: SocketDouble.instances[0] };
}

describe('Grand Hotel client connection', () => {
  it('uses same-origin cookies without tokens and caps repeated snapshots/input to 25 Hz', () => {
    const c = connect();
    expect(c.socket.url).toBe('wss://iva.example/api/platform/v1/rooms/room-one/live');
    c.socket.message(frame(view()));
    c.connection.input({
      phaseId: 'round-one',
      moveX: 1,
      moveZ: 0,
      aimX: 1,
      aimZ: 1,
      held: true,
      secondary: false,
    });
    for (let i = 0; i < 100; i++) {
      vi.advanceTimersByTime(10);
      c.socket.message(frame(view(i)));
    }
    const inputs = c.socket.sent.filter((f) => f.type === 'input');
    expect(inputs.length).toBeGreaterThanOrEqual(19);
    expect(inputs.length).toBeLessThanOrEqual(25);
    expect(inputs.every((f, i) => f.seq === i)).toBe(true);
    window.dispatchEvent(new Event('blur'));
    vi.advanceTimersByTime(50);
    expect(c.socket.sent.at(-1)?.payload).toMatchObject({
      moveX: 0,
      moveZ: 0,
      held: false,
      secondary: false,
    });
  });

  it('reconnects using the identical command ID and payload, then accepts its receipt once', async () => {
    const c = connect();
    c.socket.message(frame(view()));
    const promise = c.connection.command({ phaseId: 'round-one', action: { kind: 'reload' } });
    const original = c.socket.sent.find((f) => f.type === 'command')!;
    c.socket.close(1006);
    vi.advanceTimersByTime(500);
    const replacement = SocketDouble.instances[1];
    replacement.message(frame(view(2), 'epoch-two'));
    const retry = replacement.sent.find((f) => f.type === 'command')!;
    expect(retry).toEqual({ ...original, epoch: 'epoch-two' });
    replacement.message({
      ...frame(view(2), 'epoch-two'),
      type: 'receipt',
      actionId: retry.actionId,
      result: view(2),
    });
    expect(await promise).toEqual(view(2));
    vi.advanceTimersByTime(4000);
    expect(replacement.sent.filter((f) => f.type === 'command')).toHaveLength(1);
  });

  it('never rolls back a new phase to a late durable receipt and clears held old-phase input', async () => {
    const c = connect();
    c.socket.message(frame(view()));
    c.connection.input({
      phaseId: 'round-one',
      moveX: 1,
      moveZ: 0,
      aimX: 1,
      aimZ: 1,
      held: true,
      secondary: false,
    });
    const promise = c.connection.command({ phaseId: 'round-one', action: { kind: 'reload' } });
    const action = c.socket.sent.find((f) => f.type === 'command')!;
    c.socket.message(frame(view(10, 'round-two')));
    c.socket.message({
      ...frame(view(1)),
      type: 'receipt',
      actionId: action.actionId,
      result: view(1),
    });
    await promise;
    expect(c.connection.view?.phaseId).toBe('round-two');
    const count = c.socket.sent.filter((f) => f.type === 'input').length;
    vi.advanceTimersByTime(500);
    expect(c.socket.sent.filter((f) => f.type === 'input')).toHaveLength(count);
  });

  it('accepts the new epoch checkpoint immediately after a server restart', () => {
    const c = connect();
    c.socket.message(frame(view(100)));
    c.connection.input({
      phaseId: 'round-one', moveX: 1, moveZ: 0, aimX: 1, aimZ: 1,
      held: true, secondary: false,
    });
    c.socket.close(1006);
    vi.advanceTimersByTime(500);
    const replacement = SocketDouble.instances[1];
    // Continuous simulation can be newer than the last durable checkpoint.
    // The new socket/epoch is authoritative even if its tick has gone back.
    replacement.message(frame(view(92), 'epoch-restored'));
    expect(c.connection.view?.tick).toBe(92);
    expect(c.onView).toHaveBeenLastCalledWith(view(92));
    expect(replacement.sent.filter((f) => f.type === 'input')).toHaveLength(0);
    // A late message from the replaced transport cannot undo the checkpoint.
    c.socket.message(frame(view(101)));
    expect(c.connection.view?.tick).toBe(92);
    replacement.message(frame(view(91), 'epoch-restored'));
    expect(c.connection.view?.tick).toBe(92);
    replacement.message(frame(view(93), 'epoch-restored'));
    expect(c.connection.view?.tick).toBe(93);
  });

  it('stops reconnecting after another tab takes the seat', async () => {
    const c = connect();
    c.socket.message(frame(view()));
    c.socket.close(4001);
    expect(c.onStatus).toHaveBeenLastCalledWith(expect.objectContaining({ state: 'taken-over' }));
    vi.advanceTimersByTime(60000);
    expect(SocketDouble.instances).toHaveLength(1);
    await expect(
      c.connection.command({ phaseId: 'round-one', action: { kind: 'reload' } })
    ).rejects.toMatchObject({ code: 'CONNECTION_CLOSED' });
  });
});
