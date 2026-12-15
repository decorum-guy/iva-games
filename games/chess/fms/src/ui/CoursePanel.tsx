import { useMemo } from 'react'
import { checked, name, Pawn, square, type Move } from '@chess-2/engine-sdk/geometry'
import { LessonNav, useLessonJournal } from '@iva-games/chess-guide/lesson'
import type { L10n } from '@iva-games/chess-table/controls'
import { read } from '@iva-games/chess-table/room'
import { PERMIT, office, score, sites, type Profile, type State } from '../core/rules'
import { exercises, first, legacyFrames, lessonState, nextExercise, practiceLimit, practiceMove, progressKey, restoreFrame } from './lesson'
import type { LessonFrame, Progress } from './lesson'
import { endText, matchProfiles } from './text'

export function useCourse() {
  const journal = useLessonJournal<LessonFrame>('fms', { stage:first }, restoreFrame,
    () => legacyFrames(read(progressKey, null)))
  const { stage, flipped } = journal.frame
  const state = useMemo(() => lessonState(stage), [stage])
  const exercise = exercises[stage.index]
  const practice = 'turns' in stage
  const showHint = !practice && stage.phase === 'move' && (stage.index !== 6 || journal.frame.hint)
  const canPick = stage.phase === 'move' || (stage.phase === 'practice' &&
    !score(state,'white') && !state.end && stage.turns.length < practiceLimit)
  function go(next: Progress) {
    journal.advance({ stage:next, flipped })
  }
  function submit(move: Move) {
    if ('turns' in stage) go(practiceMove(stage,move))
    else go({ ...stage, phase:exercise.reply && !(stage.index === 5 && stage.profile === 'standard') ? 'reply' : 'done' })
  }
  return { ...journal, state, stage, exercise, practice, showHint, canPick, go, submit }
}

type Course = ReturnType<typeof useCourse>
type Props = {
  course: Course
  ru: boolean
  t: L10n
  menu(): void
  setup(profile: Profile): void
}

export function CourseNav({ course, ru, menu }: Pick<Props,'course'|'ru'|'menu'>) {
  const { canBack, back, failed, restart, frame, edit } = course
  const cancelPromotion = frame.promotion === undefined ? undefined : () => edit({ promotion:undefined })
  const clear = frame.selected !== undefined || frame.retry !== undefined || frame.hint
  return <LessonNav game="fms" ru={ru} failed={failed} restart={restart} leave={menu}
    back={cancelPromotion ?? (canBack ? back : clear ? () => edit({ selected:undefined, retry:undefined, hint:false }) : undefined)} />
}

function practiceTitle(s: State, stage: Extract<Progress,{ turns: Move[] }>, t: L10n) {
  if (s.end?.winner === 'white') return s.end.reason === 'mate'
    ? t('Победа при 0/2','You win at 0/2')
    : t('План выполнен','Quota met')
  if (s.end) return s.end.winner ? t('Победа чёрных','Black wins') : t('Ничья','Draw')
  if (stage.phase === 'practice' && stage.turns.length === practiceLimit && !score(s,'white')) {
    return t('Пока без договора','No contract yet')
  }
  return t('Первый договор','First contract')
}

