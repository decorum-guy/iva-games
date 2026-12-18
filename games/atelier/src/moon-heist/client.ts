import { play } from '../client'
import { line } from '../runtime'
import type { Options } from '../runtime'
import * as moon from './index'
import type { Input, Move, View } from './index'
import { roof } from './roof'

function guide(view:View) {
  const pos=view.mice[0].at
  const dx=[3,0,-3,0][view.direction], dy=[0,3,0,-3][view.direction]
  const x=8-dx, y=5-dy
  return pos.x!==x ? pos.x<x?'right':'left' : pos.y!==y ? pos.y<y?'down':'up' : 'stay'
}
const modes = [
  ['2-1', line('2 мыши · 1 акт', '2 mice · 1 act')],
  ['3-1', line('3 мыши · 1 акт', '3 mice · 1 act')],
  ['4-1', line('4 мыши · 1 акт', '4 mice · 1 act')],
  ['2-5', line('2 мыши · 5 актов', '2 mice · 5 acts')],
  ['3-5', line('3 мыши · 5 актов', '3 mice · 5 acts')],
  ['4-5', line('4 мыши · 5 актов', '4 mice · 5 acts')]
] as const
const aliases: Record<string, Move> = {
  arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right'
}
const fractions = ['', '⅙', '⅓', '½', '⅔', '⅚']
function points(sixths: number) {
  const whole = Math.floor(sixths / 6)
  return (whole || sixths === 0 ? String(whole) : '') + fractions[sixths % 6]
}

