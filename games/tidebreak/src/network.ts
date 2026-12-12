import { clamp, courses, mix, rampHalfWidth, rampHeight, rampLength, yaw, LENGTH, type Drive, type Pilot, type Race } from './race';
import type { Connection, RaceView } from './online';
import type { LiveScope, LiveServerFrame } from '@iva-games/session-kit';

// Snapshots are 15 Hz. On the ramp vy is zero even as the deck rises.
// Sample the deck at the displayed distance, including a lip crossed between packets.
export function samplePilot(p: Pilot, old: Pilot, track: number, lag: number, dt: number): Pilot {
  if (p.finished || !old || Math.abs(p.s - old.s) > 14) return p;
  const speed = p.speed * Math.cos(yaw(p.s, track));
  const f = 1 - Math.exp(-dt * 21);
  const ahead = Math.min(p.s + speed * 0.1, mix(old.s + dt * speed, p.s + lag * speed, f));
  const s = Math.min(LENGTH, Math.max(old.s, ahead));
  const offset = mix(old.x + dt * p.vx, p.x + p.vx * lag, f);
  const x = clamp(lag >= 0.1 ? p.x + p.vx * lag : offset, -16.8, 16.8);
  const elapsed = speed > 1 ? clamp((s - p.s) / speed, 0, 0.1) : 0;
  let height = Math.max(0, p.height + elapsed * (p.vy - 12.9 * elapsed));
  let pitch = mix(old.pitch, p.pitch, f);
  for (const jump of courses[track].jumps) {
    if (s < jump.s - rampLength || p.s >= jump.s || Math.abs(x - jump.x) > rampHalfWidth) continue;
    const flight = speed > 1 ? Math.max(0, (s - jump.s) / speed) : 0;
    height = Math.max(height, rampHeight(s - jump.s) + flight * (14.1 + p.speed * 0.046 - 12.9 * flight));
    pitch = Math.max(pitch, 0.14);
  }
  return { ...p, s, x, height, pitch, roll: mix(old.roll, p.roll, f), vx: mix(old.vx, p.vx, f) };
}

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
      const lag = clamp((performance.now() - last) / 1000, 0, 0.1);
      const racers = state.racers.map((p, i) => samplePilot(p, previous.racers[i], state.track, lag, dt));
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
