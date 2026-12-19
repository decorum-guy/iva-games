import { lazy, type ReactNode } from 'react';
import { request } from './api';
import { RoomTools } from './RoomTools';
import type { Language, Room } from './types';

const Revel = lazy(() => import('@iva-games/revel/client'));
const Helion = lazy(() => import('@iva-games/helion/client'));
export function isStrategy(id?: string): id is 'revel' | 'helion' {
  return id === 'revel' || id === 'helion';
}

export function Strategy({
  game,
  lang,
  room,
  resultActions,
}: {
  game: 'revel' | 'helion';
  lang: Language;
  room?: Room;
  resultActions?: (language: Language) => ReactNode;
}) {
  const matchId = room?.matchId;
  const connection =
    room && matchId
      ? {
          roomId: room.roomId,
          matchId,
          finished: room.state === 'finished',
          async fetchResult<T>() {
            const result = await request<{ view: T }>('/rooms/' + room.roomId + '/match');
            return result.view;
          },
        }
      : undefined;
  const Game = game === 'revel' ? Revel : Helion;
  return (
    <Game
      key={matchId}
      lang={lang}
      connection={connection}
      resultActions={resultActions}
      rooms={(language) => <RoomTools inline lang={language} game={game} current={room} />}
    />
  );
}

export function StrategyMode({
  value,
  change,
  lang,
}: {
  value: string;
  change: (value: string) => void;
  lang: Language;
}) {
  const ru = lang === 'ru';
  return (
    <label>
      {ru ? 'Режим · 30 мин' : 'Mode · 30 min'}
      <select value={value} onChange={(event) => change(event.target.value)}>
        <option value="rivals">{ru ? 'Каждый за себя' : 'Free for all'}</option>
        <option value="crew">{ru ? 'Вместе против ботов' : 'Together against bots'}</option>
        <option value="pairs">{ru ? 'Две команды' : 'Two teams'}</option>
      </select>
    </label>
  );
}
