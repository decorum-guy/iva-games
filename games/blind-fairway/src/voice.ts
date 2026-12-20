import { resumeGameAudio } from '@iva-games/session-kit/audio';
import { cards, lanes, type Beat } from './rules'
export type T = (ru: string, en: string) => string
export function describe(b: Beat, t: T) {
  const name = (id: number) => (id < 0 ? '' : t(...cards[id].name))
  const a = name(b.id),
    d = name(b.target),
    n = b.n
  const lane = b.lane < 0 ? '' : lanes[b.lane] + ' · '
  const effects = b.effects ? ' · ' + b.effects.map((id) => t(...cards[id].skill)).join(' + ') : ''
  const prefix = a ? a + ' · ' : ''
  switch (b.type) {
    case 'begin':
      return t('Первый ход', 'Opens the fight')
    case 'offer':
      return (
        t('Жертва', 'Offering') +
        ' ' +
        a +
        ' → ' +
        d +
        ' ' +
        (n ? t('+2 сила', '+2 power') : t('+2 стойкость', '+2 health'))
      )
    case 'play':
      return lane + a + t(' выходит за ', ' arrives for ') + n + ' ◈'
    case 'draw':
      return prefix + '+' + n + t(' в руку', ' to hand')
    case 'salt':
      return prefix + '+' + n + t(' соли', ' salt')
    case 'heal':
      return prefix + '+' + n + ' ♥'
    case 'hit':
      return lane + a + ' → ' + d + ' −' + n + t(' · ответ −', ' · counter −') + b.back + effects
    case 'face':
      return lane + a + ' → −' + n + ' ♥' + effects
    case 'breach':
      return t('Прорыв', 'Breach') + ' −' + n + ' ♥'
    case 'surge':
      return prefix + t(...cards[b.id].skill) + ' → ' + d + ' −' + n
    case 'gift':
      return prefix + d + t(' +1 стойкость', ' +1 health')
    case 'hex':
      return prefix + d + ' −' + n + t(' к силе', ' power')
    case 'pass':
      return t('Ход без ударов', 'No attacks')
    case 'win':
      return b.side < 0 ? t('Ничья', 'Draw') : t('Схватка выиграна', 'Fight won')
    case 'resign':
      return t('Сдача', 'Resigned')
  }
}
export function guide(t: T) {
  return [
    t(
      'Погасите маяк друга дважды. Удар в пустую линию отнимает жизни ♥. На нуле схватка окончена.',
      'Extinguish your friend’s light twice. An open lane costs the opposing keeper life ♥. Zero ends the fight.',
    ),
    t(
      'Первый начинает с 11 жизнями и 2 соли ◈, второй с 12 и 3. Дальше каждый свой ход получаете 1 соль. Выберите ещё 2 соли или до 2 карт. Пределы — 8 соли, 7 карт, 12 жизней.',
      'The opener gets 11 life and 2 salt ◈, the other 12 and 3. Later turns grant 1 salt. Choose 2 extra salt or up to 2 cards. Caps are 8 salt, 7 cards and 12 life.',
    ),
    t(
      'Выберите карту, затем пустую линию. Верхнее число — цена, внизу сила и стойкость. Можно разыграть несколько карт. Звезда ✦ означает новичка. Он сражается сразу, но бьёт по пустой линии только со следующего хода. Рывок снимает запрет.',
      'Pick a card and an open lane. Cost is on top, power and health below. Play several if you can. A newcomer ✦ fights now but needs Rush to hit an empty lane this turn.',
    ),
    t(
      'Выбрав карту, коснитесь своего бойца без ✦. Жертва снижает цену на 2, вплоть до нуля. Сила жертвы от 3 даёт новичку +2 силы, иначе +2 стойкости. Можно занять её место или пустую линию.',
      'After choosing a card, tap an ally without ✦. Offering it cuts the cost by 2, down to zero. At power 3 or higher it grants +2 power, otherwise +2 health. Use its spot or an empty lane.',
    ),
    t(
      'Завершите ход даже без карт. Атакуют все, слева направо. В каждой паре удар и ответ одновременны. При нуле стойкости карта уходит, её аура тут же гаснет. Журнал хранит результат каждой пары.',
      'End even with no cards. All attack left to right. Each pair hits simultaneously. At zero health a card and its aura vanish immediately. The log shows each exchange.',
    ),
    t(
      'Сброс не возвращается. При пустой колоде берите соль. После 18 ходов побеждает больший запас жизней, при равенстве очко не получает никто. До двух побед или трёх схваток, потом сравните победы. Возможна ничья.',
      'No reshuffle. Take salt when out of cards. After 18 turns more life wins, equal life awards no point. First to two wins or most wins after three fights. Ties are possible.',
    ),
    t(
      'Между схватками выберите дух корабля. Он войдёт в каждую следующую стартовую руку. Колода обновится, первый игрок сменится.',
      'Between fights recruit a ship spirit for all future opening hands. Decks reset and the other keeper opens.',
    ),
  ]
}
let ctx: AudioContext | undefined
export function sound(kind: Beat['type'] | 'select' | 'end', enabled: boolean) {
  if (!enabled || !window.AudioContext) return
  try {
    ctx ??= new AudioContext()
    void resumeGameAudio(ctx).catch(() => {})
    const ac = ctx
    const tone = (
      hz: number,
      to: number,
      length: number,
      volume: number,
      delay = 0,
      shape: OscillatorType = 'sine',
    ) => {
      const o = ac.createOscillator(),
        g = ac.createGain(),
        now = ac.currentTime + delay
      o.type = shape
      o.frequency.setValueAtTime(hz, now)
      o.frequency.exponentialRampToValueAtTime(to, now + length)
      g.gain.setValueAtTime(0, now)
      g.gain.linearRampToValueAtTime(volume, now + 0.009)
      g.gain.exponentialRampToValueAtTime(0.0001, now + length)
      o.connect(g)
      g.connect(ac.destination)
      o.start(now)
      o.stop(now + length)
    }
    if (kind === 'hit' || kind === 'face' || kind === 'breach') {
      tone(220, 36, 0.38, 0.28)
      tone(730, 65, 0.14, 0.08, 0, 'triangle')
    } else if (kind === 'offer') {
      tone(415, 52, 0.65, 0.16, 0, 'triangle')
      tone(622, 1244, 0.48, 0.06, 0.08)
    } else if (kind === 'win' || kind === 'end' || kind === 'begin') {
      ;[146.83, 220, 293.66, 349.23, 440].forEach((f, i) => tone(f, f, 1.8, 0.07, i * 0.11))
    } else if (kind === 'play' || kind === 'select' || kind === 'draw') {
      tone(340, 76, 0.14, 0.13, 0, 'triangle')
      tone(920, 240, 0.065, 0.035)
    } else {
      tone(587, 588, 0.52, 0.085)
      tone(880, 882, 0.6, 0.05, 0.06)
    }
  } catch {
    /* Play remains available without audio. */
  }
}
