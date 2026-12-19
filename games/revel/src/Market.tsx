import { type Bid, type Site, type Player } from './engine';
import { name, clock } from './labels';
import type { Session } from './session';
export function Market({ s }: { s: Session }) {
  const a = s.state,
    p = s.player,
    i = s.lang === 'en' ? 1 : 0,
    t = (ru: string, en: string) => (i ? en : ru);
  const peers = a.players.filter((q) => q !== p),
    assets = (q: Player) => a.sites.filter((v) => v.shares[q.id] > 0);
  const own = assets(p),
    d = s.draft;
  const draft = (q: Player, buy: boolean, v: Site) => {
    s.draft = { to: q.id, buy, site: v.id, units: 1, price: Math.ceil(v.price / 4) };
    s.redraw();
  };
  const display = (b: Bid) => {
    const incoming = b.to === p.id;
    const peer = a.players[incoming ? b.from : b.to];
    const buy = incoming ? !b.buy : b.buy;
    return (
      <article key={b.id} className="rv-bid">
        <strong>
          {peer.name} · {clock(b.until - a.tick)}
        </strong>
        <p>
          {buy ? t('Купить', 'Buy') : t('Продать', 'Sell')}{' '}
          {b.units ? b.units * 25 + '%' : t('пропуск на 3 мин', '3 min pass')} · {name(a.sites[b.site], i)} ·{' '}
          {b.price} ◈{b.swap !== undefined ? ' + 25% ' + name(a.sites[b.swap], i) : ''}
        </p>
        <div className="rv-line">
          {incoming && (
            <button
              className="rv-gold"
              disabled={buy && p.cash < b.price}
              onClick={() => s.request({ act: 'yes', at: b.id })}
            >
              {t('Принять', 'Accept')}
            </button>
          )}
          {incoming && (
            <button
              onClick={() => {
                s.draft = {
                  to: peer.id,
                  buy,
                  site: b.site,
                  price: b.price,
                  units: b.units,
                  ...(b.swap !== undefined ? { swap: b.swap } : {}),
                };
                s.redraw();
              }}
            >
              {t('Изменить', 'Counter')}
            </button>
          )}
          <button onClick={() => s.request({ act: 'no', at: b.id })}>{t('Отклонить', 'Decline')}</button>
        </div>
      </article>
    );
  };
  if (d) {
    const peer = a.players[d.to],
      v = a.sites[d.site],
      seller = d.buy ? peer : p,
      buyer = d.buy ? p : peer;
    const valid =
      d.units <= v.shares[seller.id] &&
      v.shares[seller.id] > 0 &&
      (d.units > 0 || (v.owner === seller.id && !v.shares[buyer.id] && v.passes[buyer.id] <= a.tick));
    const swapOptions = assets(buyer).filter((asset) => asset.id !== v.id);
    return (
      <>
        <h2>{d.buy ? t('Покупка', 'Purchase') : t('Продажа', 'Sale')}</h2>
        <p>
          {seller.name} → {buyer.name} · {t('Ваш баланс', 'Your cash')} {p.cash} ◈
        </p>
        <select
          aria-label={t('Объект', 'Property')}
          value={v.id}
          onChange={(e) => draft(peer, d.buy, a.sites[Number(e.target.value)])}
        >
          {assets(seller).map((x) => (
            <option key={x.id} value={x.id}>
              {name(x, i)} · {x.shares[seller.id] * 25}%
            </option>
          ))}
        </select>
        <div className="rv-line">
          {[0, 1, 2, 3, 4].map((units) => (
            <button
              key={units}
              aria-pressed={d.units === units}
              disabled={
                units > v.shares[seller.id] ||
                (units === 0 && (v.owner !== seller.id || !!v.shares[buyer.id]))
              }
              onClick={() => {
                d.units = units;
                d.price = Math.ceil(v.price * (units ? units / 4 : 0.08));
                s.redraw();
              }}
            >
              {units ? units * 25 + '%' : t('3 мин', '3 min')}
            </button>
          ))}
        </div>
        <p>
          {d.units
            ? t('Доля даёт часть сборов и освобождает от платы.', 'A share earns fees and gives free access.')
            : t(
                'Три минуты без сборов. Доли остаются у владельца.',
                'Three fee-free minutes. Ownership stays put.',
              )}
        </p>
        {(swapOptions.length > 0 || d.swap !== undefined) && (
          <label>
            {t('От покупателя в обмен', 'From the buyer in exchange')}
            <select
              value={d.swap ?? -1}
              onChange={(e) => {
                const id = Number(e.target.value);
                if (id < 0) delete d.swap;
                else d.swap = id;
                s.redraw();
              }}
            >
              <option value="-1">{t('Только монеты', 'Cash only')}</option>
              {swapOptions.map((x) => (
                <option key={x.id} value={x.id}>
                  25% · {name(x, i)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          {t('Монеты от покупателя', 'Cash from buyer')}
          <input
            type="number"
            min={0}
            max={99999}
            value={d.price}
            onChange={(e) => {
              d.price = Math.min(99999, Math.max(0, Math.floor(+e.target.value)));
              s.redraw();
            }}
          />
        </label>
        <div className="rv-line">
          <button
            onClick={() => {
              d.price = Math.max(0, d.price - 50);
              s.redraw();
            }}
          >
            −50
          </button>
          <button
            onClick={() => {
              d.price = Math.min(99999, d.price + 50);
              s.redraw();
            }}
          >
            +50
          </button>
          <button
            onClick={() => {
              d.price = Math.min(99999, d.price + 500);
              s.redraw();
            }}
          >
            +500
          </button>
        </div>
        <button
          className="rv-gold"
          disabled={
            !valid ||
            (d.swap !== undefined && !a.sites[d.swap].shares[buyer.id]) ||
            (d.buy && p.cash < d.price) ||
            a.tick - p.lastOrder < 15
          }
          onClick={() => {
            s.request({ act: 'offer', ...d });
            s.draft = undefined;
            s.redraw();
          }}
        >
          {t('Предложить', 'Offer')} · {d.price} ◈
        </button>
        <button
          onClick={() => {
            s.draft = undefined;
            s.redraw();
          }}
        >
          {t('Назад', 'Back')}
        </button>
      </>
    );
  }
  return (
    <>
      <h2>{t('Сделки', 'Exchange')}</h2>
      <p>
        {t(
          'Предложение действует минуту. Новое заменит прошлое для этой пары.',
          'Offers last a minute. A new one replaces the last for that pair.',
        )}
      </p>
      {a.bids.filter((b) => p.id === b.to || p.id === b.from).map(display)}
      {peers.map((q) => {
        const list = assets(q);
        return (
          <section key={q.id}>
            <strong>
              {q.name} · {q.cash} ◈
            </strong>
            <div className="rv-line">
              <button disabled={!list.length} onClick={() => draft(q, true, list[0])}>
                {t('Купить', 'Buy')} ({list.length})
              </button>
              <button disabled={!own.length} onClick={() => draft(q, false, own[0])}>
                {t('Продать', 'Sell')} ({own.length})
              </button>
            </div>
          </section>
        );
      })}
      {!a.sites.some((v) => v.owner >= 0) && (
        <p>
          {t(
            'Сначала купите место в разделе «Дело». Его доли и право входа можно продать.',
            'First buy a property in Business, then trade its shares and passes.',
          )}
        </p>
      )}
    </>
  );
}
