import type { Ref } from 'react'
import type { View } from '../table'
import { cities, goods, lines, trophies, orders } from './data'
import { cupReward, cupSplit, measure, powers, priority, tradeName, starReward, type Move } from './rules'
import { nightEvent } from './Desk'
import { CargoIcon, Load } from './Cargo'
import { rates } from './rates'

type Props = { v: View; l: 0 | 1; chosen?: Move; forecast: Ref<HTMLDivElement> }

export function Report({ v, l, chosen, forecast }: Props) {
  const t = (ru: string, en: string) => (l ? en : ru)
  const d = v.world.rail!,
    i = v.mine,
    c = d.companies[i]
  const points = d.companies.map((_, j) => measure(d, j, d.season))
  const { medals, prize } = cupSplit(points)
  const left = (d.season + 1) * 6 - v.round + Number(!v.result)
  const fixed = d.stage === 1 && d.season > 0 && v.round % 6 === 0
  const gap = Math.max(...v.scores) - v.scores[i]
  const award = () => {
    if (fixed)
      return medals.includes(i) ? t('Вам за кубок +', 'Your cup +') + prize : t('Кубок решён', 'Cup settled')
    if (left === 1) return t('Кубок сегодня', 'Cup tonight')
    if (left) return t('Ночей до кубка ', 'Nights left ') + left
    if (!medals.length) return t('Кубок не разыгран', 'No cup awarded')
    return (medals.length > 1 ? t('Кубок · по +', 'Cup split · +') : t('За кубок +', 'Cup +')) + prize
  }
  const license = goods[d.concession.good][l]
  const today = nightEvent(v.round, d.today.event, l)
  const tomorrow = nightEvent(v.round + 1, d.next.event, l)
  const quotes = rates(d, i, v.round, v.total, chosen?.kind === 'charter' ? chosen.key : c.charter)
  const subject = trophies[d.season][l]
  return (
    <>
      <h3 className="nl-cup-heading">
        {subject} · {cupReward}
        {t(' монет', ' coins')}
      </h3>
      <p className="nl-cup-status">
        {award()} ·{' '}
        {gap
          ? t('До лидера по капиталу ', 'Worth gap ') + gap
          : t('В лидерах по капиталу', 'Leading on worth')}
      </p>
      <table className="nl-comparison" aria-label={t('Компании и кубок', 'Companies and cup')}>
        <thead>
          <tr>
            <th scope="col">{t('Имя', 'Name')}</th>
            <th scope="col">{t('Кубок', 'Cup')}</th>
            <th scope="col">{t('Касса + активы', 'Cash + assets')}</th>
            <th scope="col" className="nl-worth-col">
              {t('Капитал', 'Worth')}
            </th>
            {goods.map((g, k) => (
              <th key={k} scope="col" className="nl-crate-col" aria-label={g[l]}>
                <CargoIcon kind={k} l={l} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {v.seats.map(({ name }, j) => {
            const company = d.companies[j]
            return (
              <tr key={j} className={j === i ? 'mine' : ''}>
                <th scope="row" style={{ color: lines[j] }}>
                  <span title={name}>{name}</span>
                </th>
                <td className={medals.includes(j) ? 'nl-in-front' : ''}>{points[j]}</td>
                <td>
                  {company.cash} + {v.scores[j] - company.cash}
                </td>
                <td className="nl-worth-col">{v.scores[j]}</td>
                {company.stock.map((qty, k) => (
                  <td key={k} className={qty ? '' : 'nl-none'}>
                    {qty || '–'}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
      {v.result && !v.end && d.telegrams && v.round % 6 === 4 && d.companies.length > 2 && (
        <p>
          {t('Завтра на бирже · ', 'Tomorrow’s matching order · ')}
          {priority(d, d.exchangeFirst ?? (d.priority + 1) % d.companies.length)
            .map((j) => v.seats[j].name)
            .join(' → ')}
        </p>
      )}
      {d.stage === 4 && (
        <p>
          {t('Очередь пар · ', 'Matching order · ')}
          {priority(d)
            .map((j) => v.seats[j].name)
            .join(' → ')}
        </p>
      )}
      {d.stage === 4 && d.exchangeFirst !== undefined && v.round + 6 <= v.total && (
        <p>
          {t(
            'Каждый сезон очередь сдвигается. На следующей бирже начнёт ',
            'The queue rotates each season. First next time · ',
          )}
          {v.seats[priority(d)[1]].name}
        </p>
      )}
      {d.stage === 4 &&
        d.telegrams?.map(
          (key, j) =>
            key >= 0 && (
              <p key={j}>
                {v.seats[j].name} · {tradeName(key)[l]}
              </p>
            ),
        )}
      {!v.end && (d.stage === 3 || (!d.stage && d.choices.some((m) => m.premium))) && (
        <p>
          ♛ {v.seats[d.priority].name} ·{' '}
          {d.stage === 3 && d.auctionFirst !== undefined
            ? t(
                'При равных ставках идём от ♛ по кругу. На торгах своя очередь. Каждый сезон ♛ сдвигается на одно место.',
                'Ties go clockwise from ♛. Auctions have a separate queue. The next company goes first each season.',
              )
            : t(
                'При равенстве начинаем с этой компании и идём по кругу. Обычная очередь сдвигается каждую ночь.',
                'Ties go clockwise from here. The regular queue rotates nightly.',
              )}
        </p>
      )}
      <h3>
        {t('Сегодня', 'Tonight')} · {today}
      </h3>
      <p>
        ★ {cities[d.today.city][l]} · {starReward + t(' на всех прибывших', ' split between arrivals')}
      </p>
      <div ref={forecast}>
        {v.round < v.total && (
          <p className="nl-forecast">
            <b>{t('Завтра', 'Next')}</b> · {tomorrow} · ★ {cities[d.next.city][l]}{' '}
            {v.round === 6 ? (
              d.next.event !== 1 &&
              d.next.event !== 6 &&
              t('· льгота вместо стройки и заказа', '· perk replaces building and sales')
            ) : (
              <>
                <Load counts={orders[d.next.order].need} l={l} names /> +5
              </>
            )}
          </p>
        )}
        <h3>
          {chosen?.kind === 'charter'
            ? t('Завтра с этой льготой', 'Tomorrow with this perk')
            : t('Касса за заказ', 'Order payout')}
        </h3>
        <table className="nl-rates">
          <thead>
            <tr>
              <th scope="col">
                {quotes.some((q) => q.ready) ? t('✓ Есть груз', '✓ In stock') : t('Заказ', 'Order')}
              </th>
              <th scope="col">{t('Груз', 'Cargo')}</th>
              {quotes[0].tonight !== undefined && <th scope="col">{t('Сегодня', 'Tonight')}</th>}
              {quotes[0].next !== undefined && <th scope="col">{t('Завтра', 'Next')}</th>}
            </tr>
          </thead>
          <tbody>
            {quotes.map(({ name, need, ready, tonight, next }, j) => (
              <tr key={j} className={ready ? 'mine' : ''}>
                <th scope="row">
                  {ready && '✓ '}
                  {name[l]}
                </th>
                <td>
                  <Load counts={need} l={l} />
                </td>
                {tonight !== undefined && (
                  <td className={next !== undefined && tonight > next ? 'nl-in-front' : ''}>+{tonight}</td>
                )}
                {next !== undefined && (
                  <td className={tonight !== undefined && next > tonight ? 'nl-in-front' : ''}>+{next}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {c.charter >= 0 && (
        <p>
          {t('Льгота', 'Perk')} · {powers[c.charter][l]}
        </p>
      )}
      {d.concession.owner >= 0 && (
        <p>
          {t('Лицензия', 'License')} · <CargoIcon kind={d.concession.good} l={l} labelled /> {license} ·{' '}
          {v.seats[d.concession.owner].name}
          {d.concession.price !== undefined &&
            d.concession.earned !== undefined &&
            ' · ' +
              t('выручка ', 'earned ') +
              d.concession.earned +
              t(' при ставке ', ' on bid ') +
              d.concession.price}
        </p>
      )}
    </>
  )
}
