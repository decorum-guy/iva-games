import type { LiveScope, LiveServerFrame } from '@iva-games/session-kit';
import { END, type Mine, type Command } from './mine';
export type RoomLink = {
  roomId: string;
  matchId: string;
  finished: boolean;
  fetchResult: () => Promise<{ mine: Mine; me: number }>;
};
export function connect(link: RoomLink, update: (m: Mine, i: number) => void, status: (s: string) => void) {
  let ws: WebSocket | undefined,
    scope: LiveScope | undefined,
    serial = 0,
    last = 0,
    finished = link.finished,
    stopped = false,
    delay = 600,
    retry = 0;
  const url = new URL('/api/platform/v1/rooms/' + encodeURIComponent(link.roomId) + '/live', location.href);
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  function stop() {
    stopped = true;
    clearTimeout(retry);
    clearInterval(watch);
    ws?.close();
    scope = undefined;
  }
  function later() {
    if (stopped) return;
    status('offline');
    clearTimeout(retry);
    retry = window.setTimeout(open, delay);
    delay = Math.min(5000, delay * 1.6);
  }
  function open() {
    if (stopped) return;
    scope = undefined;
    if (finished) {
      link
        .fetchResult()
        .then(({ mine, me }) => {
          if (!stopped) {
            update(mine, me);
            status('');
            stop();
          }
        })
        .catch(later);
      return;
    }
    const sock = new WebSocket(url);
    ws = sock;
    last = performance.now();
    let tick = -1;
    sock.onmessage = (e) => {
      if (stopped || sock !== ws) return;
      const f = JSON.parse(e.data) as LiveServerFrame;
      if (f.type === 'error') {
        if (f.code === 'LIVE_SCOPE_MISMATCH') {
          status('moved');
          stop();
        }
        return;
      }
      if (f.type !== 'snapshot') return;
      const { protocol, wireVersion, epoch, roomId, matchId } = f;
      if (
        roomId !== link.roomId ||
        matchId !== link.matchId ||
        wireVersion !== 'gold-vein-live@1' ||
        f.gameId !== 'gold-vein'
      ) {
        status('moved');
        stop();
        return;
      }
      if (f.tick <= tick) return;
      scope = { protocol, wireVersion, epoch, roomId, matchId };
      last = performance.now();
      delay = 600;
      tick = f.tick;
      const { mine, me } = f.view as { mine: Omit<Mine, 'tiles'> & { tiles: string }; me: number };
      update({ ...mine, tiles: Array.from(mine.tiles, (c) => c.charCodeAt(0) - 65) }, me);
      status('');
      if (tick === END) stop();
    };
    sock.onclose = (e) => {
      if (stopped || ws !== sock) return;
      scope = undefined;
      if (e.code === 4001) {
        status('moved');
        stop();
      } else later();
    };
  }
  const watch = window.setInterval(() => {
    if (ws && ws.readyState < 2) if (performance.now() - last > 5000) ws?.close();
  }, 1000);
  open();
  return {
    stop,
    finish() {
      // The room may complete while this client has missed the last live frame.
      if (finished || stopped) return;
      finished = true;
      clearTimeout(retry);
      const old = ws;
      ws = undefined;
      old?.close();
      open();
    },
    send(payload: Command) {
      if (!stopped && scope && ws?.readyState === 1)
        ws.send(JSON.stringify({ ...scope, type: 'input', seq: ++serial, payload }));
    },
  };
}
