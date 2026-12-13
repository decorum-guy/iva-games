import { decode } from './wire';
import {
  hulls,
  clamp,
  courses,
  mix,
  rampHalfWidth,
  rampHeight,
  rampLength,
  yaw,
  LENGTH,
  type Drive,
  type Pilot,
  type Race,
} from './race';
import type { Connection, RaceView } from './online';
import type { LiveScope, LiveServerFrame } from '@iva-games/session-kit';

// Snapshots are 15 Hz. On the ramp vy is zero even as the deck rises.
// Sample the deck at the displayed distance, including a lip crossed between packets.
export function samplePilot(
  p: Pilot,
  old: Pilot,
  track: number,
  lag: number,
  dt: number,
  horizon = 0.1,
): Pilot {
  if (p.finished || !old || p.s - old.s > 14 || old.s - p.s > 22) return p;
  const speed = p.speed * Math.cos(yaw(p.s, track));
  const f = 1 - Math.exp(-dt * 21);
  const ahead = Math.min(
    p.s + speed * horizon,
    // If a jitter burst put us slightly ahead, ease down instead of stopping
    // dead until the next packet. Never extrapolate past the safety horizon.
    Math.max(old.s + dt * speed * 0.32, mix(old.s + dt * speed, p.s + lag * speed, f)),
  );
  const s = Math.min(LENGTH, Math.max(old.s, ahead));
  const offset = mix(old.x + dt * p.vx, p.x + p.vx * lag, f);
  const x = clamp(lag >= 0.19 ? p.x + p.vx * lag : offset, -16.8, 16.8);
  const elapsed = speed > 1 ? clamp((s - p.s) / speed, 0, 0.19) : 0;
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
  let socket: WebSocket | undefined, scope: LiveScope | undefined, view: RaceView | undefined;
  let seq = 0,
    last = 0,
    tick = -1,
    ready = false,
    stopped = false,
    moved = false;
  let retry = 0,
    sendTimer = 0,
    sent = -Infinity,
    previous = '',
    attempt = 0;
  let edge = 0,
    edgeSeq = 0,
    steer = 0;
  const url = new URL('/api/platform/v1/rooms/' + encodeURIComponent(roomId) + '/live', location.href);
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';

  function flush() {
    if (!scope || !socket || socket.readyState !== 1 || stopped || moved || socket.bufferedAmount > 2048)
      return;
    const now = performance.now();
    const key = [drive.axis, drive.target, drive.boost, drive.throttle, drive.use, hull, ready].join('/');
    const wait = (previous === key ? 125 : 36) - (now - sent);
    if (wait > 0) {
      if (previous !== key && !sendTimer)
        sendTimer = window.setTimeout(() => {
          sendTimer = 0;
          flush();
        }, Math.ceil(wait));
      return;
    }
    const direction = drive.axis;
    if (direction !== steer) {
      edge = now;
      edgeSeq = seq + 1;
      steer = direction;
    }
    socket.send(
      JSON.stringify({
        ...scope,
        type: 'input',
        seq: ++seq,
        payload: {
          ...drive,
          throttle: drive.throttle ?? 0,
          hull,
          ready,
          compact: view?.compact,
        },
      }),
    );
    sent = now;
    previous = key;
  }
  function detach() {
    const old = socket;
    socket = scope = undefined;
    clearTimeout(sendTimer);
    sendTimer = 0;
    old?.close();
  }
  function connect() {
    if (stopped || moved) return;
    clearTimeout(retry);
    retry = 0;
    detach();
    last = performance.now();
    sent = -Infinity;
    tick = -1;
    const ws = (socket = new WebSocket(url));
    let timedOut = false;
    ws.onmessage = (e) => {
      if (stopped || socket !== ws) return;
      const frame = JSON.parse(e.data) as LiveServerFrame;
      if (frame.type === 'error') {
        if (frame.code === 'GAME_TIMEOUT') timedOut = true;
        if (frame.code === 'LIVE_SCOPE_MISMATCH') {
          moved = true;
          detach();
        }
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
        detach();
        return;
      }
      if (frame.tick <= tick) return;
      const first = !scope;
      scope = { epoch, protocol, wireVersion, roomId, matchId };
      tick = frame.tick;
      attempt = 0;
      last = performance.now();
      if (frame.lastAcceptedSeq >= edgeSeq) edgeSeq = 0;
      view = decode(frame.view as RaceView);
      if (view.pilots[view.me].ready || view.phase !== 'garage') {
        hull = view.race.hull;
        ready = true;
      }
      if (view.phase === 'result') {
        close();
        return;
      }
      if (first) flush();
    };
    ws.onclose = (e) => {
      if (socket !== ws) return;
      socket = scope = undefined;
      if (e.code === 4001 || (e.code === 4003 && !timedOut)) moved = true;
      if (!stopped && !moved)
        retry = window.setTimeout(connect, Math.min(3000, 240 * 2 ** Math.min(4, attempt++)));
    };
  }
  function wake() {
    if (stopped || moved || document.hidden) return;
    if (!socket || performance.now() - last > (scope ? 900 : 5000)) connect();
    else flush();
  }
  const interval = window.setInterval(() => {
    if (stopped || moved || !socket) return;
    // Do not wait for a close handshake on a half-open connection.
    if (performance.now() - last > (!scope ? 6000 : view?.phase === 'start' ? 1350 : 2400)) connect();
    else flush();
  }, 50);
  function close() {
    stopped = true;
    clearInterval(interval);
    clearTimeout(retry);
    detach();
    document.removeEventListener('visibilitychange', wake);
    window.removeEventListener('online', wake);
    window.removeEventListener('pageshow', wake);
  }
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('online', wake);
  window.addEventListener('pageshow', wake);
  connect();
  return {
    flush,
    close,
    get current() {
      return view;
    },
    get status() {
      if (view?.phase === 'result') return 'live';
      return moved
        ? 'moved'
        : scope && performance.now() - last < (view?.phase === 'start' ? 600 : 1250)
          ? 'live'
          : 'waiting';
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
      flush();
    },
    get countdown() {
      return Math.max(0, (view?.remaining ?? 0) - (performance.now() - last) / 1000);
    },
    sample(previous: Race, dt: number) {
      const state = view!.race;
      if (view!.phase !== 'race' || state.racers[0].finished) return state;
      const now = performance.now(),
        lag = clamp((now - last) / 1000, 0, 0.19);
      const racers = state.racers.map((p, i) => {
        const old = previous.racers[i];
        // Bridge one unacknowledged steering change locally. Only the server
        // controls collisions, timing, pickups, and the next correction target.
        if (
          !i &&
          old &&
          edgeSeq &&
          now - edge < 240 &&
          !p.stun &&
          !p.spin &&
          Math.abs(old.s - p.s) < 14 &&
          Math.abs(old.x) < 16.3
        ) {
          const h = hulls[state.hull];
          const response = h.response * (p.height > 0.1 ? 0.4 : 1);
          const vx = mix(old.vx, steer * h.rudder, 1 - Math.exp(-response * dt));
          const x = clamp(old.x + vx * dt, Math.max(-16.8, p.x - 1.6), Math.min(16.8, p.x + 1.6));
          const pose = samplePilot({ ...p, x, vx }, old, state.track, lag, dt, 0.19);
          return { ...pose, x, vx, roll: mix(old.roll, -vx * 0.012, 1 - Math.exp(-5 * dt)) };
        }
        return samplePilot(p, old, state.track, lag, dt, 0.19);
      });
      return {
        ...state,
        racers,
        time: previous.time > state.time + 0.2 ? state.time + lag : Math.max(previous.time, state.time + lag),
      };
    },
  };
}
