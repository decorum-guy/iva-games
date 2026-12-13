import { useState } from 'react';
import { hulls } from './race';
import { finishes, type Garage } from './online';

type Props = {
  room: Garage;
  busy: boolean;
  l: (ru: string, en: string) => string;
  unlock: () => void;
};

export function Paddock({ room, busy, l, unlock, tracks }: Props & { tracks: string[] }) {
  const { pilots, me, host, act, capacity, invite, state } = room;
  const self = pilots[me];
  const [copied, copy] = useState(false);
  const touch = matchMedia('(pointer:coarse)').matches;
  const locked = (busy && !room.saving) || room.confirming || state === 'starting';
  const full = pilots.length >= capacity;
  const waiting = state === 'starting';
  return (
    <section className="tb-online-grid tb-garage" data-large={pilots.length > 3}>
      <div className="tb-label">TIDEBREAK / {l('Заезд с друзьями', 'Friends race')}</div>
      <h2>
        {tracks[room.track]} <small>{l('2 круга', '2 laps')}</small>
      </h2>
      <div className="tb-line">
        <b>{room.title}</b>
        <span>
          {pilots.length} / {capacity}
        </span>
      </div>
      <div className="tb-roster">
        {pilots.map((p, i) => (
          <div key={p.id} className={i === me ? 'tb-self' : ''}>
            <i style={{ background: finishes[p.color] }} />
            <b title={p.name}>{p.name}</b>
            <span>{hulls[p.hull].name}</span>
            <strong data-ready={p.ready}>
              {i === me && room.confirming
                ? l('Сверяем…', 'Checking…')
                : p.ready
                  ? l('Готов', 'Ready')
                  : l('Выбирает', 'Choosing')}
            </strong>
          </div>
        ))}
      </div>
      <div className="tb-boats">
        {hulls.map((h, hull) => (
          <button
            key={h.name}
            disabled={locked || self.ready}
            aria-pressed={hull === self.hull}
            onClick={() => act('pilot', { hull })}
          >
            {h.name}
            <small>
              {
                [
                  l('Баланс', 'Balance'),
                  l('Манёвр', 'Handling'),
                  l('Скорость', 'Speed'),
                  l('Дрифт', 'Drift'),
                  l('Разгон', 'Launch'),
                  l('Мощь', 'Power'),
                ][hull]
              }
            </small>
          </button>
        ))}
      </div>
      <div className="tb-finishes" role="group" aria-label={l('Окраска', 'Paint')}>
        {finishes.map((paint, color) => (
          <button
            type="button"
            key={paint}
            disabled={locked || self.ready}
            aria-pressed={color === self.color}
            aria-label={l(
              ['Алый', 'Лазурный', 'Лимонный', 'Фиолетовый', 'Жемчужный', 'Мятный'][color],
              ['Scarlet', 'Azure', 'Lemon', 'Violet', 'Pearl', 'Mint'][color],
            )}
            onClick={() => act('pilot', { color })}
          >
            <i style={{ backgroundColor: paint }} />
          </button>
        ))}
      </div>
      {host && !waiting && !full && (
        <div className="tb-share">
          {invite ? (
            <>
              <input
                aria-label={l('Ссылка для гостей', 'Guest link')}
                readOnly
                value={invite}
                onFocus={(e) => e.currentTarget.select()}
              />
              <button
                onClick={async (e) => {
                  const field = e.currentTarget.previousElementSibling as HTMLInputElement;
                  try {
                    await navigator.clipboard.writeText(invite);
                    copy(true);
                  } catch {
                    field.focus();
                    field.select();
                  }
                }}
              >
                {copied ? l('Ссылка скопирована', 'Link copied') : l('Скопировать ссылку', 'Copy link')}
              </button>
            </>
          ) : (
            <button
              disabled={busy}
              onClick={() => {
                copy(false);
                act('invite');
              }}
            >
              {l('Ссылка для гостей', 'Guest link')}
            </button>
          )}
        </div>
      )}
      <div className="tb-tips">
        <p className="tb-vpn">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M2 8q10-9 20 0M5 12q7-6 14 0M8 16q4-3 8 0" />
            <circle cx="12" cy="20" r="1" />
          </svg>
          {l(
            'Для стабильной игры рекомендуем отключить VPN',
            'For a smoother race, we recommend turning off your VPN.',
          )}
        </p>
        <details className="tb-instructions">
          <summary>
            {touch
              ? l('◀ ▶ руль · ⚡ нитро · Все кнопки', '◀ ▶ Steer · ⚡ Boost · Controls')
              : l(
                  'A D руль · W S газ и тормоз · Все клавиши',
                  'A D Steer · W S Accelerate & brake · All keys',
                )}
          </summary>
          {touch ? (
            <p>
              {l(
                'Катер набирает скорость сам. Рули стрелками или веди пальцем по воде. Держи молнию для нитро. Отдельных педалей газа и тормоза на экране нет. Нажми значок бонуса, чтобы применить его, или камеру, чтобы сменить вид.',
                'The boat accelerates automatically. Hold the arrows or drag on the water to steer. Hold the bolt for boost. There are no separate touch pedals for throttle or brake. Tap a bonus to use it or the camera to change view.',
              )}
            </p>
          ) : (
            <p>
              {l(
                'A / D или ← / → — руль. W — газ, S — тормоз. Shift или пробел — удерживай для нитро. E — применить бонус. C — сменить камеру.',
                'A / D or ← / → to steer. W to accelerate, S to brake. Hold Shift or Space for boost. E to use a bonus. C to change camera.',
              )}
            </p>
          )}
          <p>
            {l(
              'Выбери катер и цвет. Нажми «Я готов» и дождись отметки возле имени.',
              'Pick a boat and colour. Press Ready and look for the confirmation next to your name.',
            )}
          </p>
        </details>
      </div>
      <div className="tb-start-area">
        {room.warning ? (
          <p role="alert">
            {room.warning === 'offline'
              ? l('Нет связи. Подключаемся…', 'Offline. Reconnecting…')
              : room.warning === 'changed'
                ? l(
                    'Состав или настройки изменились. Подтверди выбор снова.',
                    'Room changed. Check your choices and confirm again.',
                  )
                : l(
                    'Нет подтверждения. Проверь выбор и повтори.',
                    'No confirmation. Check your choices and retry.',
                  )}
          </p>
        ) : (
          <p role="status">
            {room.confirming
              ? l('Ждём ответ сервера…', 'Waiting for confirmation…')
              : room.saving
                ? l('Сохраняем выбор…', 'Saving…')
                : l('Когда все готовы, отсчёт начнётся сам', 'Countdown starts when everyone is ready')}
          </p>
        )}
        <button
          className="tb-main"
          disabled={locked || pilots.length < 2}
          onClick={() => {
            unlock();
            act('pilot', { ready: !self.ready });
          }}
        >
          {room.confirming
            ? l('Подтверждаем…', 'Confirming…')
            : waiting
              ? l('Выходим на старт…', 'To the grid…')
              : pilots.length < 2
                ? l('Ждём друга', 'Waiting for a friend')
                : self.ready
                  ? l('Отменить готовность', 'Cancel ready')
                  : l('Я готов', 'Ready')}
        </button>
      </div>
      {host && !waiting && (
        <details key={room.mode} open={room.mode === 'settings'}>
          <summary>{l('Настройки комнаты', 'Room settings')}</summary>
          <form
            key={room.title + room.capacity + room.track}
            onSubmit={(e) => {
              e.preventDefault();
              const fields = new FormData(e.currentTarget);
              act('settings', {
                title: fields.get('title'),
                capacity: Number(fields.get('capacity')),
                settings: { track: Number(fields.get('track')) },
              });
            }}
          >
            <label>
              {l('Название комнаты', 'Room name')}
              <input name="title" defaultValue={room.title} required maxLength={60} />
            </label>
            <label>
              {l('Трасса', 'Track')}
              <select name="track" defaultValue={room.track}>
                {tracks.map((track, i) => (
                  <option key={i} value={i}>
                    {track}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {l('Мест', 'Seats')}
              <select name="capacity" defaultValue={capacity}>
                {[2, 3, 4, 5, 6].map((n) => (
                  <option key={n} disabled={n < pilots.length}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <button disabled={busy}>{l('Сохранить', 'Save')}</button>
          </form>
          {pilots.map(
            (p, i) =>
              i !== me && (
                <button key={p.id} disabled={busy} onClick={() => act('kick', { participantId: p.id })}>
                  {l('Убрать', 'Remove')} · {p.name}
                </button>
              ),
          )}
          {invite && (
            <button disabled={busy} onClick={() => act('revoke')}>
              {l('Отключить ссылку', 'Disable link')}
            </button>
          )}
          <button disabled={busy} onClick={() => act('cancel')}>
            {l('Закрыть комнату', 'Close room')}
          </button>
        </details>
      )}
      {!host && !waiting && (
        <button className="tb-link" disabled={busy} onClick={() => act('leave')}>
          {l('Уйти и освободить место', 'Leave and give up seat')}
        </button>
      )}
    </section>
  );
}

export function Replay({ room, busy, l, unlock, hull }: Props & { hull: number }) {
  const { pilots, me, state, host, act } = room;
  const remaining = pilots.filter((p) => !p.voted).length;
  const voted = pilots[me].voted;
  if (state !== 'finished') return <p>{l('Сверяем результаты…', 'Checking results…')}</p>;
  return (
    <>
      {voted ? (
        <p className="tb-wait" role="status">
          {remaining === 1
            ? l('Ждём подтверждения от другого игрока', 'Waiting for the other player')
            : l('Ждём подтверждения от других игроков', 'Waiting for the other players') + ' · ' + remaining}
        </p>
      ) : (
        <button
          className="tb-main"
          disabled={busy}
          onClick={() => {
            unlock();
            act('vote', { hull });
          }}
        >
          {remaining === pilots.length ? l('Реванш', 'Rematch') : l('Подтвердить реванш', 'Confirm rematch')}
        </button>
      )}
      {host && (
        <div className="tb-alternatives">
          {pilots.length < 6 && (
            <button disabled={busy} onClick={() => act('add')}>
              {l('Добавить игрока', 'Add player')}
            </button>
          )}
          <button disabled={busy} onClick={() => act('edit')}>
            {l('Изменить комнату', 'Edit room')}
          </button>
        </div>
      )}
    </>
  );
}
