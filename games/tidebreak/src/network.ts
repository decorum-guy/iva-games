import { clamp, mix, yaw, LENGTH, type Drive, type Race } from './race';
import type { Connection, RaceView } from './online';
import type { LiveScope, LiveServerFrame } from '@iva-games/session-kit';

export function link({ roomId, matchId }: Connection, drive: Drive, hull: number) {
  let socket: WebSocket | undefined,
    scope: LiveScope | undefined,
    seq = 0,
    last = 0;
  let retry = 0,
    stopped = false,
    moved = false,
    ready = false,
    view: RaceView | undefined;
  function connect() {
    last = performance.now();
    const url = new URL('/api/platform/v1/rooms/' + encodeURIComponent(roomId) + '/live', location.href);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = (socket = new WebSocket(url));
    ws.onmessage = (e) => {
      if (stopped || socket !== ws) return;
      const frame = JSON.parse(e.data) as LiveServerFrame;
      if (frame.type === 'error' && frame.code === 'LIVE_SCOPE_MISMATCH') {
        stopped = true;
        ws.close();
        return;
      }
      if (frame.type !== 'snapshot') return;
      const { epoch, protocol, wireVersion } = frame;
      if (
        frame.matchId !== matchId ||
        frame.roomId !== roomId ||
        frame.gameId !== 'tidebreak' ||
        wireVersion !== 'tidebreak-live@1'
      ) {
        moved = true;
        ws.close();
        return;
      }
      last = performance.now();
      scope = { epoch, protocol, wireVersion, roomId, matchId };
      view = frame.view as RaceView;
      // The final classification is immutable. The room poll owns rematches.
      if (view.phase === 'result') {
        stopped = true;
        clearInterval(interval);
        ws.close();
      }
      if (view.pilots[view.me].ready || view.phase !== 'garage') {
        hull = view.race.hull;
        ready = true;
      }
    };
    ws.onclose = (e) => {
      if (socket !== ws) return;
      scope = undefined;
      if (e.code === 4001 || e.code === 4003) moved = true;
      if (!stopped && !moved) retry = window.setTimeout(connect, 1250);
    };
  }
  connect();
  const interval = window.setInterval(() => {
    if (!socket || moved) return;
    if (performance.now() - last > 4500) {
      socket.close();
      return;
    }
    if (scope && socket.readyState === 1 && socket.bufferedAmount < 4096 && view?.phase !== 'result')
      socket.send(
        JSON.stringify({
          ...scope,
          type: 'input',
          seq: ++seq,
          payload: { ...drive, throttle: drive.throttle ?? 0, hull, ready },
        }),
      );
  }, 50);
  return {
    get current() {
      return view;
    },
    get status() {
      if (view?.phase === 'result') return 'live';
      return moved ? 'moved' : scope && performance.now() - last < 1600 ? 'live' : 'waiting';
    },
    get hull() {
      return hull;
    },
    get ready() {
      return ready;
    },
    select(n: number) {
      if (!ready) hull = n;
    },
    confirm() {
      ready = true;
    },
    // Predict only the rendered transforms between snapshots. Collision,
    // pickup, rank and finish events always come from the authoritative clock.
    sample(previous: Race, dt: number) {
      const state = view!.race;
      if (view!.phase !== 'race' || state.racers[0].finished) return state;
      const lag = clamp((performance.now() - last) / 1000, 0, 0.14);
      const racers = state.racers.map((p, i) => {
        const old = previous.racers[i],
          speed = p.speed * Math.cos(yaw(p.s, state.track));
        const s = p.s + lag * speed,
          x = p.x + p.vx * lag;
        if (!old || Math.abs(s - old.s) > 14 || p.finished) return p;
        const f = 1 - Math.exp(-dt * 21);
        return {
          ...p,
          s: Math.min(LENGTH, mix(old.s + dt * speed, s, f)),
          x: mix(old.x + dt * p.vx, x, f),
          height: mix(old.height + dt * p.vy, p.height + lag * p.vy, f),
          roll: mix(old.roll, p.roll, f),
          pitch: mix(old.pitch, p.pitch, f),
          vx: mix(old.vx, p.vx, f),
        };
      });
      return { ...state, racers, time: state.time + lag };
    },
    close() {
      stopped = true;
      clearInterval(interval);
      clearTimeout(retry);
      socket?.close();
    },
  };
}
