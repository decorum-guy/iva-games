import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { LessonNav, type useLessonJournal } from '@iva-games/chess-guide/lesson'
import { ChessCameraControl, useBoardView } from '@iva-games/chess-table/camera'
import { ABILITIES, energyBankSize, transition, type Action } from '../core'
import { ABILITY_PRACTICE, BASIC_LESSON_COUNT, QUICK_LESSONS, type PracticeMode } from '../tutorial/quickTeaching'
import {
  accepts, actionsFor, comparison, destination, practiceModes, quickFrame, quickScene, type QuickFrame,
} from '../tutorial/quickCourse'
import { Board2D } from './Board2D'
import type { Board3DProps } from './Board3D'
import { Capacitors } from './Capacitors'
import { PieceIcon } from './PieceIcon'
import { abilityName, pieceName, type Language } from './i18n'
import { sceneTiming, type BoardMotion } from './motion'
import type { OverdriveAudio } from './audio'
import { practiceText, quickLessonText } from './quickLessonText'
import './quick-tutorial.css'
import { boardTargetKinds } from './boardMarkers'

interface Props {
  language: Language
  reduced: boolean
  audio: OverdriveAudio
  onClose(resumeGame?: boolean): void
  onLanguage(): void
  onSetup(mode: 'bot' | 'friends'): void
  canReturn: boolean
  journal: ReturnType<typeof useLessonJournal<QuickFrame>>
  initialView: '2d' | '3d'
  renderVolume(props: Board3DProps, onFailure: () => void): ReactNode
}

