import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIVE_PROTOCOL, LiveRateWindow } from '@iva-games/session-kit';
import { KnockConnection } from '../src/client/network';
import { FirstPersonControls } from '../src/client/controls';
import { DEFAULT_SCENE_SETTINGS } from '../src/client/sceneTypes';
import { applyCommand, connectParticipant, createMission, setInput, stepMission, viewForParticipant } from '../src/core/mission';
import { KNOCK_CONTENT, KNOCK_RULES, KNOCK_WIRE } from '../src/core/version';
import type { CommandPayload, CommandReceipt, PlayerInput, PlayerView } from '../src/core/types';

// Transport-only fixtures: no browser, real socket, WebGL, audio or playthrough.
type Frame = Record<string, unknown>;
class MockWebSocket {
  static readonly OPEN = 1;
  static instances: MockWebSocket[] = [];
  readyState = MockWebSocket.OPEN;
  bufferedAmount = 0;
  readonly sent: Frame[] = [];
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly url: URL) { MockWebSocket.instances.push(this); }
  send(text: string): void { this.sent.push(JSON.parse(text) as Frame); }
  receive(value: unknown): void { this.onmessage?.({ data: JSON.stringify(value) }); }
  disconnect(code = 1006): void { this.readyState = 3; this.onclose?.({ code }); }
  close = vi.fn((code = 1000) => { this.disconnect(code); });
}

const base = { protocol: LIVE_PROTOCOL, wireVersion: KNOCK_WIRE, gameId: 'knock-first', rulesVersion: KNOCK_RULES, contentVersion: KNOCK_CONTENT, roomId: 'room-a', matchId: 'match-a' };
function snapshot(epoch = 'epoch-first-0001', tick = 1): Frame {
  const state = createMission({ seed: 29, participants: [
    { participantId: 'seat-a', playerId: 'account-a', displayName: 'A', kind: 'human' },
    { participantId: 'seat-b', playerId: 'account-b', displayName: 'B', kind: 'human' },
  ] });
  connectParticipant(state, 'seat-a'); state.tick = tick;
  return { ...base, type: 'snapshot', epoch, tick, serverTime: 1000, lastAcceptedSeq: -1, view: viewForParticipant(state, 'seat-a') };
}
function receipt(socket: MockWebSocket, command: Frame, epoch: string, overrides: Frame = {}): CommandReceipt {
  const result: CommandReceipt = { actionId: String(command.actionId), ok: true, code: 'OK', tick: 2, revision: 3 };
  socket.receive({ ...base, type: 'receipt', epoch, actionId: command.actionId, tick: 2, result, ...overrides });
  return result;
}
const sentCommands = (socket: MockWebSocket) => socket.sent.filter(frame => frame.type === 'command');

