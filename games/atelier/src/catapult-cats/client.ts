import { play } from '../client'
import { line } from '../runtime'
import type { Options } from '../runtime'
import * as cats from './index'
import type { EdgeInput, Height } from './index'
import { impulse } from './rules'
import { courtyard } from './courtyard'

const modes = [
  ['solo', line('Оба края', 'Both edges')], ['partner', line('С ботом', 'With a bot')],
  ['duo', line('Вдвоём', 'Two players')]
] as const
function flight(shift:number,high:boolean) {
  const steps = Math.abs(shift)
  const ru = shift ? (shift>0?'Вправо на ':'Влево на ')+steps : 'Прямо вверх'
  const en = shift ? steps+(shift>0?' right':' left') : 'Straight up'
  return line(ru+(high?', высоко.':', низко.'),en+(high?', high.':', low.'))
}
const stages = ['first-window', 'over-blanket', 'two-windows', 'under-blanket']

export function mount(root: HTMLElement, options?: Options): () => void {
  return play(root, options, {
    id: 'catapult-cats', title: line('Котопульта', 'Catapult Cats'),
    place: line('Iva Games · Бельевой двор', 'Iva Games · Laundry court'), modes,
    core: { init: cats.init, clean: cats.cleanInput, step: cats.step, view: cats.publicView },
    startLesson: () => cats.initLesson(true),
    lessonView: lesson => {
      const view = cats.lessonView(lesson)
      return { ...view, stage: stages.indexOf(view.stage) + 1 }
    },
    stepLesson: cats.stepLesson, scene: courtyard,
    clock: view => view.phase === 'playing' ? { key: String(view.window), ms: cats.TIMEOUT_MS } : null,
    tick: view => ({ type: 'timeout', revision: view.revision, window: view.window }),
    auto: (view, mode, elapsed) => mode === 'partner' && !view.ready[1] && elapsed > 400 ? cats.bot(view, 'right') : null,
    info(view, lesson, mode, t) {
      const { shift, high } = impulse(view.pending)
      const preview = flight(shift,high)
      const score = view.score + '/66  ·  ' + t(line('Двор ', 'Yard ')) + view.yard + '  ·  ' + t(line('Волна ', 'Wave ')) + view.wave + '/6  ·  ' + t(line('Броски ', 'Throws ')) + view.shots + '/3'
      if (lesson) {
        const compact=matchMedia('(max-width:780px), (max-height:500px)').matches
        const stuck=view.cats.some(c=>c.status==='stuck')
        const oneLeft=view.cats.some(c=>c.status==='saved')
        if (lesson.phase==='retry') return {
          score, goal: stuck ? line('Кот застрял в одеяле', 'Caught in a blanket') : line('Попробуй ещё раз', 'Try again'),
          hint: lesson.stage===4 ? line('Сначала пройди под одеялом. Для низкого броска сумма высот должна быть меньше 2.', 'Go under the blanket first. Keep the heights below 2 in total for a low bounce.')
            : lesson.stage===2 ? line('Подними левый край до 2, правый опусти до 0. Кот перелетит через одеяло.', 'Set the left side to 2 and the right to 0. The cat will clear the blanket.')
            : lesson.stage===3 ? line('Попробуй сначала спасти рыжего. Оба кота летят в одну сторону.', 'Try saving the orange cat first. Both cats move in the same direction.')
            : line('Верни высоты 2 и 1. Затем нажми «Готов» с обеих сторон.', 'Set the heights to 2 and 1. Tap Ready on both sides.')
        }
        if (lesson.phase!=='playing') return {
          score, goal: lesson.stage===3 ? line('Оба кота дома!', 'Both cats are home!') : line('Кот дома!', 'The cat is home!'),
          hint: [
            line('Чем выше левый край, тем дальше вправо летит кот. Подними правый, чтобы отправить его влево.', 'Raise the left edge to bounce right. Raise the right edge to bounce left.'),
            line('Разница в два деления сдвигает кота на два окна.', 'A difference of two sends the cat two windows across.'),
            line('За одного кота дают 1 очко. За двоих в одной волне дают 3.', 'One rescue earns 1 point. Save both cats in a wave to earn 3.'),
            line('В партии нужно 66 очков за 30 волн. В каждой волне у тебя три броска.', 'Score 66 points in 30 waves. You have three throws per wave.')
          ][lesson.stage-1]
        }
        const first=lesson.stage===1 && view.shots===0
        const goal = [
          first ? line('Нажми «Готов» с обеих сторон', 'Tap Ready on both sides') : line('Попади в рыжее окно', 'Aim for the orange window'),
          line('Перебрось кота через одеяло', 'Bounce over the blanket'),
          oneLeft ? line('Теперь спаси второго кота', 'Now save the other cat') : line('Отправь каждого в своё окно', 'Match each cat to its window'),
          view.cats[0].x===4 ? line('Теперь бросай высоко', 'Now bounce high') : line('Проведи кота под одеялом', 'Bounce under the blanket')
        ][lesson.stage-1]
        const tip = [
          first && (shift!==1 || !high) ? line('Выставь 2 слева и 1 справа.', 'Set the left to 2 and the right to 1.')
            : first && compact ? line('Левый край выше, поэтому кот полетит вправо.', 'The left edge is higher, so the cat goes right.') : first ? line('F и Enter подбросят кота к окну.', 'Press F on the left and Enter on the right.')
            : line('Чем больше наклон, тем дальше летит кот.', 'A steeper tilt sends the cat farther.'),
          view.shots===0 ? line('Подними левый край до 2, правый опусти до 0.', 'Raise the left edge to 2 and lower the right to 0.') : line('Разница высот показывает, на сколько окон сдвинется кот.', 'The height difference tells you how far the cat will move.'),
          oneLeft ? line('За бросок каждый край можно сдвинуть на одно деление.', 'Each edge can move one step per throw.') : line('Оба летят вместе. У тебя три броска. Следи за цветом окон.', 'Both cats bounce together. Match the window colors in three throws.'),
          view.cats[0].x===4 ? line('Чтобы долететь до окна, набери в сумме 2 или больше.', 'For a high bounce, the heights must add up to 2 or more.') : line('Сложи высоты. Если сумма меньше 2, кот пролетит низко.', 'Add the heights. A total below 2 keeps the cat low.')
        ][lesson.stage-1]
        const confirm = view.ready[0] ? compact ? line('Нажми «Готов» справа','Tap Ready on the right') : line('Справа нажми Enter','Press Enter on the right')
          : view.ready[1] ? compact ? line('Нажми «Готов» слева','Tap Ready on the left') : line('Слева нажми F','Press F on the left') : null
        const instruction=confirm ? line('Если поменяешь высоту, нужно снова нажать «Готов».','Changing a height resets both Ready buttons.') : tip
        return {score,goal:confirm??goal,hint:line(instruction[0]+' '+preview[0],instruction[1]+' '+preview[1])}
      }
      if (view.phase === 'finished') return {
        score, finished: true, goal: view.won ? line('Двор спасён', 'You saved the neighborhood!') : line('До победы не хватило очков', 'You missed the target'),
        hint: line('Счёт за 30 волн — ' + view.score + '. Для победы нужно 66.', 'You scored ' + view.score + ' in 30 waves. The target is 66.')
      }
      const edge=options?.network ? options.network.initial.seat-1 : mode==='partner'?0:null
      const active=view.cats.filter(c=>c.status==='sheet')
      const goal=edge!==null && view.ready[edge] ? line('Ждём второй край', 'Waiting for your partner')
        : active.length===1 ? line('Попади в окно цвета кота', 'Match the cat to its window') : line('У каждого кота своё окно', 'Match each cat to its window')
      const instruction=mode==='partner' ? line('Ты слева, бот справа.', 'You’re on the left. The bot is on the right.')
        : edge!==null && view.ready[edge] ? line('Бросок, когда оба готовы.', 'Both players need to be ready.') : edge!==null ? line('Нажми «Готов» на своём краю.', 'Press Ready on your side.') : line('Для броска нажмите обе кнопки «Готов».','Press both Ready buttons to throw.')
      return { score, goal, hint:line(preview[0]+' '+instruction[0],preview[1]+' '+instruction[1]) }
    },
    describe(shot, t) {
      const parts: string[] = []
      if(shot.events.some(e=>e.type==='throw' && e.automatic))parts.push(t(line('Время вышло','Time’s up')))
      for (const event of shot.events) {
        if (event.type === 'wall') parts.push(t(line('Кот у стены', 'At the wall')))
        if (event.type === 'blanket') parts.push(t(line('Кот застрял', 'Cat stuck')))
        if (event.type === 'window') parts.push(t(line('Кот дома!', 'Cat home!')))
        if (event.type === 'wave-end') parts.push(t(line('За волну +', 'Wave +')) + event.points)
      }
      return [...new Set(parts)].join(' · ')
    },
    controls(ctx) {
      const edges = ctx.group('cats-controls')
      const manual = (edge: 0 | 1) => options?.network ? options.network.initial.seat===edge+1 : edge === 0 || ctx.lesson !== null || ctx.mode !== 'partner'
      const change = (edge: 0 | 1, input: EdgeInput) => {
        if (!ctx.canAct || !manual(edge)) return
        ctx.send({ type: 'input', window:ctx.view.window,previous:ctx.view.pending[edge],pair:ctx.view.pending.join(','), revision: ctx.lesson?.revision ?? ctx.view.revision, inputs: edge === 0 ? [input, null] : [null, input] })
      }
      const shift = (edge: 0 | 1, delta: number) => {
        const next = ctx.view.pending[edge] + delta
        if (next >= 0 && next <= 2 && Math.abs(next - ctx.view.heights[edge]) <= 1) change(edge, { height: next as Height })
      }
      const ready = (edge: 0 | 1) => change(edge, { ready: !ctx.view.ready[edge] })
      const columns = ([0, 1] as const).map(edge => {
        const stack = document.createElement('div')
        stack.className = 'cats-edge'
        edges.append(stack)
        const legend = document.createElement('strong')
        const row = document.createElement('div')
        stack.append(legend, row)
        const minus = ctx.button(row, line('↓', '↓'), () => shift(edge, -1))
        const plus = ctx.button(row, line('↑', '↑'), () => shift(edge, 1))
        const confirm = ctx.button(row, line('Готов', 'Ready'), () => ready(edge))
        if(edge===0){
          ctx.bind(minus,line('S','S'),'KeyS');ctx.bind(plus,line('W','W'),'KeyW');ctx.bind(confirm,line('F','F'),'KeyF')
        }else{
          ctx.bind(minus,line('↓','↓'),'ArrowDown');ctx.bind(plus,line('↑','↑'),'ArrowUp');ctx.bind(confirm,line('Enter','Enter'),'Enter','NumpadEnter')
        }
        return { legend, minus, plus, confirm }
      })
      ctx.keys((key, down, repeat) => {
        const edge = ['w', 's', 'f'].includes(key) ? 0 : ['arrowup', 'arrowdown', 'enter'].includes(key) ? 1 : null
        if (edge === null) return false
        if (down && !repeat) {
          if (key === 'f' || key === 'enter') ready(edge)
          else shift(edge, key === 'w' || key === 'arrowup' ? 1 : -1)
        }
        return true
      })
      return () => columns.forEach(({ legend, minus, plus, confirm }, i) => {
        const edge = i as 0 | 1
        const side = i === 0 ? line('Левый', 'Left') : line('Правый', 'Right')
        const value = ctx.view.pending[i], base = ctx.view.heights[i]
        const allowed = ctx.canAct && manual(edge)
        const lock = ctx.view.ready[i]
        legend.textContent = ctx.t(side) + ' ' + value + (manual(edge) ? '' : ' · ' + ctx.t(options?.network?line('напарник','partner'):line('бот', 'bot')))
        minus.disabled = !allowed || value === 0 || value - 1 < base - 1
        plus.disabled = !allowed || value === 2 || value + 1 > base + 1
        minus.setAttribute('aria-label', ctx.t(side) + ' −1')
        plus.setAttribute('aria-label', ctx.t(side) + ' +1')
        confirm.disabled = !allowed
        confirm.dataset.guide=ctx.lesson?.stage===1 && !lock?'yes':'no'
        confirm.setAttribute('aria-pressed', String(lock))
        confirm.setAttribute('aria-label', ctx.t(side) + ' · ' + ctx.t(lock ? line('Снять готовность', 'Cancel readiness') : line('Готов', 'Ready')))
        confirm.textContent = ctx.t(lock ? line('✓', '✓') : line('Готов', 'Ready'))
      })
    }
  })
}
