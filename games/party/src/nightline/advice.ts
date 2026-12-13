import type { View } from '../table'
import { cities, goods, orders } from './data'
import { cupForecast, starFare } from './outlook'
import {
  fare,
  licensee,
  licenseFee,
  measure,
  priority,
  orderPrice,
  offerKeys,
  quotation,
  tradeEstimate,
  replyValue,
  starReward,
  exchangeChoices,
  trips,
  type Move,
} from './rules'
import { project, routeChange, unlock } from './projection'
import { amount, sale } from './Desk'

// Each line belongs to one stage. A past settlement must never read as a
// forecast of what the currently highlighted move would pay.
export function advice(
  v: View,
  l: 0 | 1,
  m: Move | undefined,
  detail: boolean,
  comparing: boolean,
  disputed: boolean,
  postIndex = 0,
) {
  const d = v.world.rail!,
    i = v.mine,
    c = d.companies[i],
    round = v.round
  const t = (ru: string, en: string) => (l ? en : ru)
  const reducedFare = (routes: ReturnType<typeof routeChange>) => {
    const cut = routes.reduced
    return cut && cities[cut.city][l] + ' ' + amount(cut.old) + ' → ' + amount(cut.net)
  }
  if (detail) {
    if (d.stage === 3) {
      const queue = priority(d).map((j) => v.seats[j].name)
      const now = t('При равенстве от ♛ · ', 'Tied bids from ♛ · ') + queue.join(' → ')
      return d.auctionFirst !== undefined && round + 6 <= v.total
        ? now + t('. Следующие торги · ♛ ', '. Next auction ♛ · ') + queue[1]
        : now
    }
    if (!d.telegrams && d.stage === 4)
      return t(
        'Встречный обмен по +2. Без пары банк обменяет ящик за 3.',
        'Matched trades pay 2 each. Otherwise the bank swaps for 3.',
      )
    if (d.stage === 4) {
      const queue = priority(d).map((j) => v.seats[j].name)
      const now = t('Пары от ♛ · ', 'Pairs from ♛ · ') + queue.join(' → ')
      return d.exchangeFirst !== undefined && round + 6 <= v.total
        ? now + t('. Паре по +2. Затем ♛ ', '. +2 each. Next time ♛ ') + queue[1]
        : now + t('. Первая встречная заявка, обоим +2.', '. First matching offer pays both +2.')
    }
    if (v.result && round % 6 === 4 && v.options.length > 1)
      return t(
        'Объявление видят все. Обмен тайный, без выбора партнёра. Пары идут от ♛ по кругу, обоим +2.',
        'Offers are public. The swap is secret, with no fixed partner. Pair clockwise from ♛, +2 each.',
      )
    if (v.result)
      return t(
        'В итог кассы входят торги, вложение и все выплаты за рейсы. Активы остаются у вас.',
        'Cash includes the market, investment and all trip payouts. You also keep your assets.',
      )
    if (comparing)
      return d.stage === 1
        ? t(
            'Два разных ящика можно сдать уже завтра. Три одинаковых тоже дадут заказ, но потребуется ещё рейс.',
            'Sell two different crates tomorrow. Three alike also make a set, but need another trip.',
          )
        : c.stock.filter(Boolean).length > 1
          ? t(
              'Продажа освободит склад. Новая ветка откроет город и даст премию за каждые три своих пути.',
              'Selling frees up cargo. A new line opens a stop and there is a bonus for every three tracks.',
            )
          : t(
              'Сравните субсидию с третьим путём. Каждая тройка путей добавляет 4 к активам.',
              'Compare the subsidy with a third track. Every three tracks add 4 in assets.',
            )
    if (m?.kind === 'train' || m?.kind === 'station') {
      const routes = routeChange(d, i, m)
      const reach = t('Доступно городов ', 'Reachable stops ') + routes.before + ' → ' + routes.after
      if (m.kind === 'station') {
        const loss = reducedFare(routes)
        return (
          reach +
          t(' · новых ', ' · new ') +
          routes.gained +
          t('. Вокзал до финала +', '. Station income to end +') +
          (v.total - round + 1) +
          (loss
            ? t('. Новый старт · ', '. New start · ') + loss
            : t('. Отсюда только отправка.', '. Departures only.'))
        )
      }
      return (
        reach +
        t(' · новых ', ' · new ') +
        routes.gained +
        t(' · выгоднее ', ' · better fares ') +
        routes.improved +
        t(' · капитал ', ' · worth ') +
        amount(project(d, i, m).worth)
      )
    }
    if (m?.kind === 'bank')
      return t(
        'Субсидия вместо вложения. Рейс и склад остаются.',
        'Take the subsidy instead of investing. You keep your trip and all cargo.',
      )
    if (m?.kind === 'wait')
      return t(
        'Без ящика, сборов и премии за город. Доход от вокзалов остаётся.',
        'No crate, toll payment or city prize. Station income still applies.',
      )
    if (m?.kind === 'fast' && !(d.season === 3 && round % 6 === 0))
      return t(
        'Сбор удвоится только за чужой проезд. Новых рейсов может не быть.',
        'Double the toll for each rival crossing. No traffic means no toll.',
      )
    if (m?.kind === 'lay' && disputed)
      return t(
        'Доплата 3 даже без спора. Ничья — от ♛ по кругу. Проигрыш — возврат и +2.',
        'Pay 3 even if uncontested. Ties start at ♛. Losing bids get a refund plus 2.',
      )
    if (m && round % 6 === 0 && d.stage === 0 && d.season > 0) {
      const f = cupForecast(d, i, m)
      const share = f.next
        ? f.leaders === 1
          ? t('Только вам +', 'Only you +') + f.next
          : t('По +', 'Each +') + f.next + t(' для ', ' for ') + f.leaders
        : t('Пока без доли', 'No share yet')
      return (
        t('Ваш зачёт ', 'Your count ') +
        f.mine +
        ' → ' +
        f.projected +
        '. ' +
        share +
        (f.next
          ? t(', если другие не прибавят.', ' if rivals hold.')
          : t('. Кубок делят лидеры.', '. Leaders share the cup.'))
      )
    }
    if (m?.kind === 'charter') {
      if (m.key === 0)
        return (
          t('Своих путей ', 'Owned lines ') +
          measure(d, i, 1) +
          t(' · сразу в активы ', ' · assets now ') +
          amount(project(d, i, m).worth) +
          t('. Скидка на новые пути до 2.', '. Save up to 2 on new tracks.')
        )
      const after = quotation(d, i, m)
      if (m.key === 1) {
        const ready = tradeEstimate(after, i, -1, d.next).before
        return ready
          ? t(
              'На складе уже есть заказ. Завтра к капиталу до ',
              'With current stock, an order tomorrow adds up to ',
            ) +
              amount(ready) +
              t(' с льготой.', ' worth with this perk.')
          : t(
              'Пока нет заказа. Привезите груз для пары или тройки. Продажи с завтрашней ночи.',
              'No order ready. Complete a pair or triple. Sales resume tomorrow.',
            )
      }
      const paid = trips(after, i)
        .filter((t) => t.fees?.some(Boolean))
        .sort((a, b) => b.net - a.net)
      return paid.length
        ? t('Рейсов со сборами ', 'Trips with tolls ') +
            paid.length +
            ' · ' +
            paid[0].title[l] +
            t(' с льготой ', ' with perk ') +
            amount(paid[0].net)
        : t(
            'Сегодня нет рейсов по чужим путям. Льгота пригодится при расширении сети.',
            'No rival tracks in reach tonight. Longer trips may benefit later.',
          )
    }
    if (m?.kind === 'lay' && round > 1) {
      const routes = routeChange(d, i, m)
      const loss = reducedFare(routes)
      if (!routes.gained && !routes.improved && !loss && !routes.lost)
        return t(
          'Доход от рейсов тот же. Соседи заплатят сбор, если поедут здесь.',
          'Fares stay the same. Rivals pay a toll if they use this track.',
        )
      return (
        t('Новых городов ', 'New stops ') +
        routes.gained +
        t(' · выгоднее ', ' · better fares ') +
        routes.improved +
        (routes.lost ? t(' · недоступно ', ' · lost ') + routes.lost : '') +
        (loss ? ' · ' + loss : '')
      )
    }
    if (m?.kind === 'lay' && round === 1)
      return t(
        'Стройка тратит кассу, путь остаётся в активах. Затем выберите рейс за монетами и ящиком.',
        'Building costs cash but the track is an asset. Then send a train for coins and a crate.',
      )
    if (m?.kind === 'travel') {
      const f = fare(d, i, m.path, m.fees?.reduce((a, b) => a + b, 0) ?? 0)
      const royalty = licensee(d, m) === i ? licenseFee : 0
      const star = starFare(d, m)
      const prize = star?.possible === 1 ? star.share : 0
      return (
        [
          t('База ', 'Base ') + f.base,
          f.distance && amount(f.distance) + t(' путь', ' length'),
          f.visit && amount(f.visit) + (f.visit > 0 ? t(' впервые', ' new') : t(' повтор', ' repeat')),
          f.rush && amount(f.rush) + t(' событие', ' event'),
          f.perk && amount(f.perk) + t(' Проводник', ' Conductor'),
          f.toll && amount(-f.toll) + t(' сбор', ' toll'),
          royalty && amount(royalty) + t(' лицензия', ' license'),
          prize && amount(prize) + t(' премия', ' prize'),
          '= ' + (f.net + royalty + prize),
        ]
          .filter(Boolean)
          .join(' ') +
        (star && !prize
          ? t(' · ★ ещё ', ' · ★ split ') + starReward + t(' поровну, дробь вниз.', ' extra, round down.')
          : t(' · ящик +1 к капиталу', ' · crate +1 worth'))
      )
    }
    if (m?.kind === 'order') {
      const kinds = orders[m.key].need.filter(Boolean).length
      const set =
        kinds === 3
          ? t('Все три вида', 'All three kinds')
          : kinds === 2
            ? t('Два разных', 'Two different kinds')
            : t('Три одинаковых', 'Three alike')
      return (
        set +
        t(' вместо стройки. Рейс остаётся. ', ' instead of building. Keep your trip. ') +
        sale(m.net, project(d, i, m).worth, l)
      )
    }
    if (!m && d.stage === 0)
      return t(
        'Два или три разных ящика либо три одинаковых. Заказ заменит стройку. Цены в сводке I.',
        'Two or three different crates, or three alike. Selling replaces building. Prices in report I.',
      )
    if (round % 6 === 0)
      return (
        t('Лидеры кубка делят 16. Сейчас у вас ', 'Leaders split 16. You have ') +
        measure(d, i, d.season) +
        t(', у лидера ', ', leader ') +
        Math.max(...v.seats.map((_, j) => measure(d, j, d.season)))
      )
    return t(
      'За 24 ночи обгоните всех по капиталу. Касса плюс пути, парк и груз. Цены и кубок в сводке I.',
      'Lead after 24 nights. Cash plus tracks, fleet and cargo. Prices and cup in report I.',
    )
  }
  if (v.waiting) {
    if (v.result && v.options.length > 1)
      return t('Объявления откроются вместе на бирже.', 'Offers appear together at the exchange.')
    if (v.result) return v.help[l]
    if (d.stage === 3) return t('Ставки откроются одновременно.', 'Bids are revealed together.')
    if (d.stage === 4)
      return t('Заявка скрыта. Сводка показывает очередь.', 'Swap sealed. See the report for matching order.')
    return t(
      'Ход скрыт до ответа остальных. В сводке можно планировать дальше.',
      'Sealed until everyone plays. Use the report to plan ahead.',
    )
  }
  const change = ({ before, after }: { before: number; after: number }) => {
    if (!before && !after) return t('Пока нет заказа', 'No order ready yet')
    if (!after)
      return t('Заказ на ', 'Order worth ') + amount(before) + t(' станет недоступен', ' no longer ready')
    if (!before) return t('Откроется заказ · к капиталу ', 'Unlocks an order worth ') + amount(after)
    return (
      t('Доход от заказа ', 'Order gain ') + amount(before) + (before === after ? '' : ' → ' + amount(after))
    )
  }
  if (v.result && v.options.length > 1 && d.telegrams && round % 6 === 4) {
    const keys = offerKeys(d, i)
    if (postIndex)
      return change(tradeEstimate(d, i, keys[postIndex], d.next)) + t(' · паре по +2', ' · match +2 each')
    const [best] = keys.map((k) => tradeEstimate(d, i, k, d.next)).sort((a, b) => b.after - a.after)
    if (best.after > best.before)
      return (
        t('← → С обменом завтра заказ до ', '← → Swap for an order worth up to ') +
        amount(best.after) +
        t(' к капиталу.', ' tomorrow.')
      )
    if (round === 4)
      return t(
        '← → Предложите обмен. Решение завтра, паре по +2.',
        '← → Offer a trade. Confirm tomorrow for +2 each.',
      )
  }
  if (v.result) return v.help[l]
  if (comparing)
    return d.stage === 1
      ? t('← → Выберите город или коснитесь рейса.', '← → Pick a city or tap a trip.')
      : t('← → Выберите план или раздел 1–4.', '← → Pick a plan or use 1–4.')
  if (d.stage === 3)
    return (
      goods[d.concession.good][l] +
      t(
        ' · 4 ночи банк платит владельцу по 2 за ящик с любого поезда.',
        ' · The winner earns 2 per crate delivered by anyone for 4 nights.',
      )
    )
  if (d.stage === 4 && d.telegrams && m?.key === -1) {
    const reply = replyValue(d, i, exchangeChoices(d, i)[1])
    if (reply && reply.paired < reply.before)
      return (
        t('Заказ ', 'Order ') +
        amount(reply.before) +
        t(' · при обмене ', ' · with swap ') +
        amount(reply.paired) +
        ' (' +
        reply.after +
        ' + 2)'
      )
  }
  if (d.stage === 4 && d.telegrams && m && m.key >= 0) {
    const estimate = tradeEstimate(d, i, m.key, d.today)
    const bankOnly = !m.safe && !d.choices.some((x) => x.key === m.key && x.safe)
    if (estimate.after !== estimate.before)
      return (
        change(estimate) +
        (bankOnly
          ? t(' · банк −3', ' · bank −3')
          : m.safe
            ? t(' · паре по +2', ' · match +2 each')
            : t(' · без пары −3', ' · no match −3'))
      )
    if (bankOnly) return t('Обмен только с банком. Цена 3.', 'Bank only. The swap costs 3.')
  }
  if (d.stage === 4)
    return m?.safe
      ? t(
          'Встречный обмен по +2. Без пары груз останется.',
          'Matched swap +2 each. No match keeps your crate.',
        )
      : m && m.key >= 0
        ? t('С парой +2, без пары банк возьмёт 3.', 'Match +2, otherwise bank −3.')
        : t('Выберите, что отдать → что получить.', 'Choose what to give → what to get.')
  if (!m) return t('Другие варианты — в соседних разделах.', 'Try another tab.')
  if (m.premium)
    return t(
      'В цене доплата 3 даже без спора. При проигрыше возврат и +2.',
      'Price includes 3 even if uncontested. Lose and get a refund plus 2.',
    )
  if (m.kind === 'charter')
    return t(
      'Льгота до финала заменит стройку и заказ. Затем рейс.',
      'A permanent perk replaces building and sales. Then dispatch.',
    )
  if (d.stage === 0 && round % 6 === 0 && d.season > 0) {
    const f = cupForecast(d, i, m)
    const q = project(d, i, m)
    const split =
      f.next > 0
        ? f.leaders === 1
          ? t(' только вам', ' all yours')
          : t(' каждому из ', ' each of ') + f.leaders
        : ''
    return (
      t('Капитал ', 'Worth ') +
      amount(q.worth) +
      t(' · кубок ', ' · cup ') +
      (f.next ? t('до ', 'up to ') : '') +
      amount(f.next) +
      split
    )
  }
  if (m.kind === 'travel' && round === 6) {
    const f = cupForecast(d, i, m)
    return (
      t('Города ', 'Cities ') +
      f.mine +
      ' → ' +
      f.projected +
      t(' · кубок ', ' · cup ') +
      amount(f.next) +
      t(', если соперники не прибавят.', ' if rivals hold.')
    )
  }
  if (m.kind === 'lay') {
    const q = project(d, i, m),
      city = q.trip?.key ?? m.path[1]
    // Another line may already serve the same destination. Quote both
    // routes for a fair comparison, including the player's own license.
    const prior = q.trip && trips(d, i).find((trip) => trip.key === city)
    if (prior) {
      const old = prior.net + q.royalty
      const title = (city === d.today.city ? '★ ' : '') + cities[city][l]
      if (old === q.payout) return title + ' · ' + amount(old) + t(' и без стройки', ' even without building')
      return title + t(' · рейс ', ' · trip ') + amount(old) + ' → ' + amount(q.payout)
    }
    if (q.trip && city === d.today.city && city !== m.path[1]) {
      return (
        t('После стройки · ★ ', 'Once built · ★ ') +
        cities[city][l] +
        t(' · рейс ', ' · trip ') +
        amount(q.payout) +
        t(' · премия до +', ' · prize up to +') +
        starReward
      )
    }
    if (d.stations[city] === i)
      return t('Ваш вокзал. Отсюда можно только отправлять поезд.', 'Your station. Departures only.')
    if (!q.trip)
      return t(
        'Пока вне дальности. Нужен локомотив или вокзал ближе.',
        'Out of range. Upgrade or add a closer station.',
      )
    if (round === 1)
      return t(
        'От флага к городу. Сравните цены стрелками или на карте.',
        'Start at your flag. Compare costs with arrows or on the map.',
      )
    if (q.asset >= 6)
      return t('За каждые три своих пути ещё +4 к активам.', 'Every three tracks add 4 in assets.')
    if (disputed)
      return t(
        'Приоритет обгонит обычную заявку. Доплата 3 даже без спора.',
        'Priority beats regular bids. It costs 3 even if uncontested.',
      )
    const next = unlock(d, i, d.product[city], round)
    if (next)
      return t('После рейса завтра откроется заказ +', 'This trip unlocks an order tomorrow +') + next.price
    if (round === 2)
      return t(
        'Ехать можно и по чужим путям. За это платите соседу.',
        'You can also pay a neighbour to use their tracks.',
      )
    return (
      t('После стройки · ', 'Once built · ') + cities[city][l] + t(' · рейс ', ' · trip ') + amount(q.payout)
    )
  }
  if (m.kind === 'order') {
    const after = project(d, i, m)
    const later = orderPrice(d.next, c.charter, m.key)
    if (round < 24 && round !== 6 && later > m.net)
      return (
        t('К капиталу сегодня ', 'Worth today ') +
        amount(after.worth) +
        t(' · завтра ', ' · tomorrow ') +
        amount(later + after.asset)
      )
    return sale(m.net, after.worth, l)
  }
  if (m.kind === 'station') {
    const loss = reducedFare(routeChange(d, i, m))
    const star =
      m.key === d.today.city
        ? t('★ сегодня', '★ today')
        : round < v.total && m.key === d.next.city
          ? t('★ завтра', '★ tomorrow')
          : undefined
    if (star) return t('Без ', 'Lose ') + star + ' · ' + (loss ?? t('только отправка', 'departures only'))
    return loss
      ? t('Только отправка · ', 'Departures only · ') + loss
      : t('Отсюда можно уехать, забрать груз уже нельзя.', 'Depart here instead of collecting this cargo.')
  }
  if (m.kind === 'fast')
    return !d.traffic
      ? t('Экспресс удваивает сбор на этом пути.', 'Express doubles tolls on this track.')
      : t(
          'Сначала самые загруженные пути. Соседи платят вам за проезд.',
          'Busiest tracks first. Rivals pay you to use these rails.',
        )
  if (m.kind === 'train')
    return t(
      'Дальность — число участков за рейс от вокзала.',
      'Range is the number of segments per trip from a station.',
    )
  if (m.kind === 'bank')
    return t('Деньги сейчас. Новый путь останется на потом.', 'Cash now. Save the new track for later.')
  if (m.kind === 'travel') {
    if (round === 2 && m.fees?.some(Boolean)) {
      const toll = m.fees.reduce((a, b) => a + b, 0)
      const names = m.fees.flatMap((n, j) => (n ? [v.seats[j].name] : []))
      const next = unlock(d, i, m.tab, round)
      if (next && m.key !== d.today.city)
        return (
          t('Рейс ', 'Fare ') +
          (m.net + toll) +
          t(' − сбор ', ' − toll ') +
          toll +
          ' (' +
          names.join(', ') +
          ') = ' +
          m.net +
          t(' · завтра заказ +', ' · order tomorrow +') +
          next.price
        )
    }
    const star = starFare(d, m)
    if (star) {
      return star.possible === 1
        ? t('★ Только вы доедете. Премия уже в сумме.', '★ Only you can arrive. Prize included.')
        : t('★ Могут доехать ', '★ In reach · ') +
            star.possible +
            t('. Если приедут все, по +', '. If all arrive, each gets +') +
            star.share
    }
    const next = unlock(d, i, m.tab, round)
    if (next) return t('Завтра · ', 'Tomorrow · ') + next.name[l] + ' +' + next.price + t(' в кассу', ' cash')

    if (m.key === c.last)
      return t(
        'Повтор подряд отнимает 3. Бонус первого визита уже получен.',
        'A repeat costs 3. Your first visit also earned a bonus.',
      )
    if (round === 1)
      return t(
        'Монеты в кассу. Ящик в активы, позже — на заказ.',
        'Coins go to cash. Each crate adds value until you sell it.',
      )
    if (round === 24)
      return t('Последний рейс. Ящик останется в активах.', 'Last trip. You keep the crate as an asset.')
    if (round === 6)
      return t('Завтра выбор льготы вместо продажи.', 'Tomorrow pick a perk instead of selling.')
    if (c.stock[m.tab] === 1)
      return t('Будет два одинаковых. До тройки ещё один.', 'Two alike. One more for a triple.')
    return (
      goods[m.tab][l] + t(' на складе · ', ' in stock · ') + c.stock[m.tab] + ' → ' + (c.stock[m.tab] + 1)
    )
  }
  return t('Рейс без ящика.', 'A trip without a crate.')
}
