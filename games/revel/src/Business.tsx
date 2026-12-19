import {
  capacity,
  cost,
  FINALE,
  HZ,
  isStage,
  royalties,
  showValue,
  unlock,
  upgradeKind,
  venue,
} from './engine';
import { address, clock, hint, melodies, name } from './labels';
import type { Session } from './session';
export function Business({ s }: { s: Session }) {
  const i = s.lang === 'en' ? 1 : 0,
    t = (a: string, b: string) => (i ? b : a);
  const a = s.state,
    p = s.player,
    v = venue(a, p),
    k = v ? upgradeKind.indexOf(v.kind) : -1;
  const fees = [0, 12, 22, 33];
  const places = a.sites.filter((q) => q.shares[p.id]);
  const acts = [t('Артисты', 'Artists'), t('Костюмы', 'Costumes'), t('Сцена', 'Stage')];
  return (
    <>
      <h2>
        {t('Дело', 'Business')} · {p.cash} ◈
      </h2>
      <p role="status">{hint(s, i)}</p>
      {v && (
        <section>
          <strong>
            {name(v, i)} · {v.fans} {t('зрит.', 'fans')}
          </strong>
          {k !== -1 && (
            <>
              <p>
                {
                  [
                    t(
                      'Больше зрителей за один раз. Оркестр быстрее восстанавливается.',
                      'Attract more fans at once. Your band recovers faster.',
                    ),
                    t(
                      'Ещё 18 мест и дольше защита после потери зрителей.',
                      'Another 18 places and longer protection after a loss.',
                    ),
                    t(
                      'Давайте шоу на любой улице и зарабатывайте больше с билета.',
                      'Play shows on any street and earn more per ticket.',
                    ),
                  ][k]
                }
              </p>
              <button
                className="rv-gold"
                disabled={p.cash < cost(a, p, v, k) || a.tick < unlock(p, k)}
                onClick={() => s.request({ act: 'upgrade', at: k })}
              >
                {acts[k]} ·{' '}
                {p.gear[k] === 3
                  ? t('Максимум', 'Max')
                  : a.tick < unlock(p, k)
                    ? t('через ', 'in ') + clock(unlock(p, k) - a.tick)
                    : '+1 · ' + cost(a, p, v, k) + ' ◈'}
              </button>
            </>
          )}
          {v.owner === -1 ? (
            <button disabled={p.cash < v.price} onClick={() => s.request({ act: 'buy' })}>
              {t('Купить права', 'Buy rights')} · {v.price} ◈
            </button>
          ) : (
            <>
              <p>
                {t('Владелец', 'Owner')} · {a.players[v.owner].name} · {fees[v.fee]}%{' '}
                {v.passes[p.id] > a.tick &&
                  ' · ' + t('Пропуск', 'Pass') + ' ' + clock(v.passes[p.id] - a.tick)}
              </p>
              {v.owner === p.id && (
                <div className="rv-line">
                  {fees.map((f, j) => (
                    <button
                      key={j}
                      aria-pressed={v.fee === j}
                      onClick={() => s.request({ act: 'fee', at: j })}
                    >
                      {f}%
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          <p>
            {v.kind === 'song'
              ? t('Сбор с каждого исполнения этой мелодии.', 'Fees on every use of this tune.')
              : isStage(v)
                ? t('Сбор со всех билетов на этой сцене.', 'Fees on ticket sales at this stage.')
                : t('Сбор с улучшений в этом месте.', 'Fees on upgrades at this stop.')}
          </p>
          {a.tick >= FINALE && (
            <button
              className="rv-gold"
              disabled={
                p.crowd < 10 ||
                v.until > a.tick ||
                (!isStage(v) && !p.gear[2]) ||
                p.cash < 600 + royalties(a, p)
              }
              onClick={() => {
                s.request({ act: 'gala' });
                s.choose('play');
              }}
            >
              {t('Салют за 600 · двойная касса', 'Fireworks for 600 · double sales')} (
              {showValue(a, p, v, true).net} ◈)
            </button>
          )}
        </section>
      )}
      <section>
        {a.star >= 0 && (
          <p>
            ★ {name(a.sites[a.star], i)} ·{' '}
            {t(
              'Первое шоу от 50 зрителей с модной мелодией удвоит сборы.',
              'First show with 50+ fans and the trending tune doubles gross sales.',
            )}
          </p>
        )}
        <strong>
          {t('Музыка', 'Music')} · {melodies[p.tune]}
        </strong>
        <p>
          {t('В моде', 'Trending')} {melodies[a.festival]} · {clock(120 * HZ - (a.tick % (120 * HZ)))}.{' '}
          {t(
            'Больше зрителей и дороже билеты. Цена за игру и за шоу указана под названием.',
            'More fans and higher sales. Cost per play or show below.',
          )}
        </p>
        <div className="rv-line">
          {melodies.map((m, j) => (
            <button key={m} aria-pressed={p.tune === j} onClick={() => s.request({ act: 'tune', at: j })}>
              {m}
              <br />
              {j === a.festival ? '★ ' : ''}
              {royalties(a, { ...p, tune: j })} ◈
            </button>
          ))}
        </div>
      </section>
      <section>
        <strong>
          {t('Оркестр', 'Band')} · {capacity(p)} {t('мест', 'places')}
        </strong>
        <p>
          {t(
            'Чтобы улучшить, идите к мастеру. Уровни откроются на 7-й и 17-й минуте.',
            'Visit a maker to upgrade. Tiers unlock at 7 and 17 minutes.',
          )}
        </p>
        {acts.map((label, j) => (
          <div className="rv-line" key={j}>
            <span>
              {label} {p.gear[j]}/3
            </span>
            {a.sites
              .filter((b) => b.kind === upgradeKind[j])
              .map((b) => (
                <button
                  key={b.id}
                  aria-label={name(b, i)}
                  onClick={() => {
                    s.request({ act: 'go', at: b.id });
                    s.choose('play');
                  }}
                >
                  {address(b)}
                </button>
              ))}
          </div>
        ))}
      </section>
      <section>
        <strong>
          {t('Мои доли', 'My assets')} · {places.length}
        </strong>
        <p>
          {t('Сборы получены', 'Fees collected')} {p.royalties} ◈
        </p>
        {places.map((b) => (
          <button
            key={b.id}
            onClick={() => {
              s.request({ act: 'go', at: b.id });
              s.choose('play');
            }}
          >
            {name(b, i)} · {b.shares[p.id] * 25}%
          </button>
        ))}
        <button onClick={() => s.choose('market')}>{t('Сделки', 'Exchange')}</button>
      </section>
      {p.debt ? (
        <button disabled={p.cash < p.debt} onClick={() => s.request({ act: 'repay' })}>
          {t('Погасить долг', 'Repay loan')} · {p.debt} ◈
        </button>
      ) : (
        <button onClick={() => s.request({ act: 'loan' })}>
          {t('Взять 2 000 · вернуть 2 200', 'Borrow 2,000 · repay 2,200')}
        </button>
      )}
    </>
  );
}
