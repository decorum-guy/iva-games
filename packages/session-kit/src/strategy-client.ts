import type { LiveScope, LiveServerFrame } from './realtime';

type Frame<S> = { me: number; state: S };
export interface StrategyLink<S> {
  roomId: string;
  matchId: string;
  finished: boolean;
  fetchResult: () => Promise<Frame<S>>;
}

/** Only one socket owns a seat. Never replay a purchase into a new epoch.
 * If the last snapshot was lost, the portal's finished flag opens the HTTP receipt. */
export function strategyClient<S extends { tick: number }, C>(game: string, end: number) {
  return (link: StrategyLink<S>, update: (state: S, index: number) => void, status: (s: string) => void) => {
    const url = new URL('/api/platform/v1/rooms/' + encodeURIComponent(link.roomId) + '/live', location.href);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    let socket: WebSocket | undefined, scope: LiveScope | undefined;
    let received = 0,
      serial = 0,
      stopped = false,
      finished = link.finished,
      delay = 500,
      retry = 0;
    function reset() {
      clearTimeout(retry);
      scope = undefined;
      const old = socket;
      socket = undefined;
      old?.close();
    }
    function stop() {
      stopped = true;
      reset();
      window.clearInterval(watch);
    }
    function moved() {
      status('moved');
      stop();
    }
    function reconnect() {
      if (stopped) return;
      reset();
      status('offline');
      retry = window.setTimeout(open, delay);
      delay = Math.min(5000, delay * 1.6);
    }
    function open() {
      if (stopped) return;
      if (finished) {
        void link
          .fetchResult()
          .then(({ state, me }) => {
            if (stopped) return;
            if (state.tick < end) {
              reconnect();
              return;
            }
            update(state, me);
            status('');
            stop();
          })
          .catch(reconnect);
        return;
      }
      const ws = new WebSocket(url);
      socket = ws;
      received = performance.now();
      let tick = -1;
      ws.onmessage = (e) => {
        if (stopped || socket !== ws) return;
        const frame = JSON.parse(e.data) as LiveServerFrame;
        if (frame.type === 'error') {
          if (['STALE_EPOCH', 'LIVE_SCOPE_MISMATCH'].includes(frame.code)) moved();
          return;
        }
        if (frame.type !== 'snapshot') return;
        const { roomId, matchId, protocol, epoch, wireVersion, gameId } = frame;
        if (
          protocol !== 'iva-live@1' ||
          gameId !== game ||
          roomId !== link.roomId ||
          matchId !== link.matchId ||
          wireVersion !== game + '-live@1' ||
          (scope && scope.epoch !== epoch)
        ) {
          moved();
          return;
        }
        received = performance.now();
        if (frame.tick <= tick) return;
        tick = frame.tick;
        delay = 500;
        scope = { roomId, matchId, protocol, epoch, wireVersion };
        const { state, me } = frame.view as Frame<S>;
        update(state, me);
        status('');
        if (tick >= end) stop();
      };
      ws.onclose = (e) => {
        if (!stopped && socket === ws) {
          if (e.code === 4001) moved();
          else reconnect();
        }
      };
    }
    const watch = window.setInterval(() => {
      if (socket && performance.now() - received > 5000) reconnect();
    }, 1000);
    open();
    return {
      stop,
      finish() {
        if (finished || stopped) return;
        finished = true;
        reset();
        open();
      },
      send(payload: C) {
        if (!stopped && scope && socket?.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ ...scope, type: 'input', seq: ++serial, payload }));
          return true;
        }
        return false;
      },
    };
  };
}
