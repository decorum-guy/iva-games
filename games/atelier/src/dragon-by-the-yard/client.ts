import { play } from '../client'
import { line } from '../runtime'
import type { Options } from '../runtime'
import * as dragon from './index'
import type { Action, Event } from './index'
import { workshop } from './workshop'

const modes = [
  ['solo', line('С ботом', 'Against the bot')], ['duo', line('Вдвоём', 'Two players')]
] as const
const isSeam = (event: Event): event is Extract<Event, { type: 'sew' }> => event.type === 'sew'

export function mount(root: HTMLElement, options?: Options): () => void {
  return play(root, options, {
    id: 'dragon-by-the-yard', title: line('Дракон на метраж', 'Dragon by the Yard'),
    place: line('Iva Games · Шарфовая', 'Iva Games · Scarf workshop'), modes,
    core: { init: dragon.init, clean: dragon.cleanInput, step: dragon.step, view: dragon.publicView },
    startLesson: dragon.initLesson, lessonView: dragon.lessonView, stepLesson: dragon.stepLesson, scene: workshop,
    clock: view => view.actor ? { key: String(view.revision), ms: dragon.TIMEOUT_MS } : null,
    tick: view => ({ type: 'timeout', revision: view.revision }),
    auto: (view, mode, elapsed) => mode === 'solo' && view.actor === 2 && elapsed > 930 ? dragon.bot(view, 2) : null,
    info(view, lesson, mode, t) {
      const score = t(line('Левый ', 'Left '))+ view.scores[0] + t(line('  ·  Правый ', '  ·  Right ')) + view.scores[1] + t(line('  ·  Лента ', '  ·  Ribbon ')) + view.round + '/8'
      if (lesson) {
        const retry = lesson.phase === 'retry'
        if (lesson.phase !== 'playing') {
          if (lesson.stage === 3) return {
            score, goal: retry ? line('Слишком мало осталось', 'Too little left') : line('Тебе достались 3 клетки', 'You kept 3 squares'),
            hint: retry ? line('Соперник забрал длинный кусок. Попробуй разрезать ближе к середине.', 'Your rival took the longer piece. Try cutting closer to the middle.')
              : line('В партии 8 лент. Побеждает тот, кто наберёт больше очков.', 'You’ll cut 8 ribbons in a game. The higher score wins.')
          }
          return {
            score, goal: retry ? line('Узоры разные', 'The patterns don’t match') : line('Узоры совпали! +4', 'Matching patterns! +4'),
            hint: lesson.stage===1
              ? line('Слева 2 клетки и ещё 4 очка за волну. Итого 6. Справа всего 5.', 'Left scores 2 plus 4 for the wave. That beats 5 on the right.')
              : line('Справа у разреза ёлочка, как на шарфе. За этот кусок дают 9 очков.', 'The tree on the right matches the scarf. That piece scores 9 points.')
          }
        }
        if(lesson.stage===3)return {
          score, goal: line('Оставь себе хотя бы 3 клетки', 'Keep at least 3 squares'),
          hint: line('Теперь ты режешь. Нажми номер клетки, после которой пройдёт разрез. Соперник выбирает первым.', 'Your turn to cut. Pick the last square of the left piece. Your rival chooses first.')
        }
        return {
          score, goal: lesson.stage===1 ? line('Возьми левый кусок', 'Take the left piece') : line('Какой кусок даст больше очков?', 'Which piece scores more?'),
          hint: lesson.stage===1
            ? line('Ты справа. На твоём шарфе волна. Такая же волна у разреза даст ещё 4 очка.', 'You’re on the right. Match the wave on your scarf with the wave at the cut for 4 extra points.')
            : line('На шарфе теперь ёлочка. Каждая клетка даёт 1 очко, одинаковые узоры на шве дают ещё 4.', 'Your scarf now has a tree. Each square scores 1 point. Match the pattern at the cut for 4 more.')
        }
      }
      if (view.phase === 'finished') return {
        score, finished: true,
        goal: view.winners.length > 1 ? line('Ничья', 'Tie')
          : mode === 'duo' ? view.winners[0]===1 ? line('Победил левый дракон','The left dragon wins') : line('Победил правый дракон','The right dragon wins')
          : view.winners[0] === (options?.network?.initial.seat??1) ? line('Победа', 'Victory') : line('Поражение', 'Defeat'),
        hint: line('Все 8 лент пришиты. Бонусы за узоры уже в счёте.', 'All 8 ribbons are sewn. Scores include pattern bonuses.')
      }
      if (view.phase === 'pause') return { score, continue: true, goal: line('Два хода по таймеру', 'Two timed moves'), hint: line('Игра на паузе. Нажми «Продолжить», когда будешь готов.', 'Game paused. Press Continue when you’re ready.') }
      const cutting = view.phase === 'cut'
      const mine = view.actor === (options?.network?.initial.seat ?? 1)
      const side = view.actor===1 ? line('Левый дракон','Left dragon') : line('Правый дракон','Right dragon')
      const action = cutting ? line('режет ленту','cuts the ribbon') : line('выбирает кусок','picks a piece')
      const who = mode==='solo' ? line('Бот','The bot') : side
      const waiting = mode!=='duo' && !mine
      const goal = mode==='duo' || waiting ? line(who[0]+' '+action[0],who[1]+' '+action[1])
        : cutting ? line('Где разрежешь ленту?', 'Where will you cut?') : line('Выбирай кусок', 'Pick a piece')
      return {
        score, goal,
        hint: waiting ? cutting ? line('Ты выбираешь после разреза. Ищи узор со своего шарфа.', 'You pick next. Look for a pattern that matches your scarf.')
            : line('Тебе достанется второй кусок.', 'You’ll get the other piece.')
          : cutting ? line('Выбери, после какой клетки резать. Соперник заберёт кусок первым.', 'Press 1–6 to cut after that square. The other dragon gets first pick.')
          : line('За каждую клетку получишь 1 очко. Узор у разреза как на шарфе? Ещё 4!', 'Each square is worth 1 point. Match the cut edge to your scarf for 4 more.')
      }
    },
    describe(shot, t) {
      const seams = shot.events.filter(isSeam)
      if (seams.length) {
        const summary = seams.map(s => t(s.player===1 ? line('Слева ', 'Left ') : line('Справа ', 'Right ')) +
          (s.bonus ? s.length+' + '+s.bonus+' = ' : '') + s.total).join(' · ')
        return (seams[0].automaticChoice ? t(line('Время вышло · ', 'Time’s up · ')) : '') + summary
      }
      const cut = shot.events.find(e => e.type === 'cut')
      if (cut?.type === 'cut') return t(cut.automatic ? line('Время вышло · ', 'Time’s up · ') : line('', '')) +
        t(line('Слева ', 'Left ')) + cut.left.length + t(line(' · справа ', ' · right ')) + cut.right.length + (shot.after.next ? t(line(' · Следующая лента наверху.', ' · Next ribbon above.')) : '')
      return ''
    },
    controls(ctx) {
      const gaps = ctx.group('dragon-gaps')
      const sides = ctx.group('dragon-sides')
      const botTurn = () => options?.network ? options.network.initial.seat!==ctx.view.actor : !ctx.lesson && ctx.mode === 'solo' && ctx.view.actor === 2
      const move = (action: Action) => {
        if (!ctx.canAct || botTurn() || !ctx.view.actor || ctx.view.phase !== action.type) return
        ctx.send({ ...action, player: ctx.view.actor, revision: ctx.lesson?.revision ?? ctx.view.revision })
      }
      const cuts = Array.from({ length: 6 }, (_, i) => ctx.button(gaps, line(String(i + 1), String(i + 1)), () => move({ type: 'cut', gap: i + 1 })))
      const left = ctx.button(sides, line('Левый', 'Left'), () => move({ type: 'choose', side: 'left' }))
      const right = ctx.button(sides, line('Правый', 'Right'), () => move({ type: 'choose', side: 'right' }))
      cuts.forEach((el,i)=>ctx.bind(el,line('',''),'Digit'+(i+1),'Numpad'+(i+1)))
      ctx.bind(left,line('←','←'),'ArrowLeft')
      ctx.bind(right,line('→','→'),'ArrowRight')
      ctx.keys((key, down, repeat) => {
        if (ctx.view.phase === 'cut' && /^[1-6]$/.test(key)) {
          if (down && !repeat) move({ type: 'cut', gap: Number(key) })
          return true
        }
        if (ctx.view.phase === 'choose' && (key === 'arrowleft' || key === 'arrowright')) {
          if (down && !repeat) move({ type: 'choose', side: key === 'arrowleft' ? 'left' : 'right' })
          return true
        }
        return false
      })
      return () => {
        const disabled = !ctx.canAct || botTurn()
        gaps.hidden = false
        sides.hidden = false
        cuts.forEach((button, i) => {
          button.disabled = disabled || ctx.view.phase!=='cut'
          button.setAttribute('aria-label', ctx.t(line('Разрез после ' + (i + 1), 'Cut after ' + (i + 1))))
        })
        left.disabled = right.disabled = disabled || ctx.view.phase!=='choose'
        left.dataset.guide=ctx.lesson?.stage===1?'yes':'no'
        left.textContent = ctx.t(line('Левый', 'Left')) + (ctx.view.gap?' · '+ctx.view.gap:'')
        right.textContent = ctx.t(line('Правый', 'Right')) + (ctx.view.gap?' · '+(7-ctx.view.gap):'')
      }
    }
  })
}
