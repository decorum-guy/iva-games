import {confirmEnd, RoomTools,useRoomPresence} from './RoomTools';
import './tidebreak-rooms.css';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import Game from '@iva-games/tidebreak/client';
import { getSession, PlatformError, request } from './api';
import type { Room } from './types';

type Friends = NonNullable<ComponentProps<typeof Game>['friends']>;
type Garage = NonNullable<Friends['room']>;
type Update = { room: Room };

export default function TidebreakRoom({ initial, playerId, locale }: {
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
  const path = '/rooms/' + room?.roomId;
  const host = !!room && actor === room.hostPlayerId;

  // Room revisions freeze the roster, but ready flags and votes share a
  // revision. Never let a GET overtaken by a local command restore those flags.
  useEffect(() => {
    if (!room) return;
    let active = true;
    let timer: number;
    const poll = async () => {
      const current = generation.current;
      if (!pending.current && !document.hidden) {
        try {
          const { room: next } = await request<Update>(path);
          if (active && current === generation.current) {
            if (next.state === 'cancelled' || next.archived) location.assign(path);
            else setRoom(next);
          }
        } catch (e) {
          if (active && e instanceof PlatformError && [401, 403, 404].includes(e.status)) location.assign('/rooms');
        }
      }
      if (active) timer = window.setTimeout(poll, interval);
    };
    const interval = room.state === 'playing' ? 1400 : 550;
    timer = window.setTimeout(poll, interval);
    return () => { active = false; clearTimeout(timer); };
  }, [path, room?.state]);

  async function perform(task: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    ++generation.current;
    setBusy(true);
    setFailed(false);
    try { await task(); }
    catch { setFailed(true); }
    finally { pending.current = false; setBusy(false); }
  }
  async function link(base: string) {
    setInvite((await request<{ url: string }>(base + '/guest-link', {})).url);
  }
  const create: Friends['create'] = (track, hull) => void perform(async () => {
    const { user } = await getSession();
    if (!user || !(user.emailVerified || user.telegramVerified)) {
      location.assign('/rooms?game=tidebreak&track=' + track);
      return;
    }
    const { room: created, url } = await request<Update & {url:string}>('/rooms', {
      gameId: 'tidebreak', title: 'TIDEBREAK', capacity: 6, settings: { track }, guestLink:true, hull,
    });
    const base = '/rooms/' + created.roomId;
    identify(user.playerId);
    setRoom(created);
    history.replaceState(null, '', base);
    setInvite(url);
  });

  const act: Garage['act'] = (action, data) => void perform(async () => {
    if (!room) return;
    const expectedRevision = room.revision;
    if (action === 'invite') return link(path);
    if (action === 'revoke') {
      await request(path + '/guest-link/revoke', {});
      setInvite('');
      return;
    }
    if (action === 'leave' || action === 'cancel') {
      if(action==='cancel' && !confirmEnd(lang,room.title)) return;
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
          next = (await request<Update>(path + '/settings', {
            expectedRevision: next.revision, capacity: next.capacity + 1,
          })).room;
          setRoom(next);
        }
        await link(path);
      }
      return;
    }
    const endpoint = action === 'vote' || action === 'pilot' ? 'tidebreak' : action;
    const body = action === 'vote' ? { matchId: room.matchId, ...data } : data;
    const post = (revision: number) => request<Update>(path + '/' + endpoint, { expectedRevision: revision, ...body });
    const { room: next } = await post(expectedRevision).catch(async (error: unknown) => {
      if (!(error instanceof PlatformError) || error.code !== 'STALE_REVISION') throw error;
      const { room: fresh } = await request<Update>(path);
      setRoom(fresh);
      // A boat choice is personal. A ready signal, room edit or vote
      // must never be silently applied to different conditions.
      if (action !== 'pilot' || data?.ready !== false || fresh.state !== 'lobby') throw error;
      const member = fresh.members.find(p => p.playerId === actor);
      if (!member || member.ready || member.participantId !== room.members.find(p => p.playerId === actor)?.participantId)
        throw error;
      return post(fresh.revision);
    });
    if (action === 'settings') setMode('');
    setRoom(next);
  });

  useEffect(() => {
    if (room?.state !== 'lobby') { setInvite(''); setMode(''); }
  }, [room?.state]);

  const votes = (room?.settings.votes ?? []) as string[];
  const hulls = (room?.settings.hulls ?? {}) as Record<string, number>;
  const garage: Garage | undefined = room && {
    act, host, mode, invite, title: room.title, state: room.state, capacity: room.capacity,
    track: Number(room.settings.track), me: room.members.findIndex(p => p.playerId === actor),
    pilots: room.members.map(p => ({
      name: p.displayName, ready: p.ready, voted: votes.includes(p.participantId),
      hull: hulls[p.participantId] ?? 0, id: p.participantId,
    })),
  };
  return <>{!initial && <RoomTools lang={lang} game="tidebreak" current={room}/>}<Game friends={{ create, busy, failed, room: garage }}
    connection={room?.matchId ? { roomId: room.roomId, matchId: room.matchId, locale: locale ?? document.documentElement.lang } : undefined} /></>;
}
