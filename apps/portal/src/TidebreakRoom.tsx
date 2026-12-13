import { confirmEnd, RoomTools, useRoomPresence } from './RoomTools';
import './tidebreak-rooms.css';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import Game from '@iva-games/tidebreak/client';
import { getSession, PlatformError, request } from './api';
import type { Room } from './types';

type Friends = NonNullable<ComponentProps<typeof Game>['friends']>;
type Garage = NonNullable<Friends['room']>;
type Update = { room: Room };
type Choice = { hull: number; color: number; ready: boolean };
function choice(r: Room, id: string | undefined) {
  const i = r.members.findIndex((p) => p.playerId === id);
  const p = r.members[i];
  if (!p) return;
  return {
    hull: (r.settings.hulls as Record<string, number>)?.[p.participantId] ?? 0,
    color: (r.settings.colors as Record<string, number>)?.[p.participantId] ?? [0, 1, 2, 3, 5, 4][i],
    ready: p.ready,
  };
}

export default function TidebreakRoom({
  initial,
  playerId,
  locale,
}: {
  initial?: Room;
  playerId?: string;
  locale?: string;
}) {
  const [room, setRoom] = useState(initial);
  useRoomPresence(initial ? undefined : room);
  const lang = (locale ?? localStorage.getItem('iva.portal.language')) === 'en' ? 'en' : 'ru';
  const [actor, identify] = useState(playerId);
  const [invite, setInvite] = useState('');
  const [mode, setMode] = useState<Garage['mode']>('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef(false);
  const generation = useRef(0);
  const [warning, warn] = useState<Garage['warning']>();
  const [draft, display] = useState<Choice>();
  const desired = useRef<Choice | undefined>(undefined);
  const saving = useRef(false);
  const confirmedAt = useRef(-Infinity);
  const path = '/rooms/' + room?.roomId;
  const host = !!room && actor === room.hostPlayerId;

  // Room revisions freeze the roster, but ready flags and votes share a
  // revision. Never let a GET overtaken by a local command restore those flags.
  useEffect(() => {
    if (!room) return;
    let active = true;
    let timer: number;
    let polling = false;
    const interval = room.state === 'playing' ? 4800 : room.state === 'starting' ? 200 : 530;
    const poll = async () => {
      if (!active || polling) return;
      clearTimeout(timer);
      polling = true;
      const current = generation.current;
      if (!pending.current && !document.hidden) {
        try {
          const { room: next } = await request<Update>(path, undefined, 3200);
          if (active && current === generation.current) {
            if (next.state === 'cancelled' || next.archived) location.assign(path);
            else {
              setRoom((prev) => (prev && prev.revision > next.revision ? prev : next));
              warn((w) => (w === 'offline' ? undefined : w));
            }
          }
        } catch (e) {
          if (active && current === generation.current) {
            if (e instanceof PlatformError && [401, 403, 404].includes(e.status)) location.assign('/rooms');
            else warn('offline');
          }
        }
      }
      polling = false;
      if (active) timer = window.setTimeout(poll, interval);
    };
    timer = window.setTimeout(poll, interval);
    document.addEventListener('visibilitychange', poll);
    window.addEventListener('online', poll);
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', poll);
      window.removeEventListener('online', poll);
    };
  }, [path, room?.state]);

  async function perform(task: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    ++generation.current;
    setBusy(true);
    setFailed(false);
    try {
      await task();
    } catch {
      setFailed(true);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function link(base: string) {
    setInvite((await request<{ url: string }>(base + '/guest-link', {})).url);
  }
  const create: Friends['create'] = (track, hull, color) =>
    void perform(async () => {
      const { user } = await getSession();
      if (!user || !(user.emailVerified || user.telegramVerified)) {
        location.assign('/rooms?game=tidebreak&track=' + track);
        return;
      }
      const { room: created, url } = await request<Update & { url: string }>('/rooms', {
        gameId: 'tidebreak',
        title: 'TIDEBREAK',
        capacity: 6,
        settings: { track },
        guestLink: true,
        hull,
        color,
      });
      const base = '/rooms/' + created.roomId;
      identify(user.playerId);
      setRoom(created);
      history.replaceState(null, '', base);
      setInvite(url);
    });

  // Serialize personal changes and coalesce all edits made during a request.
  // Never infer readiness from the preview. Only display the server's flag.
  async function pilot(update: Partial<Choice>) {
    if (!room || room.state !== 'lobby' || (pending.current && !saving.current)) return;
    if (update.ready === false && performance.now() - confirmedAt.current < 460) return;
    const base = desired.current ?? choice(room, actor);
    if (!base || desired.current?.ready) return;
    desired.current = { ...base, ...update };
    display(desired.current);
    if (saving.current) return;
    saving.current = pending.current = true;
    ++generation.current;
    warn(undefined);
    setFailed(false);
    let known = room;
    let rebased = false;
    try {
      while (desired.current) {
        const intent: Choice = desired.current;
        const body = { expectedRevision: known.revision, ...intent };
        const id = crypto.randomUUID();
        const send = () => request<Update>(path + '/tidebreak', body, 3200, id);
        let next: Room;
        try {
          next = (await send()).room;
        } catch (error) {
          const fresh = (await request<Update>(path, undefined, 3200)).room;
          setRoom(fresh);
          const actual = choice(fresh, actor);
          if (fresh.state !== 'lobby') return;
          if (!actual) {
            warn('changed');
            return;
          }
          if (fresh.revision !== known.revision) {
            // Carry a personal edit across one roster change. Consent always
            // refers to the displayed revision, never to the next roster.
            const seat = (r: Room) => r.members.find((p) => p.playerId === actor)?.participantId;
            if (rebased || actual.ready || seat(fresh) !== seat(known)) {
              warn('changed');
              return;
            }
            rebased = true;
            known = fresh;
            const latest: Choice = desired.current ?? intent;
            if (latest.ready) warn('changed');
            if (actual.color === latest.color && actual.hull === latest.hull) return;
            desired.current = { ...latest, ready: false };
            display(desired.current);
            continue;
          }
          if (actual.ready === intent.ready && actual.hull === intent.hull && actual.color === intent.color)
            next = fresh;
          else if (error instanceof PlatformError && (!error.status || error.status >= 500)) {
            // Replay only this exact command. The first POST may have committed.
            next = (await send()).room;
          } else throw error;
        }
        known = next;
        setRoom(next);
        if (intent.ready) confirmedAt.current = performance.now();
        if (next.state !== 'lobby' || desired.current === intent) break;
      }
    } catch {
      warn('failed');
    } finally {
      saving.current = pending.current = false;
      desired.current = undefined;
      display(undefined);
    }
  }
  const act: Garage['act'] = (action, data) => {
    if (action === 'pilot') {
      void pilot(data ?? {});
      return;
    }
    void perform(async () => {
      if (!room) return;
      const expectedRevision = room.revision;
      if (action === 'invite') return link(path);
      if (action === 'revoke') {
        await request(path + '/guest-link/revoke', {});
        setInvite('');
        return;
      }
      if (action === 'leave' || action === 'cancel') {
        if (action === 'cancel' && !confirmEnd(lang, room.title)) return;
        await request(path + '/' + action, {});
        location.assign('/rooms');
        return;
      }
      if (action === 'edit' || action === 'add') {
        let next = (await request<Update>(path + '/rematch', { expectedRevision })).room;
        setRoom(next);
        setMode(action === 'edit' ? 'settings' : 'invite');
        if (action === 'add') {
          if (next.capacity === next.members.length) {
            next = (
              await request<Update>(path + '/settings', {
                expectedRevision: next.revision,
                capacity: next.capacity + 1,
              })
            ).room;
            setRoom(next);
          }
          await link(path);
        }
        return;
      }
      const endpoint = action === 'vote' ? 'tidebreak' : action;
      const body = action === 'vote' ? { matchId: room.matchId, ...data } : data;
      const { room: next } = await request<Update>(path + '/' + endpoint, { expectedRevision, ...body });
      if (action === 'settings') setMode('');
      setRoom(next);
    });
  };

  useEffect(() => {
    if (room?.state !== 'lobby') {
      setInvite('');
      setMode('');
    }
  }, [room?.state]);

  const votes = (room?.settings.votes ?? []) as string[];
  const colors = (room?.settings.colors ?? {}) as Record<string, number>;
  const hulls = (room?.settings.hulls ?? {}) as Record<string, number>;
  const garage: Garage | undefined = room && {
    act,
    host,
    mode,
    invite,
    warning,
    saving: !!draft,
    confirming: !!draft && draft.ready !== choice(room, actor)?.ready,
    title: room.title,
    state: room.state,
    capacity: room.capacity,
    track: Number(room.settings.track),
    me: room.members.findIndex((p) => p.playerId === actor),
    pilots: room.members.map((p, i) => ({
      name: p.displayName,
      ready: p.ready,
      voted: votes.includes(p.participantId),
      hull: p.playerId === actor && draft ? draft.hull : (hulls[p.participantId] ?? 0),
      color: p.playerId === actor && draft ? draft.color : (colors[p.participantId] ?? [0, 1, 2, 3, 5, 4][i]),
      id: p.participantId,
    })),
  };
  return (
    <>
    {!initial && <RoomTools lang={lang} game="tidebreak" current={room} />}
    <Game
      friends={{ create, busy: busy || !!draft, failed, room: garage }}
      connection={
        room?.matchId
          ? { roomId: room.roomId, matchId: room.matchId, locale: locale ?? document.documentElement.lang }
          : undefined
      }
    />
    </>
  );
}
