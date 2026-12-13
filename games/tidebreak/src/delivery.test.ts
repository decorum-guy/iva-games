import { describe, it, expect, vi } from 'vitest';
import { link } from './network';
import { initialDrive, createRace } from './race';

class Socket {
  readyState = 1;
  bufferedAmount = 0;
  static sockets: Socket[] = [];
  sent: string[] = [];
  constructor() {
    Socket.sockets.push(this);
  }
  close() {
    this.readyState = 3;
  } // simulate a stuck closing handshake
  send(data: string) {
    this.sent.push(data);
  }
  onmessage?: (e: { data: string }) => void;
  snapshot(tick: number, phase: string) {
    this.onmessage?.({
      data: JSON.stringify({
        type: 'snapshot',
        epoch: 'test',
        wireVersion: 'tidebreak-live@1',
        gameId: 'tidebreak',
        roomId: 'local',
        matchId: 'run',
        tick,
        lastAcceptedSeq: -1,
        view: { race: createRace(), pilots: [{ ready: true }], me: 0, events: [], phase, remaining: 2 },
      }),
    });
  }
}
describe('live delivery', () => {
  it('ignores stale sockets and ticks, coalesces controls and recovers a silent countdown', () => {
    vi.useFakeTimers();
    const target = new EventTarget();
    vi.stubGlobal('document', target);
    vi.stubGlobal('window', Object.assign(new EventTarget(), { setInterval, setTimeout }));
    vi.stubGlobal('location', { href: 'http://localhost/' });
    vi.stubGlobal('WebSocket', Socket);
    const drive = initialDrive();
    const net = link({ roomId: 'local', matchId: 'run', locale: 'ru' }, drive, 0);
    try {
      const first = Socket.sockets.at(-1)!;
      first.snapshot(100, 'start');
      vi.advanceTimersByTime(54);
      drive.axis = 1;
      net.flush();
      net.flush();
      expect(first.sent).toHaveLength(2);
      expect(JSON.parse(first.sent[1]).payload.axis).toBe(1);
      vi.advanceTimersByTime(620);
      expect(net.countdown).toBeLessThan(1.5);
      expect(net.status).toBe('waiting');
      vi.advanceTimersByTime(820);
      const next = Socket.sockets.at(-1)!;
      expect(next).not.toBe(first);
      next.snapshot(360, 'race');
      next.snapshot(160, 'start');
      first.snapshot(600, 'result');
      expect(net.status).toBe('live');
      expect(net.current?.phase).toBe('race');
    } finally {
      net.close();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});