export function mount(root: HTMLElement, options?: Options): () => void {
  const me=options?.network?.initial.seat??1
  let submitted=-1
  let queued: Move | null = null
  let held: Move | null = null
  let request = false
  let refresh = () => {}
  return play(root, options, {
    id: 'moon-heist', showClock: false, title: line('Кто крутил луну?', 'Who Turned the Moon?'),
    place: line('Iva Games · Ночной театр', 'Iva Games · Rooftop theatre'), modes,
    core: {
      init: (seed, mode) => moon.init(seed, Number(mode[0]), mode.endsWith('5') ? 5 : 1),
      clean: (raw, state) => moon.cleanInput(raw, state.mice.length), step: moon.step, view: moon.publicView
    },
    startLesson: () => moon.initLesson(true), lessonView: moon.lessonView, stepLesson: moon.stepLesson, scene: roof,
    clock: view => view.phase === 'playing' ? { key: String(view.revision), ms: moon.BEAT_MS } : null,
    tick: view => {
      const input: Input = { move: queued ?? held ?? 'stay', turn: request }
      queued = null; request = false
      return { type: 'beat', revision: view.revision, inputs: view.mice.map(m => m.id === 1 ? input : moon.bot(view, m.id)) }
    },
    info(view, lesson, _mode, t) {
      const compact=matchMedia('(max-width:780px), (max-height:500px)').matches
      const seat=(id:number)=>id===me ? t(line('Ты','You')) : options?.network?t(line('Мышь ','Mouse '))+id:t(line('Бот ', 'Bot '))+(id-1)
      const score = view.mice.map(m => seat(m.id) + ' — ' + points(m.sixths)).join('   /   ')
      const own = view.stars.find(star => star.status === 'thread' && star.owner === me)
      if (lesson) {
        if (lesson.phase === 'retry') return {
          score, goal: line('Звезда ускользнула', 'The star slipped away'),
          hint: lesson.stage===1 ? line('Накрой звезду лапкой тени и остановись. Шаг оборвёт нить.', 'Cover the star with your shadow’s paw and stop. A step breaks the thread.')
            : lesson.stage===2 ? line('Соперник встал на пути звезды. Потяни за шнур, чтобы повернуть тень.', 'Your rival stepped into the star’s path. Pull the cord to turn your shadow.')
            : line('После поворота звезда летит к сопернику. В этот раз попробуй стоять.', 'Turning sends the star to your rival. Try staying still this time.')
        }
        if (lesson.phase !== 'playing') return {
          score, goal: line('Звезда у тебя! +3', 'You caught it! +3'),
          hint: lesson.stage===1 ? line('Золото даёт 3 очка, серебро даёт 2. Чтобы победить, набери больше всех.', 'Gold stars score 3 points, silver stars score 2. The highest score wins.')
            : lesson.stage===2 ? line('Шнур поворачивает все тени. Потянуть за него можно раз за волну.', 'The cord turns everyone’s shadow. You can pull it once per wave.')
            : line('В партии просто отпусти стрелки. Мышка сама подтянет звезду.', 'In a match, let go of the arrows. Your mouse will reel the star in.')
        }
        if (own?.status === 'thread' && lesson.stage !== 1 && view.beat === 12) return {
          score, goal: line('Не отдай звезду сопернику', 'Keep your star'),
          hint: lesson.stage === 2 ? line('Он шагнёт вниз и поймает звезду. Нажми «Шнур», чтобы повернуть тень.', 'Your rival will step down and catch the star. Press Cord to turn your shadow.')
            : line('Теперь соперник шагнёт вправо. Что безопаснее, «Шнур» или «Стоять»?', 'This time your rival will step right. Should you pull the cord or wait?')
        }
        if (own?.status==='thread') return {
          score, goal: line('Подтяни звезду', 'Reel the star in'),
          hint: line('Нажми '+(compact?'«Стоять»':'Enter')+(own.distance===1?' ещё раз':' ещё '+own.distance+' раза')+'. Шаг оборвёт нить.',
            'Press '+(compact?'Wait':'Enter')+(own.distance===1?' once more':' '+own.distance+' more times')+'. A step breaks the thread.')
        }
        if(view.beat>=12) return {score,goal:line('Эту звезду уже не поймать', 'Too late for this star'),hint:line('Нажми «Повторить» и подведи лапку к звезде пораньше.', 'Tap Retry and reach the star sooner.')}
        const arrow={left:'←',right:'→',up:'↑',down:'↓',stay:''}[guide(view)]
        return arrow ? {
          score, goal:line('Нажми '+arrow+' и подведи лапку к звезде', 'Press '+arrow+' to reach the star'),
          hint:compact ? line('Ты в бирюзовом берете. Лови золотую звезду лапкой на конце тени.', 'You’re wearing the teal hat. Use the arrows to put your shadow’s paw on the gold star.')
            : line('Ты в бирюзовом берете. Стрелки или WASD двигают мышку. Лови звезду концом тени.', 'You’re wearing the teal hat. Use the arrows or WASD to get your shadow’s paw onto the gold star.')
        } : {
          score, goal:line('Теперь нажми «Стоять»', 'Now press Wait'),
          hint:line('Лапка уже на звезде. Остановись, чтобы зацепить её.', 'Your paw is on the star. Stop to catch it.')
        }
      }
      if (view.phase === 'finished') return {
        score, finished: true, goal: view.winners.length > 1 ? line('Ничья', 'Tie') : view.winners[0] === me ? line('Победа', 'Victory') : line('Поражение', 'Defeat'),
        hint: line('Лучший счёт — '+points(view.mice[view.winners[0]-1].sixths)+'. '+view.winners.map(seat).join(', '), 'Top score — '+points(view.mice[view.winners[0]-1].sixths)+'. '+view.winners.map(seat).join(', '))
      }
      const pause = view.phase==='pause'
      const ready = view.stars.some(s=>s.status==='hook') && view.beat<12
      return {
        score: score + '  ·  ' + t(line('Волна ', 'Wave ')) + view.wave + '/30  ·  ' + view.beat + '/15',
        continue: pause,
        goal: pause ? line('Антракт', 'Intermission')
          : own ? line('Стой, звезда уже близко', 'Stay still. Almost there!')
          : ready ? line('Накрой звезду лапкой тени', 'Put your shadow’s paw on a star') : line('Готовься к новой волне', 'Get ready for the next wave'),
        hint: pause ? line('Впереди акт '+(view.act+1)+' из 5. Очки сохраняются.', 'Act '+(view.act+1)+' of 5 is next. You keep your points.')
          : own ? line('Шаг оборвёт нить. Если мышка встанет на пути звезды, она заберёт очки.', 'A step breaks the thread. A mouse in the star’s path can steal the points.')
          : view.next ? line('Бледные звёзды показывают, где появятся следующие.', 'Faint stars show where the next ones will appear.')
          : !ready ? line('Поймай чужую звезду, встав у неё на пути.', 'Step into a passing star’s path to steal it.')
          : compact ? line('Отпусти стрелки, чтобы поймать звезду. «Шнур» повернёт все тени.', 'Release the arrows to catch a star. Cord turns all shadows.')
          : line('Стрелки или WASD двигают мышку. Отпусти их для захвата. Пробел поворачивает тени.', 'Move with the arrows or WASD. Release to catch a star. Space turns all shadows.')
      }
    },
    describe(shot, t) {
      const events = shot.events
      const pay = events.find(e => e.type === 'pay' && e.awards.some(a => a.mouse === me)) ?? events.find(e => e.type === 'pay')
      if (pay?.type === 'pay') return t(pay.reason === 'intercept' ? line('Перехват', 'Interception') : line('Звезда поймана', 'Star caught')) +
        ' · ' + pay.awards.map(a => (a.mouse===me ? t(line('Ты','You')) : t(line('Мышь ', 'Mouse '))+a.mouse) + ' +' + points(a.sixths)).join(' / ')
      const broken = events.find(e => e.type === 'break' && e.owner === me)
      if (broken?.type === 'break') return t(broken.reason === 'step' ? line('Шаг порвал нить. Звезда вернулась.', 'Moving broke the thread. The star returned.')
        : line('Нить ушла за край и порвалась.', 'The thread broke at the roof edge.'))
      if (events.some(e => e.type === 'attach' && e.owner === me)) return t(line('Звезда на нитке!', 'Star hooked!'))
      if (events.some(e=>e.type==='pull' && e.owner===me)) return ''
      if (events.some(e => e.type === 'wall' && e.mouse === me)) return t(line('Дальше край крыши.', 'That’s the edge of the roof.'))
      if (events.some(e => e.type === 'contest' && e.mice.includes(me))) return t(line('Две лапки на звезде. Она осталась свободной.', 'Two paws reached the star. It stayed free.'))
      if (events.some(e => e.type === 'turn')) return t(line('Луна повернула тени на четверть оборота.', 'The moon turned the shadows a quarter turn.'))
      if (events.some(e => e.type === 'wave-start')) return t(line('Появились новые звёзды!', 'New stars!'))
      return ''
    },
    controls(ctx) {
      const cluster = ctx.group('moon-controls')
      const pad = document.createElement('div')
      pad.className = 'moon-pad'
      cluster.append(pad)
      function act(input: Input) {
        if (ctx.lesson) {
          if (ctx.canAct) ctx.send({ type: 'beat', revision: ctx.lesson.revision, input })
        } else if (ctx.canAct || ctx.view.phase === 'playing') {
          if (input.move) queued = input.move
          if (input.turn) request = true
          refresh()
        }
      }
      const buttons: HTMLButtonElement[] = []
      for (const [move, glyph, name] of [
        ['up', '↑', line('Вверх', 'Up')], ['left', '←', line('Влево', 'Left')],
        ['stay', '·', line('Стоять', 'Wait')], ['right', '→', line('Вправо', 'Right')],
        ['down', '↓', line('Вниз', 'Down')]
      ] as const) {
        const button = ctx.button(pad, line(glyph, glyph), () => act({ move }), 'moon-' + move)
        buttons.push(button)
        const letter={up:'W',left:'A',right:'D',down:'S',stay:''}[move]
        if(letter)ctx.bind(button,line(letter,letter),'Arrow'+move[0].toUpperCase()+move.slice(1),'Key'+letter)
        if (move !== 'stay') ctx.held(button, () => { if (!ctx.lesson) held = move }, () => { if (held === move) held = null })
        button.dataset.ru = name[0]; button.dataset.en = name[1]
      }
      const actions = document.createElement('div')
      actions.className = 'moon-actions'
      cluster.append(actions)
      const cord = ctx.button(actions, line('Шнур', 'Cord'), () => act({ turn: true }), 'moon-cord')
      const wait = ctx.button(actions, line('Стоять', 'Wait'), () => act({ move: 'stay' }))
      ctx.bind(cord,line('Пробел','Space'),'Space')
      ctx.bind(wait,line('Enter','Enter'),'Enter','NumpadEnter')
      const indicator = document.createElement('small')
      actions.append(indicator)
      ctx.cancel(() => { held = queued = null; request = false })
      ctx.keys((key, down, repeat) => {
        if (key === ' ') { if (down && !repeat && !cord.disabled) act({ turn: true }); return true }
        const move = aliases[key] ?? (key === 'enter' ? 'stay' : undefined)
        if (!move) return false
        if (down && !repeat && !buttons[0].disabled) {
          if (!ctx.lesson && move !== 'stay') held = move
          act({ move })
        } else if (!down && held === move) held = null
        return true
      })
      refresh = () => {
        if(options?.network && ctx.canSubmit && ctx.view.phase==='playing' && submitted!==ctx.view.revision && (queued||held||request)){
          submitted=ctx.view.revision
          const input={move:queued??held??'stay',turn:request}
          queued=null;request=false
          ctx.send({type:'move',input,wave:ctx.view.wave})
        }
        const disabled = ctx.lesson ? !ctx.canAct : ctx.view.phase !== 'playing'
        cluster.hidden = disabled && !ctx.lesson
        for (const button of buttons) {
          button.disabled = disabled
          button.setAttribute('aria-label', ctx.t(line(button.dataset.ru ?? '', button.dataset.en ?? '')))
        }
        const carrying=ctx.view.stars.some(s=>s.status==='thread' && s.owner===1)
        const suggested=ctx.lesson?.stage===1 ? carrying ? 'stay' : ctx.view.beat<12 ? guide(ctx.view) : '' : ''
        cord.dataset.guide=ctx.lesson?.stage===2 && ctx.view.beat===12?'yes':'no'
        for(const button of buttons)button.dataset.guide=button.className==='moon-'+suggested?'yes':'no'
        wait.dataset.guide=suggested==='stay'?'yes':'no'
        wait.disabled = disabled
        cord.disabled = disabled || ctx.lesson?.stage===1 || ctx.view.lock > 0 || !ctx.view.mice[me-1].turnAvailable
        cord.setAttribute('aria-pressed', String(request))
        indicator.textContent = request ? ctx.t(line('Поворачиваем…', 'Turning…'))
          : ctx.lesson?.stage===1 ? '' : ctx.view.lock ? ctx.t(line('Пауза', 'Wait')) + ' · ' + ctx.view.lock
            : ctx.view.mice[me-1].turnAvailable ? ctx.t(line('Поворот на 90°', 'Turn 90°')) : ctx.t(line('Раз за волну', 'Once per wave'))
      }
      return refresh
    }
  })
}