describe('Knock connection lifecycle and outbox (mocked WebSocket)', () => {
  let connection: KnockConnection;
  const onView = vi.fn(), onState = vi.fn(), onError = vi.fn();
  beforeEach(() => {
    vi.useFakeTimers(); vi.clearAllMocks(); MockWebSocket.instances = [];
    vi.stubGlobal('WebSocket', MockWebSocket);
    vi.stubGlobal('location', { origin: 'https://knock.test', protocol: 'https:' });
    connection = new KnockConnection('room-a', 'match-a', onView, onState, onError);
  });
  afterEach(() => { connection.close(); vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('sends exactly the seven runtime input fields even when scene input contains interact and other fields', () => {
    connection.start(); connection.start();
    const socket = MockWebSocket.instances[0]; expect(MockWebSocket.instances).toHaveLength(1);
    expect(String(socket.url)).toBe('wss://knock.test/api/platform/v1/rooms/room-a/live');
    const sceneInput = { moveX: 0.2, moveZ: -0.7, yaw: 0.4, pitch: -0.2, run: true, quiet: false, interact: true, hand: true, seq: 99, controllerEpoch: 99 };
    vi.advanceTimersByTime(34); expect(socket.sent).toEqual([]);
    socket.receive(snapshot()); connection.input(sceneInput); vi.advanceTimersByTime(34);
    expect(socket.sent).toHaveLength(1);
    expect(socket.sent[0]).toEqual({ protocol: LIVE_PROTOCOL, wireVersion: KNOCK_WIRE, roomId: 'room-a', matchId: 'match-a', epoch: 'epoch-first-0001', type: 'input', seq: 0,
      payload: { moveX: 0.2, moveZ: -0.7, yaw: 0.4, pitch: -0.2, run: true, quiet: false, hand: true } });
  });

  it('preserves authoritative yaw and pitch in neutral frames before renderer startup and after reconnect', () => {
    connection.start(); const first = MockWebSocket.instances[0], initial = snapshot();
    Object.assign((initial.view as PlayerView).self, { yaw: 1.2, pitch: -0.6 });
    first.receive(initial); vi.advanceTimersByTime(34);
    expect(first.sent[0].payload).toMatchObject({ moveX: 0, moveZ: 0, hand: false, yaw: 1.2, pitch: -0.6 });
    first.disconnect(); vi.advanceTimersByTime(350);
    const second = MockWebSocket.instances[1], restored = snapshot('epoch-restored-0001', 3);
    Object.assign((restored.view as PlayerView).self, { yaw: -2.1, pitch: 0.4 });
    second.receive(restored); vi.advanceTimersByTime(34);
    expect(second.sent[0].payload).toMatchObject({ moveX: 0, moveZ: 0, hand: false, yaw: -2.1, pitch: 0.4 });
  });

  it('uses a fresh flick aim for Q even when its immediate input exceeds the actual gateway rate window', async () => {
    class ElementTarget extends EventTarget { dataset: Record<string, string> = {}; focus = vi.fn(); closest(): null { return null; } }
    class DocumentTarget extends EventTarget { hidden = false; pointerLockElement = null; exitPointerLock = vi.fn(); }
    const win = new EventTarget(), canvas = new ElementTarget();
    vi.stubGlobal('window', win); vi.stubGlobal('document', new DocumentTarget()); vi.stubGlobal('HTMLElement', ElementTarget);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const state = createMission({ settings: { tutorial: true }, participants: [
      { participantId: 'seat-a', displayName: 'A', kind: 'human' },
      { participantId: 'seat-b', displayName: 'B', kind: 'human' },
    ] });
    const epoch = connectParticipant(state, 'seat-a');
    state.phase = 'active'; state.tutorial!.step = 2;
    state.actors[0].position = { x: .75, y: 0, z: 16.8 };
    connection.start(); const socket = MockWebSocket.instances[0], window = new LiveRateWindow(30);
    const deliverSnapshot = () => {
      const view = viewForParticipant(state, 'seat-a');
      socket.receive({ ...snapshot(), tick: state.tick, lastAcceptedSeq: view.self.acknowledgedSeq, view });
    };
    deliverSnapshot();
    // Thirty normal timer frames already occupy the real sliding gateway window.
    vi.advanceTimersByTime(1020);
    for (const frame of socket.sent) {
      expect(window.take((Number(frame.seq) + 1) * 34)).toBe(true);
      setInput(state, 'seat-a', { ...(frame.payload as PlayerInput), seq: Number(frame.seq), controllerEpoch: epoch });
    }
    deliverSnapshot();
    let consumed = socket.sent.length;
    let command: Promise<CommandReceipt> | undefined;
    const controls = new FirstPersonControls(canvas as unknown as HTMLCanvasElement, () => ({ ...DEFAULT_SCENE_SETTINGS, pointerLock: false }), {
      beforeAction: value => connection.input({ ...value, hand: value.interact }),
      action: kind => { if (kind === 'knock') command = connection.command({ type: 'knock' }); },
      pointerLock: () => {}, gesture: () => {},
    });
    try {
      controls.setActive(true);
      controls.look(Math.PI / 2 / .0022, 170);
      const key = new Event('keydown', { cancelable: true }); Object.assign(key, { code: 'KeyQ' }); win.dispatchEvent(key);
      // No rAF/input timer has sampled the flick. Its immediate extra input is
      // dropped by the real rate limiter; the command must not use the old yaw.
      const immediate = socket.sent.slice(consumed);
      expect(immediate).toHaveLength(1); expect(immediate[0].type).toBe('input');
      expect(window.take(1020)).toBe(false); consumed = socket.sent.length;
      vi.advanceTimersByTime(34);
      for (const frame of socket.sent.slice(consumed)) {
        expect(frame.type).toBe('input'); expect(window.take(1054)).toBe(true);
        setInput(state, 'seat-a', { ...(frame.payload as PlayerInput), seq: Number(frame.seq), controllerEpoch: epoch });
      }
      consumed = socket.sent.length; deliverSnapshot();
      for (const frame of socket.sent.slice(consumed)) {
        if (frame.type === 'command') {
          const result = applyCommand(state, 'seat-a', { actionId: String(frame.actionId), controllerEpoch: epoch,
            payload: (frame.payload as { payload: CommandPayload }).payload });
          socket.receive({ ...base, epoch: 'epoch-first-0001', type: 'receipt', actionId: frame.actionId, result });
        }
      }
      await expect(command).resolves.toMatchObject({ ok: true });
      expect(state.events.some(event => event.type === 'resonator' && event.actorId === 'seat-a')).toBe(true);
      stepMission(state); expect(state.tutorial!.step).toBe(3);
    } finally { controls.destroy(); }
  });

  it('does not establish scope from non-object, inconsistent or incomplete snapshots', () => {
    connection.start(); const socket = MockWebSocket.instances[0];
    socket.receive(null); socket.receive([]); socket.onmessage?.({ data: '{broken' });
    socket.receive({ ...snapshot(), epoch: '' });
    socket.receive({ ...snapshot(), tick: 99 });
    socket.receive({ ...snapshot(), view: { version: KNOCK_RULES } });
    socket.receive({ ...snapshot(), lastAcceptedSeq: 6 });
    expect(onView).not.toHaveBeenCalled(); expect(onState).not.toHaveBeenCalledWith('connected');
    vi.advanceTimersByTime(100); expect(socket.sent).toEqual([]);
    socket.receive(snapshot()); expect(onView).toHaveBeenCalledTimes(1); expect(onState).toHaveBeenLastCalledWith('connected');
  });

  it('keeps a real rescue held when the input timer fires before the renderer samples the E key', async () => {
    const state = createMission({ settings: { difficulty: 'calm' }, participants: [
      { participantId: 'seat-a', displayName: 'A', kind: 'human' },
      { participantId: 'seat-b', displayName: 'B', kind: 'human' },
    ] });
    const epoch = connectParticipant(state, 'seat-a');
    const [human, partner] = state.actors;
    state.phase = 'active'; partner.position = { ...human.position, x: human.position.x + 0.6 };
    partner.status = 'downed'; partner.downedRemaining = 90;
    connection.start(); const socket = MockWebSocket.instances[0];
    socket.receive({ ...snapshot(), view: viewForParticipant(state, human.id), tick: state.tick });
    let consumed = 0;
    const deliver = () => {
      for (const frame of socket.sent.slice(consumed)) {
        if (frame.type === 'input') setInput(state, human.id, { ...(frame.payload as PlayerInput), seq: Number(frame.seq), controllerEpoch: epoch });
        if (frame.type === 'command') {
          const result = applyCommand(state, human.id, { actionId: String(frame.actionId), controllerEpoch: epoch,
            payload: (frame.payload as { payload: CommandPayload }).payload });
          socket.receive({ ...base, epoch: 'epoch-first-0001', type: 'receipt', actionId: frame.actionId, result });
        }
      }
      consumed = socket.sent.length;
    };
    const down = connection.command({ type: 'hand', down: true });
    // Keydown sends its command before the next render/input sample. The
    // independent 34 ms transport timer must not cancel that new hold.
    vi.advanceTimersByTime(34); deliver(); stepMission(state);
    for (let tick = 0; tick < 65; tick++) {
      connection.input({ moveX: 0, moveZ: 0, yaw: 0, pitch: 0, run: false, quiet: false, hand: true });
      vi.advanceTimersByTime(34); deliver(); stepMission(state);
    }
    await expect(down).resolves.toMatchObject({ ok: true });
    expect(partner.status).toBe('active');
    expect(human.saves).toBe(1);
    const up = connection.command({ type: 'hand', down: false });
    vi.advanceTimersByTime(34); deliver(); await up;
    expect(human.input.hand).toBe(false);
  });

  it.each([
    [{ roomId: 'another-room' }, 'MATCH_CHANGED'],
    [{ matchId: 'another-match' }, 'MATCH_CHANGED'],
    [{ gameId: 'another-game' }, 'MATCH_CHANGED'],
    [{ contentVersion: 'old-content' }, 'INCOMPATIBLE_VERSION'],
  ] as const)('rejects incompatible initial scope %j', (change, code) => {
    connection.start(); const socket = MockWebSocket.instances[0]; socket.receive({ ...snapshot(), ...change });
    expect(onView).not.toHaveBeenCalled(); expect(onError).toHaveBeenCalledWith(code); expect(onState).toHaveBeenLastCalledWith('closed');
  });

  it('ordinary reconnect retains action ID and payload while updating both epochs, and ignores stale receipts', async () => {
    connection.start(); const first = MockWebSocket.instances[0]; first.receive(snapshot());
    const done = vi.fn(); const promise = connection.command({ type: 'door', doorId: 'C-X' }, 7).then(done);
    const original = sentCommands(first)[0]; first.disconnect(); vi.advanceTimersByTime(350);
    const second = MockWebSocket.instances[1]; second.receive(snapshot('epoch-second-0001', 3));
    const repeated = sentCommands(second)[0];
    expect(repeated.actionId).toBe(original.actionId); expect(repeated.expectedRevision).toBe(original.expectedRevision);
    expect(repeated.epoch).toBe('epoch-second-0001');
    expect(repeated.payload).toEqual({ payload: { type: 'door', doorId: 'C-X' }, expectedRevision: 7, epoch: 'epoch-second-0001' });
    receipt(first, original, 'epoch-first-0001');
    receipt(second, repeated, 'epoch-first-0001');
    second.receive({ ...base, type: 'error', epoch: 'epoch-first-0001', actionId: original.actionId, code: 'STALE_CONTROLLER' });
    receipt(second, repeated, 'epoch-second-0001', { result: null });
    await Promise.resolve(); expect(done).not.toHaveBeenCalled(); expect(onError).not.toHaveBeenCalled();
    const result = receipt(second, repeated, 'epoch-second-0001'); await promise; expect(done).toHaveBeenCalledExactlyOnceWith(result);
    second.receive(snapshot('epoch-second-0001', 4)); expect(sentCommands(second)).toHaveLength(1);
  });

  it('graphics suspend/resume preserves pending IDs and neutralizes controls until a fresh scope is established', async () => {
    connection.start(); const first = MockWebSocket.instances[0]; first.receive(snapshot());
    const movement = { moveX: 1, moveZ: 0, yaw: 0.3, pitch: 0, run: true, quiet: false, hand: true };
    connection.input(movement);
    const promise = connection.command({ type: 'takeTimer' }); const original = sentCommands(first)[0];
    connection.suspend(); connection.suspend(); connection.input(movement);
    vi.advanceTimersByTime(5000); expect(MockWebSocket.instances).toHaveLength(1);
    expect(first.close).toHaveBeenCalledTimes(1);
    connection.resume(); connection.resume(); expect(MockWebSocket.instances).toHaveLength(2);
    const second = MockWebSocket.instances[1]; vi.advanceTimersByTime(34); expect(second.sent).toEqual([]);
    second.receive(snapshot('epoch-restored-0001', 2));
    const repeated = sentCommands(second)[0]; expect(repeated.actionId).toBe(original.actionId);
    expect(repeated.payload).toEqual({ payload: { type: 'takeTimer' }, epoch: 'epoch-restored-0001' });
    vi.advanceTimersByTime(34);
    expect(second.sent.find(frame => frame.type === 'input')?.payload).toMatchObject({ moveX: 0, moveZ: 0, run: false, hand: false });
    const result = receipt(second, repeated, 'epoch-restored-0001'); await expect(promise).resolves.toEqual(result);
  });

  it('recovers an ambiguous gateway timeout with the same action ID instead of dropping the durable receipt', async () => {
    connection.start(); const first = MockWebSocket.instances[0]; first.receive(snapshot());
    const promise = connection.command({ type: 'placeTimer' }); const original = sentCommands(first)[0];
    first.receive({ ...base, type: 'error', epoch: 'epoch-first-0001', actionId: original.actionId, code: 'GAME_TIMEOUT' });
    first.disconnect(4003); vi.advanceTimersByTime(350);
    const second = MockWebSocket.instances[1]; second.receive(snapshot('epoch-second-0001', 2));
    const repeated = sentCommands(second)[0]; expect(repeated.actionId).toBe(original.actionId);
    await expect(promise).resolves.toEqual(receipt(second, repeated, 'epoch-second-0001'));
  });

  it('waits for explicit reclaim after supersession, preserving the unresolved action ID', async () => {
    connection.start(); const first = MockWebSocket.instances[0]; first.receive(snapshot());
    const promise = connection.command({ type: 'ready' }); const original = sentCommands(first)[0];
    first.disconnect(4001); vi.advanceTimersByTime(10000); expect(MockWebSocket.instances).toHaveLength(1);
    expect(onState).toHaveBeenLastCalledWith('superseded');
    connection.reclaim(); const second = MockWebSocket.instances[1]; second.receive(snapshot('epoch-reclaimed-0001', 2));
    const repeated = sentCommands(second)[0]; expect(repeated.actionId).toBe(original.actionId);
    await expect(promise).resolves.toEqual(receipt(second, repeated, 'epoch-reclaimed-0001'));
  });

  it('final close rejects pending commands, clears retries and cannot reopen via resume/reclaim/start', async () => {
    connection.start(); const first = MockWebSocket.instances[0]; first.receive(snapshot());
    const result = connection.command({ type: 'knock' }).catch(error => error as Error);
    first.disconnect(); connection.close(); connection.close(); connection.resume(); connection.reclaim(); connection.start();
    vi.advanceTimersByTime(10000); expect(MockWebSocket.instances).toHaveLength(1);
    expect(await result).toMatchObject({ message: 'CLOSED' });
    await expect(connection.command({ type: 'knock' })).rejects.toThrow('CLOSED');
    expect(onState.mock.calls.filter(([state]) => state === 'closed')).toHaveLength(1);
  });
});
