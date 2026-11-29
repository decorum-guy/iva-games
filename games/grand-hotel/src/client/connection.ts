import { LIVE_PROTOCOL } from '@iva-games/session-kit';
import type { LiveScope } from '@iva-games/session-kit';
import type { HotelCommand, HotelInput, HotelView } from '../types';

const WIRE_VERSION = 'grand-hotel-wire@1';
export type HotelConnectionState =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'taken-over'
  | 'error'
  | 'closed';
export interface HotelConnectionStatus {
  state: HotelConnectionState;
  code?: string;
  pending: number;
}
export class HotelConnectionError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = 'HotelConnectionError';
  }
}
interface PendingCommand {
  id: string;
  payload: HotelCommand;
  expectedRevision: number;
  createdAt: number;
  sentAt: number;
  resolve: (view: HotelView) => void;
  reject: (error: HotelConnectionError) => void;
}
const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
function isView(value: unknown): value is HotelView {
  return (
    isObject(value) &&
    typeof value.you === 'string' &&
    typeof value.phaseId === 'string' &&
    Number.isSafeInteger(value.tick) &&
    Number.isSafeInteger(value.revision) &&
    isObject(value.arena) &&
    Array.isArray(value.roster) &&
    Array.isArray(value.results) &&
    isObject(value.scores) &&
    isObject(value.settings)
  );
}

/** Same-origin account cookies are handled by the browser. No credentials,
 * participant identities or caller-supplied clock are sent in the URL.
 * Unacknowledged commands retain their ID/payload/revision across reconnects.
 */
export class HotelConnection {
  view?: HotelView;
  private socket?: WebSocket;
  private scope?: LiveScope;
  private seq = 0;
  private retries = 0;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private readonly inputTimer: ReturnType<typeof setInterval>;
  private readonly pending = new Map<string, PendingCommand>();
  private latestInput?: HotelInput;
  private lastInputSentAt = 0;
  private stopped = false;
  private state: HotelConnectionState = 'connecting';

