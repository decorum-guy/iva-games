import { useState } from 'react';
import { hulls } from './race';
import { paints, type Garage } from './online';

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
  const full = pilots.length >= capacity;
  const waiting = state === 'starting';
  return (
    <section className="tb-online-grid tb-garage">
      <div className="tb-label">TIDEBREAK / {l('Заезд с друзьями', 'Friends race')}</div>
      <h2>{tracks[room.track]} <small>{l('2 круга','2 laps')}</small></h2>
      <div className="tb-line"><b>{room.title}</b><span>{pilots.length} / {capacity}</span></div>
      <div className="tb-roster">
        {pilots.map((p, i) => <div key={p.id} className={i === me ? 'tb-self' : ''}>
          <i style={{ background: paints[i] }} />
          <b title={p.name}>{p.name}</b>
          <span>{hulls[p.hull].name}</span>
          <strong>{p.ready ? l('Готов', 'Ready') : l('Выбирает', 'Choosing')}</strong>
        </div>)}
      </div>
      <div className="tb-boats">
        {hulls.map((h, hull) => (
          <button key={h.name} disabled={busy || waiting || self.ready} aria-pressed={hull === self.hull}
            onClick={() => act('pilot', { hull, ready: false })}>
            {h.name}<small>{[l('Баланс', 'Balance'), l('Манёвр', 'Handling'), l('Скорость', 'Speed'),l('Дрифт','Drift'),l('Разгон','Launch'),l('Мощь','Power')][hull]}</small>
          </button>
        ))}
      </div>
      {host && !waiting && !full && <div className="tb-share">
        {invite ? <>
          <input aria-label={l('Ссылка для гостей', 'Guest link')} readOnly value={invite}
            onFocus={e => e.currentTarget.select()} />
          <button onClick={async e => {
            const field = e.currentTarget.previousElementSibling as HTMLInputElement;
            try { await navigator.clipboard.writeText(invite); copy(true); }
            catch { field.focus(); field.select(); }
          }}>{copied ? l('Ссылка скопирована', 'Link copied') : l('Скопировать ссылку', 'Copy link')}</button>
        </> : <button disabled={busy} onClick={() => { copy(false); act('invite'); }}>
          {l('Ссылка для гостей', 'Guest link')}
        </button>}
      </div>}
      <button className="tb-main" disabled={busy || waiting || pilots.length < 2}
        onClick={() => { unlock(); act('pilot', { hull: self.hull, ready: !self.ready }); }}>
        {waiting ? l('Выходим на старт…', 'To the grid…') : pilots.length < 2 ? l('Ждём друга', 'Waiting for a friend')
          : self.ready ? l('Отменить готовность', 'Cancel ready') : l('Я готов', 'Ready')}
      </button>
      {host && !waiting && <details key={room.mode} open={room.mode === 'settings'}>
        <summary>{l('Настройки комнаты', 'Room settings')}</summary>
        <form key={room.title + room.capacity + room.track} onSubmit={e => {
          e.preventDefault();
          const fields = new FormData(e.currentTarget);
          act('settings', { title: fields.get('title'), capacity: Number(fields.get('capacity')), settings: { track: Number(fields.get('track')) } });
        }}>
          <label>{l('Название комнаты', 'Room name')}<input name="title" defaultValue={room.title} required maxLength={60}/></label>
          <label>{l('Трасса', 'Track')}<select name="track" defaultValue={room.track}>
            {tracks.map((track, i) => <option key={i} value={i}>{track}</option>)}
          </select></label>
          <label>{l('Мест', 'Seats')}<select name="capacity" defaultValue={capacity}>
            {[2,3,4,5,6].map(n => <option key={n} disabled={n < pilots.length}>{n}</option>)}
          </select></label>
          <button disabled={busy}>{l('Сохранить', 'Save')}</button>
        </form>
        {pilots.map((p, i) => i !== me && <button key={p.id} disabled={busy} onClick={() => act('kick', { participantId: p.id })}>
          {l('Убрать', 'Remove')} · {p.name}
        </button>)}
        {invite && <button disabled={busy} onClick={() => act('revoke')}>{l('Отключить ссылку', 'Disable link')}</button>}
        <button disabled={busy} onClick={() => act('cancel')}>{l('Закрыть комнату', 'Close room')}</button>
      </details>}
      {!host && !waiting && <button className="tb-link" disabled={busy} onClick={() => act('leave')}>{l('Уйти и освободить место', 'Leave and give up seat')}</button>}
    </section>
  );
}

export function Replay({ room, busy, l, unlock, hull }: Props & { hull: number }) {
  const { pilots, me, state, host, act } = room;
  const remaining = pilots.filter(p => !p.voted).length;
  const voted = pilots[me].voted;
  if (state !== 'finished') return <p>{l('Сверяем результаты…', 'Checking results…')}</p>;
  return <>
    {voted ? <p className="tb-wait" role="status">{remaining === 1
      ? l('Ждём подтверждения от другого игрока', 'Waiting for the other player')
      : l('Ждём подтверждения от других игроков', 'Waiting for the other players') + ' · ' + remaining}</p>
      : <button className="tb-main" disabled={busy} onClick={() => { unlock(); act('vote', { hull }); }}>
        {remaining === pilots.length ? l('Реванш', 'Rematch') : l('Подтвердить реванш', 'Confirm rematch')}
      </button>}
    {host && <div className="tb-alternatives">
      {pilots.length < 6 && <button disabled={busy} onClick={() => act('add')}>{l('Добавить игрока', 'Add player')}</button>}
      <button disabled={busy} onClick={() => act('edit')}>{l('Изменить комнату', 'Edit room')}</button>
    </div>}
  </>;
}