export function QuickTutorial({ language, reduced, audio, onClose, onLanguage, onSetup, canReturn,
  journal, initialView, renderVolume }: Props) {
  const { frame } = journal
  const { track, index, selected, power, practiceMode, flipped = false } = frame
  const { host, view, toggle, fallback } = useBoardView(frame.view ?? initialView, view => journal.edit({ view }))
  const { initial, state, step, status, response, won } = useMemo(() => quickScene(frame), [frame])
  const [arenaReady, setArenaReady] = useState(false)
  const [motion, setMotion] = useState<BoardMotion | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const serial = useRef(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const root = useRef<HTMLElement>(null)
  const t = (ru: string, en: string) => language === 'ru' ? ru : en
  const ready = status === 'ready'
  const practice = track === 'abilities', challenge = track === 'challenge'
  // A visit to the piece library can include several moves. Keep one
  // direct route back to the exercise, without losing the individual steps.
  const interrupted = practice ? journal.findPrevious(old => old.track !== 'abilities') : undefined
  const basics = track === 'quick' && index < BASIC_LESSON_COUNT
  const bank = energyBankSize(state.rulesVersion)
  const form = state.forms.white
  const piece = state.pieces.find(item => item.id === selected)
  const hasForm = !!piece && form?.pieceId === piece.id
  const mode = power === 'impulse' && hasForm ? 'form' : power
  const actions = useMemo(() => ready ? actionsFor(state) : [], [ready, state])
  const correct = actions.filter(a => a.pieceId === selected && a.mode === mode && accepts(frame, step, a))
  const other = !practice ? comparison(step) : null
  const attempt = ready && step?.blockedAttempt === true && mode === step.expected.mode && selected === step.expected.pieceId
  const targets = correct.map(action => destination(action, state))
  const source = initial.pieces.find(p => p.id === step?.expected.pieceId)
  const ability = practice && source ? ABILITIES[source.type] : undefined
  const focusSquares = ready && step && source ? [source.square, ...(step.focusSquares ?? [])]
    : challenge && (frame.hint || won || frame.weak) ? ['b2', 'c3', 'h8'] : []
  const current = step?.id ?? 'challenge'
  const chargeOwner = current === 'battery-check' ? 'black' : 'white'
  const showCounter = practice ? practiceMode !== 'impulse' : ['activate', 'free', 'expire'].includes(current) && status !== 'alternative'
  const remaining = form?.remainingTurns ?? (ready && step?.expected.mode === 'activate' ? 3 : 0)
  const stepCount = practice ? ABILITY_PRACTICE.length : basics ? BASIC_LESSON_COUNT : QUICK_LESSONS.length - BASIC_LESSON_COUNT + 1
  const stepNumber = challenge ? stepCount : index + 1 - (practice || basics ? 0 : BASIC_LESSON_COUNT)
  const progress = practice ? t('Приёмы фигур', 'Piece abilities')
    : basics ? t('Ходы фигур', 'Piece moves') : t('Заряд и усиления', 'Energy and power')

  // Only the visual effect has a timer. The engine step is already persisted,
  // and a response is always a separate deliberate action.
  function stop() {
    serial.current++
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    setMotion(null)
    audio.stop()
  }
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); audio.stop() }, [audio])
  useLayoutEffect(() => { heading.current?.focus({ preventScroll: true }) }, [track, index])
  function moveTo(next: QuickFrame) {
    stop()
    journal.advance({ view: frame.view, flipped: frame.flipped, ...next })
  }
  const loadAbility = (i: number, m: PracticeMode) => moveTo(quickFrame('abilities', i, m))
  const loadQuick = (i: number) => moveTo(i < QUICK_LESSONS.length ? quickFrame('quick', i) : quickFrame('challenge', 0))
  function animate(action: Action, next: QuickFrame) {
    moveTo(next)
    const result = transition(state, action)
    const duration = sceneTiming(result.events, reduced).duration
    audio.playEvents(result.events, bank)
    if (!duration || reduced) return
    const id = serial.current
    setMotion({ id, before: state, after: result.state, events: result.events, startedAt: performance.now(), duration })
    timer.current = setTimeout(() => {
      if (id !== serial.current) return
      timer.current = null
      setMotion(null)
    }, duration)
  }
  function play(action: Action) {
    const next = { ...frame, miss: false, action }
    if (step?.blockedAttempt && action.type === 'ability') moveTo(next)
    else animate(action, next)
  }
  function onSquare(square: string) {
    if (!ready || motion) return
    const action = correct.find(a => destination(a, state) === square)
    if (action) { play(action); return }
    if (attempt && step && destination(step.expected, state) === square) { play(step.expected); return }
    const found = state.pieces.find(p => p.square === square)
    if (found?.side === 'white' && (!practice || found.id === source?.id)) {
      journal.edit({ selected: found.id, miss: !challenge && found.id !== source?.id,
        power: practice || selected === found.id ? power : 'normal' })
    } else journal.edit({ miss: true })
  }

  const copy = ability ? practiceText[ability][language]
    : track === 'quick' ? quickLessonText[QUICK_LESSONS[index].id][language] : undefined
  let title = copy?.[0] ?? t('Мат за один ход', 'Mate in one')
  let message = copy ? copy[ready ? 1 : 2] : ''
  if (challenge) {
    if (won) {
      title = t('Мат через пешку', 'Mate through a pawn')
      message = t('Было 1. За коня получили 2, и слон тут же дал шах через свою пешку. Коня для защиты больше нет. За новый шах ещё 2. Итого 5.',
        'You had 1. Taking the knight earned 2 and powered a bishop check through your pawn. The knight is gone, so there is no defence. The fresh check adds 2 more for a total of 5.')
    } else if (frame.weak) message = t('То же взятие с пустой шкалой. Двух делений мало. Своя пешка закрывает диагональ, шаха нет.',
      'Same capture from an empty meter. Two points are not enough. Your pawn still blocks the diagonal, so there is no check.')
    else if (status === 'opponent') message = t('Пешка открыла слона. Синим остался один ответ на шах. Проверьте, как защитится конь.',
      'The pawn cleared the bishop’s line. Blue has one reply to check. See how the knight defends.')
    else if (frame.reply) message = t('Конь взял слона и снял шах. Вернитесь к задаче. Как лишить синих этого защитника?',
      'The knight took your bishop and ended the check. Go back to the puzzle. Can you remove that defender?')
    else if (status === 'retry') message = t('Синий король вне шаха. Вернитесь и поищите взятие, которое даст заряд другой фигуре.',
      'The blue king is safe. Go back and look for a capture that powers another piece.')
    else message = frame.hint
      ? t('Одно деление уже есть. За коня дадут ещё два. Что сможет слон, когда заполнится банка?', 'You have 1 energy. A knight is worth 2. What can your bishop do with a full bank?')
      : t('Новый пример. Ход белых. Поставьте мат обычным ходом. Энергией за взятие сразу могут пользоваться все ваши фигуры.',
        'New position. White to move. Give mate with a normal move. A capture powers your whole army immediately.')
  } else if (status === 'alternative') {
    if (frame.weak) message = t('Та же диагональ при двух делениях. Слон не может бить через коня, король вне шаха. Вернитесь к полному заряду.',
      'Same diagonal with just 2 energy. The bishop cannot attack through the knight. Your king is safe. Go back to the full bank.')
    else if (current === 'activate') message = t('Тот же таран за 3. Одна банка осталась, но следующий приём снова придётся оплачивать.',
      'The same Ram for 3. One bank remains, but the next ability will cost energy again.')
    else if (current === 'ram-edge') message = t('Взяли пешку и дали шах по вертикали h. За пешку +1, за новый шах +2. Обе банки полны.',
      'The rook took the pawn and checked along the h-file. The pawn earned 1, the new check 2. Both banks are full.')
    else message = t('Обычное взятие убрало коня и принесло 2 деления. Теперь их 5. Вернитесь и посмотрите, чем отличается таран.',
      'A normal capture removed the knight and earned 2 energy. You now have 5. Go back to compare Ram.')
  } else if (frame.reply) {
    message = current === 'activate'
      ? t('Синие продвинули пешку к превращению. Ответ не уменьшил срок форсажа. У ладьи по-прежнему два хода.',
        'Blue advanced a pawn towards promotion. The reply used none of your Overdrive time. The rook still has two turns.')
      : t('Синяя пешка продвинулась ещё на клетку. На счётчике всё ещё один ваш ход.',
        'The blue pawn advanced again. Your counter still shows one turn.')
  } else if (ready && !practice && step && step.expected.mode !== 'normal' && mode === step.expected.mode) {
    message = current === 'ram-edge'
      ? t('Попробуйте сдвинуть пешку. За целью уже край доски.', 'Try to push the pawn. The board ends right behind it.')
      : current === 'ram-chain'
        ? t('Нажмите на первую фигуру в ряду. Таран подтолкнёт и стоящего за ней коня.', 'Pick the first piece in the line. Ram will push the knight behind it too.')
        : t('Коснитесь коня на линии ладьи. Она займёт его место и оттеснит на одно поле.', 'Select the knight in the rook’s path. The rook will push it one square and take its place.')
  } else if (ready && current === 'activate' && power === 'impulse') {
    message = t('«Импульс» даёт один таран. Для серии переключитесь на «Форсаж» или сравните расходы ниже.',
      'Impulse buys one Ram. For a series choose Overdrive, or compare the costs below.')
  }
  if (frame.miss && ready) {
    if (challenge) message = t('Выберите белую фигуру. Точки показывают доступные поля, кольца — взятия. Найдите мат.', 'Select a white piece. Dots show moves, rings show captures. Find mate.')
    else if (current === 'battery-check') message = t('Сохраните короля на месте. Между конём и королём осталось одно поле для второй преграды.', 'Keep the king in place. There is one square between the knight and king for a second blocker.')
    else if (source && selected !== source.id) message = t('Сейчас нужна другая фигура. ', 'Try a different piece. ') + message
    else message = t('Этот ход не решает задачу. ', 'That move misses the goal. ') + message
  }
  const close = () => { stop(); onClose() }
  const back = () => { stop(); journal.back() }
  const board = {
    state, selected: ready ? selected : null, targets, targetKinds: boardTargetKinds(state, correct),
    focusSquares, onSquare, flipped, motion, reduced,
  }
  return <section className="od-quick-tutorial" ref={root} role="dialog" aria-modal="true"
    aria-label={t('Обучение Форсажу', 'Overdrive tutorial')}
    data-step={current} data-track={track} data-status={status} data-turn={state.turnSerial} data-attempt={attempt}
    onKeyDown={event => {
      if (event.key === 'Escape') { event.stopPropagation(); close() }
      if (event.key === 'Tab') {
        const controls = [...(root.current?.querySelectorAll<HTMLElement>('button:not(:disabled),[tabindex="0"]') ?? [])]
        const first = controls[0], last = controls.at(-1)
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
      }
    }}>
    <header className="od-quick-header">
      <div><b>OVERDRIVE</b><span>{t('Обучение на доске', 'Learn on the board')}</span></div>
      <LessonNav game="overdrive" ru={language === 'ru'} back={journal.canBack ? back : undefined}
        restart={() => { stop(); journal.restart() }} leave={close} failed={journal.failed}/>
    </header>
    <div className="od-quick-layout">
      <div className="od-quick-arena">
        <div className="od-quick-energy">
          <span>{chargeOwner === 'white' ? t('Ваш заряд', 'Your energy') : t('Заряд синих', 'Blue energy')}</span>
          <Capacitors energy={state.energy[chargeOwner]} bank={bank} language={language}/>
          <div className="od-quick-views">
            {view === '3d' && <ChessCameraControl ru={language === 'ru'} />}
            <button type="button" aria-label={t('Перевернуть доску', 'Flip board')} onClick={() => journal.edit({ flipped: !flipped })}>↻</button>
            <button type="button" onClick={toggle}>{view === '3d' ? '2D' : '3D'}</button>
          </div>
        </div>
        <div ref={host} className={'od-quick-board-space od-board-host' + (view === '3d' ? ' is-3d' : '')}
          data-army={view === '3d' && arenaReady ? 'ready' : undefined}>
          {view === '3d' && renderVolume({ ...board, playback: null, onArenaMounted: setArenaReady }, fallback)}
          <Board2D {...board} language={language} inputDisabled={!ready || !!motion}
            lessonTarget={ready && step && (attempt || correct.length === 1) ? destination(step.expected, initial) : undefined}
            accessibleOnly={view === '3d' && arenaReady}/>
        </div>
        {showCounter && <div className="od-quick-timer" data-remaining={remaining}
          aria-label={t('Осталось своих ходов в форсаже — ', 'Overdrive turns left — ') + remaining}>
          <strong>{remaining ? t('Свои ходы', 'Your turns') : t('Форсаж закончился', 'Overdrive ended')}</strong>
          <div>{[1, 2, 3].map(value => <span aria-hidden="true" key={value} className={value <= remaining ? 'live' : ''}>{value <= remaining ? '●' : '○'}</span>)}</div><b>{remaining}/3</b>
        </div>}
      </div>
      <div className="od-quick-guide">
        <div className="od-quick-progress"><span>{progress}</span><b>{stepNumber}/{stepCount}</b></div>
        {practice && <div className="od-quick-pieces" role="group" aria-label={t('Выберите фигуру', 'Choose a piece')}>
          {ABILITY_PRACTICE.map((fixture, i) => {
            const type = fixture.state.pieces.find(item => item.id === fixture.expected.pieceId)!.type
            return <button key={fixture.id} type="button" aria-label={pieceName(type, language) + ' · ' + abilityName(ABILITIES[type], language)}
              aria-pressed={index === i} onClick={() => loadAbility(i, practiceMode)}>
              <PieceIcon type={type} size={36}/><span>{pieceName(type, language)}</span>
            </button>
          })}
        </div>}
        <h1 ref={heading} tabIndex={-1}>{title}</h1>
        {practice && <div className="od-power-switch" role="group" aria-label={t('Заряд для упражнения', 'Practice energy')}>
          {practiceModes.map(option => <button key={option} type="button" aria-pressed={practiceMode === option}
            onClick={() => loadAbility(index, option)}>
            <span>{option === 'impulse' ? t('Импульс', 'Impulse') : option === 'activate' ? t('Форсаж', 'Overdrive') : t('В форме', 'In form')}</span>
            <b>{option === 'impulse' ? bank : option === 'activate' ? bank * 2 : 0}</b>
          </button>)}
        </div>}
        <p className="od-quick-instruction" role="status">{message}</p>
        {ready && track === 'quick' && step && step.expected.mode !== 'normal' && <div className="od-power-switch" role="group" aria-label={t('Режим хода', 'Move mode')}>
          <button type="button" disabled={!piece} aria-pressed={power === 'normal'} onClick={() => journal.edit({ power: 'normal', miss: false })}><span>{t('Ход', 'Move')}</span><b>0</b></button>
          <button type="button" disabled={!piece || (!hasForm && state.energy.white < bank)} aria-pressed={power === 'impulse'} onClick={() => journal.edit({ power: 'impulse', miss: false })}><span>{hasForm ? t('Приём', 'Ability') : t('Импульс', 'Impulse')}</span><b>{hasForm ? 0 : bank}</b></button>
          <button type="button" disabled={!piece || state.energy.white < bank * 2} aria-pressed={power === 'activate'} onClick={() => journal.edit({ power: 'activate', miss: false })}><span>{t('Форсаж', 'Overdrive')}</span><b>{bank * 2}</b></button>
        </div>}
        {ready && other && <button type="button" className="od-secondary" onClick={() => play(other)}>
          {current === 'activate' ? t('А если за 3?', 'What if I spend 3?') : t('А если просто взять?', 'Try a normal capture')}</button>}
        {ready && current === 'battery-check' && <button type="button" className="od-secondary"
          onClick={() => moveTo({ ...frame, miss: false, weak: true })}>{t('У синих только 2', 'Give Blue just 2')}</button>}
        {status === 'opponent' && response && <button type="button" className="od-primary" disabled={!!motion}
          onClick={() => animate(response, { ...frame, reply: true })}>{t('Показать ответ синих', 'Show Blue’s reply')}</button>}
        {status === 'review' && <button type="button" className="od-primary od-quick-next" disabled={!!motion}
          onClick={() => loadQuick(index + 1)}>{current === 'expire' ? t('Решить задачу', 'Try the puzzle') : t('Дальше', 'Next')}</button>}
        {challenge && ready && !frame.hint && <button type="button" className="od-secondary"
          onClick={() => moveTo({ ...frame, hint: true, miss: false })}>{t('Подсказка', 'Hint')}</button>}
        {status === 'retry' && frame.reply && <button type="button" className="od-secondary"
          onClick={() => moveTo(quickFrame('challenge', 0))}>{t('К задаче', 'Retry puzzle')}</button>}
        {won && <div className="od-quick-options">
          <button type="button" className="od-secondary" onClick={() => moveTo({ ...frame, weak: true })}>{t('А с нуля?', 'Start with zero?')}</button>
          {canReturn && <button type="button" className="od-primary" onClick={() => { stop(); journal.finish(); onClose(true) }}>{t('Вернуться к игре', 'Return to game')}</button>}
          <button type="button" className="od-secondary" onClick={() => { stop(); onSetup('bot') }}>{t('С ИИ', 'With AI')}</button>
          <button type="button" className="od-secondary" onClick={() => { stop(); onSetup('friends') }}>{t('С другом', 'With a friend')}</button>
        </div>}
        {practice && status === 'complete' && <button type="button" className="od-secondary" onClick={() => loadAbility(index, practiceMode)}>{t('Повторить приём', 'Try again')}</button>}
        {basics && ready && <button type="button" className="od-quick-skip" onClick={() => loadQuick(BASIC_LESSON_COUNT)}>{t('Ходы знаю — к усилениям', 'I know chess — show abilities')} →</button>}
      </div>
    </div>
    <footer className="od-quick-footer">
      {interrupted
        ? <button type="button" onClick={() => { stop(); journal.advance(interrupted) }}>{t('К уроку', 'Back to lesson')}</button>
        : (basics || practice) && <button type="button" onClick={() => loadQuick(BASIC_LESSON_COUNT)}>{t('К усилениям', 'Energy course')}</button>}
      {!basics && <button type="button" onClick={() => loadQuick(0)}>{t('Обычные ходы', 'Ordinary chess moves')}</button>}
      {!practice && <button type="button" onClick={() => loadAbility(0, 'impulse')}>{t('Приёмы всех фигур', 'All piece abilities')}</button>}
      <button type="button" onClick={onLanguage}>{language === 'ru' ? 'English' : 'Русский'}</button>
    </footer>
  </section>
}