function practiceMessage(s: State, stage: Extract<Progress,{ turns: Move[] }>, frame: LessonFrame, t: L10n) {
  if (s.end?.reason === 'mate' && s.end.winner === 'white') return t(
    'Вы поставили мат. Короля чёрных уже не спасти. Так можно выиграть в обоих режимах, даже без договоров.',
    'Checkmate! Black can’t save the king. In either mode you can win without a single contract.')
  if (s.end) return endText(s.end,t)
  if (score(s,'white')) {
    const job = sites.white.find(at => s.filled.includes(at))
    if (s.history.at(-1)?.instant) return t('Первый договор подписан! Вы сразу заняли место в живой очереди. Счёт 1/2.',
      'First contract signed! Your recapture claimed the job straight away. You have 1/2.')
    if (job !== undefined && office(s,job,'white') === 'team') return t(
      'Первый договор подписан! После ответа поручитель по-прежнему защищал пешку на ' + name(job) + '. Счёт 1/2.',
      'First contract signed! The sponsor still guarded the pawn on ' + name(job) + ' after Black’s reply. You have 1/2.')
    return t('Первый договор подписан! Счёт 1/2. Для победы нужна другая пешка на втором предприятии.',
      'First contract signed! You have 1/2. To win, fill the other job with a different pawn.')
  }
  const sponsor = s.profile === 'sponsor'
  const waiting = sites.white.find(at => s.position.board[at] === Pawn)
  if (stage.phase === 'respond') {
    if (s.pending.length === 2) return t('Обе пешки подали заявления. После ответа чёрных каждое проверят отдельно.',
      'Both pawns applied. Each application will be checked separately after Black replies.')
    const job = s.pending[0]
    if (job !== undefined) return office(s,job,'white') === 'team'
      ? t('Заявление подано. Поручитель защищает пешку на ' + name(job) + '. Сохранится ли защита после ответа чёрных?',
        'Application filed. A sponsor guards the pawn on ' + name(job) + '. Will it still have that protection after Black replies?')
      : t('Заявление подано. Ладья видит пешку на ' + name(job) + '. Останется ли линия открытой после ответа чёрных?',
        'Application filed. The rook has a clear line to the pawn on ' + name(job) + '. Will it stay open after Black replies?')
    if (!sponsor && waiting !== undefined && !(s.files[waiting] & PERMIT) &&
        office({...s,profile:'sponsor'},waiting,'white') === 'team') return t(
      'Заявлений пока нет. Пешке на ' + name(waiting) + ' нужны своя печать и линия до ладьи. Защиты другой пешки хватило бы в «Поручительстве».',
      'Nothing filed yet. The ' + name(waiting) + ' pawn needs its own permit and a clear rook line. Only in Sponsorship can the other pawn vouch for it.')
    if (s.history.at(-1)?.issued) return t('Пешка сама пришла под защиту слона. С печатью и талоном можно искать путь к вакансии.',
      'The pawn reached its bishop’s protection. Look for a route to a job with its new permit and ticket.')
    return checked(s.position) ? t('Шах. Прежде чем мешать оформлению, чёрные должны спасти короля.',
      'Check. Black must save the king before interfering with your plans.') :
      t('Заявлений пока нет. Чёрные ответят конём, если смогут. После их хода проверьте путь к вакансии.',
        'Nothing filed yet. Black will move a knight if possible. Check your route to a job after the reply.')
  }
  if (stage.turns.length === practiceLimit) return t('Ходы закончились. Попробуйте ещё раз или вернитесь на шаг.',
    'No moves left. Try again or go back a step.')
  if (frame.hint) return t('Пример с начала партии. Сыграйте d3, Сe3, f4, f5. Затем g3, Сg2, Кh3 и короткая рокировка. Ладья увидит f5.',
    'From the start, try d3, Be3, f4, f5. Then g3, Bg2, Nh3 and castle kingside to give your rook a clear file to f5.')
  if (checked(s.position)) return t('Шах. Сначала защитите короля.', 'Check. Protect your king first.')
  if (frame.retry !== undefined) return t('Так пойти нельзя. Выберите белую фигуру и один из её ходов. Вбок пешке нужен талон ↔.',
    'That move isn’t available. Choose a white piece and one of its moves. A pawn needs a ticket ↔ to move sideways.')
  if (waiting !== undefined) return name(waiting) + (sponsor
    ? t(' · Защитите пешку свободной пешкой с печатью или обеспечьте ей собственную печать и линию ладьи.',
      ' · Defend the pawn with an unhired pawn holding a permit, or use its own permit and a clear rook line.')
    : s.files[waiting] & PERMIT
      ? t(' · Откройте своей ладье прямую до пешки. Может помочь рокировка.',
        ' · Give your rook a clear line to the pawn. Castling can help.')
      : t(' · Пешка пришла без печати. Для заявления сюда должна прийти пешка с разрешением.',
        ' · This pawn arrived without a permit. You need a pawn with a permit here.'))
  const permit = s.position.board.some((piece, at) => piece === Pawn && !!(s.files[at] & PERMIT))
  if (permit) return sponsor
    ? t('У вас есть разрешение. Можно стать поручителем или подать заявление через ладью на c5 или f5.',
      'You have a permit. Sponsor a pawn on c5 or f5, or file there through a rook.')
    : t('Печать получена. Доведите пешку до c5 или f5 и откройте прямую до своей ладьи.',
      'Permit issued. Take that pawn to c5 or f5 and clear the line to your rook.')
  return t('С начальной позиции оформите белыми один договор за 12 ходов. Выберите стройку c5 или завод f5 и найдите путь к печати.',
    'From the starting position, earn one contract as White in 12 moves. Pick the site on c5 or the factory on f5 and find a way to earn a permit.')
}