  constructor(
    readonly roomId: string,
    private readonly onView: (view: HotelView) => void,
    private readonly onStatus: (status: HotelConnectionStatus) => void
  ) {
    this.open();
    this.inputTimer = setInterval(() => this.flush(), 50);
    window.addEventListener('online', this.online);
    window.addEventListener('blur', this.blur);
    document.addEventListener('visibilitychange', this.visibility);
  }
  private status(state: HotelConnectionState, code?: string): void {
    this.state = state;
    this.onStatus({ state, ...(code ? { code } : {}), pending: this.pending.size });
  }
  private readonly online = () => {
    if (
      this.stopped ||
      this.state === 'taken-over' ||
      this.state === 'error' ||
      this.state === 'connected'
    )
      return;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    this.open();
  };
  private readonly blur = () => {
    if (this.latestInput)
      this.latestInput = { ...this.latestInput, moveX: 0, moveZ: 0, held: false, secondary: false };
    this.flush();
  };
  private readonly visibility = () => {
    if (document.hidden) this.blur();
  };
  private open(): void {
    if (this.stopped) return;
    this.scope = undefined;
    this.seq = 0;
    this.status(this.retries ? 'reconnecting' : 'connecting');
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(
      `${protocol}//${location.host}/api/platform/v1/rooms/${encodeURIComponent(this.roomId)}/live`
    );
    this.socket = socket;
    socket.onmessage = (event) => {
      if (this.socket === socket && !this.stopped) this.receive(event.data);
    };
    socket.onerror = () => {
      /* onclose owns a single reconnect timer. */
    };
    socket.onclose = (event) => {
      if (this.socket !== socket || this.stopped) return;
      this.scope = undefined;
      if (event.code === 4001) {
        this.stopWith('taken-over', 'LIVE_SUPERSEDED');
        return;
      }
      if (event.code === 4003 || event.code === 1008) {
        this.stopWith('error', 'SESSION_REQUIRED');
        return;
      }
      this.retries++;
      if (this.retries > 12) {
        this.stopWith('error', 'CONNECTION_FAILED');
        return;
      }
      this.status('reconnecting');
      this.reconnectTimer = setTimeout(
        () => {
          this.reconnectTimer = undefined;
          this.open();
        },
        Math.min(8000, 500 * 2 ** Math.min(4, this.retries - 1))
      );
    };
  }
  private receive(raw: unknown): void {
    if (typeof raw !== 'string' || raw.length > 524288) {
      this.stopWith('error', 'INVALID_RESPONSE');
      return;
    }
    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      this.stopWith('error', 'INVALID_RESPONSE');
      return;
    }
    if (
      !isObject(value) ||
      value.protocol !== LIVE_PROTOCOL ||
      value.wireVersion !== WIRE_VERSION ||
      value.roomId !== this.roomId ||
      value.gameId !== 'grand-hotel' ||
      typeof value.matchId !== 'string' ||
      typeof value.epoch !== 'string'
    ) {
      this.stopWith('error', 'INCOMPATIBLE_VERSION');
      return;
    }
    if (!this.scope) {
      if (value.type !== 'snapshot' || !isView(value.view)) return;
      this.scope = {
        protocol: LIVE_PROTOCOL,
        wireVersion: WIRE_VERSION,
        roomId: this.roomId,
        matchId: value.matchId,
        epoch: value.epoch,
      };
      // A new authenticated connection may resume a durable checkpoint after
      // a server crash. Its first snapshot is authoritative even when its tick
      // predates the old socket's last transient frame. Ordering applies within
      // this epoch; old socket messages are already rejected in onmessage.
      this.view = undefined;
      this.latestInput = undefined;
      this.lastInputSentAt = 0;
      this.retries = 0;
      this.seq = 0;
      this.status('connected');
      // A lost receipt may already be committed in an older phase: resend its
      // identical command first, so the server can return the durable receipt.
      for (const command of this.pending.values()) command.sentAt = 0;
    }
    if (value.matchId !== this.scope.matchId || value.epoch !== this.scope.epoch) return;
    if (value.type === 'snapshot') {
      if (!isView(value.view)) {
        this.stopWith('error', 'INVALID_RESPONSE');
        return;
      }
      this.acceptView(value.view);
      this.flush();
    } else if (value.type === 'receipt' && typeof value.actionId === 'string') {
      const pending = this.pending.get(value.actionId);
      if (!pending) return;
      this.pending.delete(value.actionId);
      if (isView(value.result)) {
        this.acceptView(value.result);
        pending.resolve(value.result);
      } else pending.reject(new HotelConnectionError('INVALID_RESPONSE'));
      this.status('connected');
    } else if (value.type === 'error' && typeof value.code === 'string') {
      const pending =
        typeof value.actionId === 'string' ? this.pending.get(value.actionId) : undefined;
      if (pending && value.code === 'RATE_LIMITED') {
        pending.sentAt = Date.now() + 1000;
        return;
      }
      if (pending) {
        this.pending.delete(pending.id);
        pending.reject(new HotelConnectionError(value.code));
      }
      if (
        [
          'FORBIDDEN',
          'SESSION_REQUIRED',
          'MATCH_NOT_FOUND',
          'INCOMPATIBLE_VERSION',
          'GAME_STORAGE_UNAVAILABLE',
        ].includes(value.code)
      ) {
        this.stopWith('error', value.code);
      } else if (value.code === 'LIVE_SUPERSEDED') this.stopWith('taken-over', value.code);
      else this.status(this.state, value.code);
    }
  }
  private acceptView(view: HotelView): void {
    if (
      this.view &&
      (view.tick < this.view.tick ||
        (view.tick === this.view.tick && view.revision < this.view.revision))
    )
      return;
    if (this.view && this.view.phaseId !== view.phaseId) this.latestInput = undefined;
    this.view = view;
    this.onView(view);
  }
  input(input: HotelInput): void {
    this.latestInput = document.hidden
      ? { ...input, moveX: 0, moveZ: 0, held: false, secondary: false }
      : { ...input };
  }
  command(command: HotelCommand): Promise<HotelView> {
    if (this.stopped || this.state === 'taken-over' || this.state === 'error')
      return Promise.reject(new HotelConnectionError('CONNECTION_CLOSED'));
    if (!this.view || this.pending.size >= 8)
      return Promise.reject(new HotelConnectionError('NOT_READY'));
    const payload = structuredClone(command);
    const expectedRevision = this.view.revision;
    return new Promise<HotelView>((resolve, reject) => {
      const id = crypto.randomUUID();
      this.pending.set(id, {
        id,
        payload,
        expectedRevision,
        createdAt: Date.now(),
        sentAt: 0,
        resolve,
        reject,
      });
      this.flush();
      this.status(this.state);
    });
  }
  private flush(): void {
    if (this.stopped) return;
    const now = Date.now();
    for (const pending of this.pending.values()) {
      if (now - pending.createdAt > 30_000) {
        this.pending.delete(pending.id);
        pending.reject(new HotelConnectionError('ACTION_UNCONFIRMED'));
        this.status(this.state, 'ACTION_UNCONFIRMED');
      }
    }
    if (
      !this.scope ||
      this.socket?.readyState !== WebSocket.OPEN ||
      this.socket.bufferedAmount > 64_000
    )
      return;
    if (
      this.latestInput &&
      this.latestInput.phaseId === this.view?.phaseId &&
      now - this.lastInputSentAt >= 40
    ) {
      this.socket.send(
        JSON.stringify({ ...this.scope, type: 'input', seq: this.seq++, payload: this.latestInput })
      );
      this.lastInputSentAt = now;
    }
    for (const pending of this.pending.values()) {
      if (pending.sentAt && now - pending.sentAt < 3000) continue;
      this.socket.send(
        JSON.stringify({
          ...this.scope,
          type: 'command',
          actionId: pending.id,
          expectedRevision: pending.expectedRevision,
          payload: pending.payload,
        })
      );
      pending.sentAt = now;
    }
  }
  private stopWith(state: 'taken-over' | 'error', code: string): void {
    this.status(state, code);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    const socket = this.socket;
    this.socket = undefined;
    this.scope = undefined;
    socket?.close();
    for (const pending of this.pending.values()) pending.reject(new HotelConnectionError(code));
    this.pending.clear();
  }
  dispose(): void {
    if (this.stopped) return;
    this.stopped = true;
    clearInterval(this.inputTimer);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    window.removeEventListener('online', this.online);
    window.removeEventListener('blur', this.blur);
    document.removeEventListener('visibilitychange', this.visibility);
    this.socket?.close(1000, 'Leaving room');
    for (const pending of this.pending.values())
      pending.reject(new HotelConnectionError('CONNECTION_CLOSED'));
    this.pending.clear();
    this.status('closed');
  }
}