export function CoursePanel({ course, ru, t, menu, setup }: Props) {
  const { frame, exercise, stage, state, go, edit, back, finish, canPick } = course
  const { index, phase } = stage
  const { retry, selected, hint } = frame
  const locale = ru ? 0 : 1
  const standardTrial = index === 5 && stage.profile === 'standard'
  const comparison = phase === 'compare'
  const done = phase === 'done' || phase === 'workerTaken'
  const final = done && index === 6
  const profile = state.profile
  const practice = 'turns' in stage
  const origin = practice ? course.findPrevious(entry => !('turns' in entry.stage)) : undefined
  const solved = practice && (score(state,'white') > 0 || state.end?.winner === 'white')
  function practiceStart(mode: Profile) { go({index:6,phase:'practice',turns:[],profile:mode}) }
  const play = (mode:Profile) => <button className="ct-primary" onClick={() => setup(mode)}>
    {mode === 'standard' ? t('Играть в «Квартальный план»','Play Quarterly quota') : t('Играть в «Поручительство»','Play Sponsorship')}
  </button>
  const finishButton = <button onClick={() => { finish(); menu() }}>{t('Завершить обучение','Finish tutorial')}</button>
  const context = practice
    ? t('Практика','Practice') + ' · ' + stage.turns.length + '/' + practiceLimit + ' · ' + matchProfiles[profile === 'sponsor' ? 1 : 0].label[locale]
    : (index + 1) + '/' + exercises.length + ' · ' + (
      phase === 'workerAtRisk' ? t('Продолжение · ход чёрных','Same position · Black to move') :
      phase === 'capture' ? t('Новый пример · ход чёрных','New position · Black to move') :
      index === 5 && !comparison ? matchProfiles[standardTrial ? 0 : 1].label[locale] :
      index === 2 ? t('Новый пример · вы за чёрных','New position · play Black') :
      index === 0 ? t('Квартальный план · белые','Quarterly quota · White') :
      index === 1 || index === 6 || index === 4 ? t('Продолжение · белые','Same position · White') :
      t('Новый пример · белые','New position · White'))
  const title = practice ? practiceTitle(state,stage,t)
    : comparison ? t('Два режима на одной доске','Two modes, one board')
    : standardTrial ? t('Заявление без ладьи?','File without a rook?')
    : phase === 'workerAtRisk' ? t('Договор уже подписан', 'The contract is signed')
    : phase === 'workerTaken' ? t('Очко осталось', 'White keeps the point')
    : index === 1 && phase === 'reply' ? t('Заявление принято', 'Application filed')
    : index === 1 && phase === 'alternative' ? t('До проверки', 'Before approval')
    : index === 1 && done ? t('Первый договор', 'First contract')
    : phase === 'capture' ? t('Чёрные забирают заявителя','Black takes the applicant')
    : phase === 'delay' || phase === 'delayedReply' || phase === 'late' ? t('Если опоздать','A late reply')
    : exercise.title[locale]

  function message() {
    if ('turns' in stage) return practiceMessage(state,stage,frame,t)
    if (comparison) return t('На f5 уже есть договор ★. Пешки там нет, очко осталось. Для c5 по плану нужны печать и ладья. В «Поручительстве» их заменит пешка b4 с печатью. В живой очереди ладья тоже не нужна.',
      'The pawn is gone from f5. Its contract ★ still counts. Quarterly quota needs a permit and a rook for c5. With Sponsorship, the b4 permit holder can replace both and the waiting list needs no rook.')
    if (phase === 'workerAtRisk') return t('Белые отвели короля на b1. Чёрная пешка e6 по-прежнему может взять белую на f5. Изменится ли счёт после взятия?',
      'White moved the king to b1. The black pawn on e6 can still take the pawn on f5. Will that change the score?')
    if (phase === 'workerTaken') return t('Чёрные взяли работника на f5. Звезда исчезла вместе с пешкой, но договор уже засчитан. У белых по-прежнему 1/2.',
      'Black took the worker on f5. The star disappeared with the pawn, but the contract still counts. White keeps the point, 1/2.')
    if (phase === 'capture') return t('Белые подали заявление на f5. Чёрные могут взять заявителя ладьёй f8. Но у запасной пешки e4 уже есть печать. Посмотрите, чем рискуют чёрные.',
      'White has filed on f5. Black can take the applicant with the f8 rook. But the spare pawn on e4 already has a permit. See what Black risks.')
    if (phase === 'delay') return t('Вместо взятия белые отвели короля на b1. Право на мгновенный договор уже потеряно. Посмотрите, что изменится, если чёрные оставят ладью на заводе.',
      'White spent the reply moving the king to b1. The chance to sign straight away is gone. See what happens if Black leaves the rook at the factory.')
    if (phase === 'delayedReply') return t('Чёрный король ушёл на g8. Пешка e4 всё ещё может взять ладью на f5. Подпишет ли завод договор сразу?',
      'Black moved the king to g8. The e4 pawn can still take the rook on f5. Will the factory sign straight away?')
    if (phase === 'late') return t('Пешка взяла ладью на f5, но опоздала на ход. Теперь на заводе новое заявление (…). У чёрных снова есть ход, чтобы помешать.',
      'The pawn recaptured on f5 one turn too late. The dots (…) mark a new application. Black gets another chance to stop it.')
    if (phase === 'quiet') return t('Чёрные отвели короля. Обе пешки на месте, поручительство действует. После проверки белые получили второй договор и выиграли.',
      'Black moved the king away. Both pawns stayed in place. The sponsor secured White’s second contract and won the game.')
    if (phase === 'alternative') return exercise.alternative!.result[locale]
    if (standardTrial && done) return t('На c5 нет многоточия. У белых нет ладьи, у пешки нет печати. В «Квартальном плане» одной защиты с b4 мало для заявления. Счёт 1/2.',
      'No dots on c5. White has no rook and the pawn has no permit. Under Quarterly quota, protection from b4 alone can’t secure an application. Still 1/2.')
    if (done) return exercise.result[locale]
    if (phase === 'reply') return exercise.consequence![locale]
    if (standardTrial) return t('Пешка b4 с печатью защищает c5. Пойдите соседней пешкой на стройку. Хватит ли этой защиты в «Квартальном плане»?',
      'The b4 pawn has a permit and guards c5. Move the neighbouring pawn onto the site. Is that protection enough under Quarterly quota?')
    if (index === 1 && selected !== undefined && retry === square('d5')) return t('Пешка уже выбрана. На d5 уйдёт талон, а работы там нет. Найдите завод с белой табличкой.',
      'Your pawn is selected. Moving to d5 would spend the ticket where there’s no job. Find the factory with the white sign.')
    if (index === 6 && retry !== undefined && !hint) return t('Если потратить ответ на другой ход, место пропадёт. Кто уже имеет печать и может взять обидчика?',
      'Any other reply loses the place. Which pawn already holds a permit and can recapture?')
    return hint || retry !== undefined ? exercise.retry[locale] : exercise.prompt[locale]
  }

  return <section className="fms-course" data-exercise={index+1} data-phase={phase} data-profile={profile}>
    <p className="fms-count">{context}</p>
    <h2>{title}</h2>
    <p role="status">{message()}</p>
    <div className="fms-actions">
      {comparison && matchProfiles.map(option =>
        <button key={option.id} onClick={() => go({index,phase:'move',profile:option.id})}>{option.label[locale]}</button>)}
      {phase === 'capture' && <button className="ct-primary" onClick={() => go({index,phase:'move'})}>{t('Взять заявителя','Take applicant')}</button>}
      {phase === 'reply' && <button className="ct-primary" onClick={() => go({ ...stage, phase:'done' })}>
        {exercise.replyLabel?.[locale] ?? t('Показать ответ чёрных','Show Black’s reply')}
      </button>}
      {phase === exercise.alternative?.from && <button onClick={() => go({ ...stage,phase:'alternative' })}>
        {exercise.alternative.label[locale]}</button>}
      {phase === 'workerAtRisk' && <button className="ct-primary" onClick={() => go({index,phase:'workerTaken'})}>
        {t('Взять работника','Take the worker')}</button>}
      {phase === 'move' && index === 4 && <button onClick={() => go({ index,phase:'delay' })}>{t('Отложить взятие','Wait a turn')}</button>}
      {phase === 'delay' && <button onClick={() => go({index,phase:'delayedReply'})}>{t('Показать ответ чёрных','Show Black’s reply')}</button>}
      {phase === 'delayedReply' && <button onClick={() => go({index,phase:'late'})}>{t('Взять ходом позже','Recapture later')}</button>}
      {phase === 'reply' && index === 5 && <button onClick={() => go({index,phase:'quiet'})}>{t('Отвести короля','Move the king')}</button>}
      {phase === 'late' && <button className="ct-primary" onClick={() => go({index,phase:'move'})}>{t('Попробовать сразу','Try an immediate reply')}</button>}
      {(phase === 'alternative' || phase === 'quiet') && <button className="ct-primary" onClick={back}>{t('Вернуться к выбору','Back to the choice')}</button>}
      {phase === 'move' && !standardTrial && <button className="ct-text" onClick={() => edit({hint:!hint,retry:undefined})}>
        {hint ? t('К задаче','Task') : t('Подсказка','Hint')}
      </button>}
      {standardTrial && done && <>
        <button className="ct-primary" onClick={() => go({index,phase:'move',profile:'sponsor'})}>{t('Сравнить с поручительством','Try Sponsorship')}</button>
        <button onClick={() => practiceStart('standard')}>{t('Практика','Practice')}</button>
      </>}
      {done && !final && !standardTrial && <button className="ct-primary" onClick={() => go(nextExercise(index+1))}>
        {index === 2 || index === 1 || index === 3 ? t('Новый пример','New position') :
          index === 4 ? t('Сравнить режимы','Compare modes') : t('Продолжить','Continue')}
      </button>}
      {phase === 'done' && index === 1 && <button onClick={() => go({index,phase:'workerAtRisk'})}>
        {t('А если взять теперь?','What if Black takes now?')}</button>}
      {done && index === 1 && <span className="fms-next">{t('Дальше вы за чёрных. Счёт начнётся с 0/2.', 'Next, play Black in a new position at 0/2.')}</span>}
      {done && index === 2 && <span className="fms-next">{t('Теперь вы снова за белых.', 'You’ll switch back to White.')}</span>}
      {final && <>
        <button onClick={() => practiceStart(profile)}>{t('Практика с поручителем','Practise Sponsorship')}</button>
        <button onClick={() => practiceStart('standard')}>{t('Практика по плану','Practise Quarterly quota')}</button>
      </>}
      {phase === 'respond' && <button className="ct-primary" onClick={() => go({...stage,phase:'practice'})}>{t('Ответ чёрных','Black’s reply')}</button>}
      {practice && !solved && phase === 'practice' && <>
        {canPick && <button onClick={() => edit({hint:!hint})}>{hint ? t('К задаче','Task') : t('Подсказка','Hint')}</button>}
        {!!stage.turns.length && <button onClick={() => practiceStart(profile)}>{t('Повторить практику','Retry practice')}</button>}
      </>}
      {origin && <button onClick={() => course.advance(origin)}>{t('К уроку','Back to lesson')}</button>}
      {(final || solved) && <>{play(profile)}{final && play('standard')}{finishButton}</>}
      {standardTrial && done && play('standard')}
    </div>
  </section>
}
