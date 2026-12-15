import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { name, opposite, sign } from '@chess-2/engine-sdk/geometry'
import type { Side } from '@chess-2/engine-sdk/geometry'
import { TutorialEntry } from '@iva-games/chess-guide/tutorial'
import { Board } from '@iva-games/chess-table/board'
import { BoardTools, Header, Player, Table, TableIcon, colorName } from '@iva-games/chess-table/controls'
import { useOpenMatch } from '@iva-games/chess-table/open-match'
import { LessonNav, useLessonField, useLessonJournal } from '@iva-games/chess-guide/lesson'
import { read } from '@iva-games/chess-table/room'
import { playSound, unlockSound } from '@iva-games/chess-table/sound'
import {
  apply, completedRefillRounds, createMatch, deportationOpen, enteredReserve, Envoy, envoySquare, gateThreats, gates, isProfile, moveCost, moves,
  openGates, pendingPermit, permitPrice, profileOf, REFILL_ROUNDS, reserveGate, reserveOpen, RESERVE_OPENS_AT, samePassageMove, usedPass, valid,
} from '../core/rules'
import type { PassageMove, State } from '../core/rules'
import { exercises, first, legacyFrames, lessonState, progressKey, restoreProgress } from './lesson'
import type { Progress } from './lesson'
import { diplomatPortrait, drawFrame, theme } from './theme'
import { RuleBook, endText, matchProfiles, passAmount, pieceName } from './text'

const spec = {
  theme, create: createMatch, valid, apply,
  profiles: {
    options: matchProfiles,
    create: (profile: string, previous?: State) => createMatch(isProfile(profile) ? profile : 'standard', previous),
    current: profileOf,
  },
  worker: () => new Worker(new URL('../core/worker.ts', import.meta.url), { type: 'module' }),
}

type PaidMove = 'permit' | 'deportation'
const paymentFor = (move: PassageMove): PaidMove | undefined =>
  move.priorityEntry ? 'permit' : move.deportation ? 'deportation' : undefined

export function App() {
  const match = useOpenMatch(spec)
  const { page, pref, t } = match
  const learning = page === 'lesson'
  const journal = useLessonJournal<Progress>('right-of-passage',first,restoreProgress,
    () => legacyFrames(read(progressKey,null)))
  const { frame:stage, resume:progress } = journal
  const [selected, setSelected] = useLessonField(journal,learning,'selected',undefined)
  const [promotion, setPromotion] = useState<PassageMove[]>()
  const [payment, setPayment] = useLessonField(journal,learning,'payment',undefined)
  const [retry, setRetry] = useLessonField(journal,learning,'retry',false)
  const [immunityNotice, setImmunityNotice] = useState(false)
  const boardArea = useRef<HTMLDivElement>(null)
  const promotionPanel = useRef<HTMLDivElement>(null)
  const refocusBoard = useRef(false)
  const exercise = exercises[stage.index]
  const lesson = useMemo(() => lessonState(stage), [stage])
  const state = learning ? lesson : match.state
  const { position, end, ply, history, passes } = state
  const { board, turn } = position
  const canPick = learning ? stage.phase === 'move' : match.playable
  const last = history.at(-1)
  const language = pref.ru ? 0 : 1
  const title = t('Дипломат', 'Diplomat')
  const flipped = learning ? !!stage.flipped : match.flipped
  const bottom = flipped ? 'black' : 'white'
  const profile = profileOf(state)
  const permit = permitPrice(state)
  const deportationAfter = state.rules?.deportationAfter
  const reserve = profile === 'reserve' ? reserveOpen(state) ? 'open' : 'closed' : undefined
  const legal = useMemo(() => moves(state), [state])
  const selectedMoves = canPick && selected !== undefined && !promotion
    ? legal.filter(move => move.from === selected && (!learning ||
      exercise.answers.some(answer => samePassageMove(answer, move))))
    : []
  const canPermit = selectedMoves.some(move => move.priorityEntry)
  const canDeport = selectedMoves.some(move => move.deportation)
  const choices = selectedMoves.filter(move => paymentFor(move) === payment)
  const jumps = choices.filter(move => usedPass(position, move))
  const exits = (['white', 'black'] as const).flatMap(side => {
    const at = envoySquare(position, side)
    return openGates(state, side).includes(at) ? [{
      at, side, covered: gateThreats(position, at, opposite(side)),
      pending: pendingPermit(state) === side,
      mustEnter: reserve === 'open' && at === reserveGate[side] && !enteredReserve(state, side),
    }] : []
  })

  const startTutorial = journal.begin
  function setLesson(next: Progress) {
    journal.advance({...next,flipped:stage.flipped})
  }
  function tutorialButton() {
    return <TutorialEntry game="right-of-passage" language={pref.ru ? 'ru' : 'en'} resume={!!progress}
      onStart={() => match.startTutorial(startTutorial)}>
      <TableIcon name="lesson" />
      {progress ? t('Продолжить обучение', 'Resume tutorial') : t('Обучение', 'Tutorial')}
    </TutorialEntry>
  }

  useEffect(() => {
    if (learning) return
    setSelected(undefined)
    setPromotion(undefined)
    setPayment(undefined)
    setRetry(false)
    setImmunityNotice(false)
  }, [page, state.ply, end, stage.index, match.room.seat?.roomId])
  useLayoutEffect(() => {
    if (promotion) promotionPanel.current?.focus({ preventScroll: true })
    else if (refocusBoard.current) {
      refocusBoard.current = false
      boardArea.current?.querySelector<HTMLElement>('.ct-stage')?.focus({ preventScroll: true })
    }
  }, [promotion])
  useEffect(() => {
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (promotion) refocusBoard.current = true
      setPromotion(undefined)
      setSelected(undefined)
      setPayment(undefined)
      setRetry(false)
      setImmunityNotice(false)
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [promotion, learning, journal])
  const heard = useRef({ page, ply, ended: !!end, lesson: stage.index })
  useEffect(() => {
    const before = heard.current
    if (match.active && before.page === page && (!learning || before.lesson === stage.index)) {
      if (end && !before.ended) playSound(theme, 'result', pref.sound)
      else if (last && ply > before.ply) {
        playSound(theme, last.pass || paymentFor(last.move) || last.refill ? 'ability' : last.captured ? 'capture' : 'move', pref.sound)
      }
    }
    heard.current = { page, ply, ended: !!end, lesson: stage.index }
  }, [end, last, learning, match.active, page, ply, pref.sound, stage.index])

  function finishMove(move: PassageMove) {
    const answer = learning ? exercise.answers.findIndex(candidate => samePassageMove(candidate, move)) : 0
    if (learning && answer >= 0) {
      setLesson({index:stage.index,cheap:stage.cheap,answer,phase:exercise.reply ? 'reply' : 'done'})
      return
    }
    if (answer < 0) {
      setRetry(true)
      return
    }
    setSelected(undefined)
    setPromotion(undefined)
    setPayment(undefined)
    setRetry(false)
    match.submit({ kind: 'move', move })
  }
  function pick(at: number) {
    if (!canPick || promotion) return
    unlockSound(pref.sound)
    setImmunityNotice(!learning && selected !== undefined && board[at] === -sign(turn) * Envoy)
    const matching = choices.filter(move => move.to === at)
    if (matching.length) {
      if (matching.length > 1) setPromotion(matching)
      else finishMove(matching[0])
      return
    }
    if (at === selected) {
      setSelected(undefined)
      setPayment(undefined)
      setRetry(false)
    } else if (board[at] * sign(turn) > 0 && (!learning || at === exercise.answers[0].from)) {
      setSelected(at)
      setPayment(undefined)
      setRetry(false)
    } else if (learning) {
      setRetry(true)
    } else {
      setSelected(undefined)
      setPayment(undefined)
    }
  }

  function paymentButton(kind: PaidMove, label: string) {
    return <button className="rp-permit" aria-pressed={payment === kind} onClick={() => {
      setPayment(active => active === kind ? undefined : kind)
      setRetry(false)
    }}>{label}</button>
  }
  function diplomaticActions() {
    return <>
      {canPermit && permit !== undefined && paymentButton('permit', t('Допуск · ', 'Permit · ') + passAmount(permit, t))}
      {canDeport && paymentButton('deportation', t('Депортация · 5 пропусков', 'Deportation · 5 passes'))}
    </>
  }

  function player(side: Side) {
    const team = colorName(side, t)
    return <Player side={side} title={match.label(side)} active={match.active && turn === side && !end}>
      <span className="rp-ticket" data-testid={'passes-' + side}
        aria-label={team + ' · ' + t('пропусков ', 'passes ') + passes[side]}
        title={t('Пропуски', 'Passes') + ' · ' + team}>
        <i aria-hidden="true" />{passes[side]}
      </span>
    </Player>
  }
  function lessonPanel() {
    const {index,phase,answer,cheap,hint} = stage
    const final = index === exercises.length - 1
    const move = phase === 'move'
    const unpaid = index === 4 && answer === 1
    const context = (index+1) + '/' + exercises.length + ' · ' + (index === 2 ? t('Новый пример · чёрные','New position · Black')
      : index === 4 ? matchProfiles[cheap ? 1 : 0].label[language]
      : index === 0 ? t('Два выхода · белые','Two exits · White') : t('Новый пример · белые','New position · White'))
    const message = phase === 'quiet' ? t('Чёрный посол ушёл с e8. Ладья осталась на h6 и не атакует g8. Белые удержали выход и выиграли.',
      'Black moved the envoy from e8. The h6 rook never covered g8, so White held the exit and won.') :
      move && (retry || hint) ? exercise.retry[language] :
      move && index === 4 && selected !== undefined && !payment ? t('Простой шаг бесплатный, но ладья сорвёт проход. Включите допуск перед входом. Цифра на выходе покажет полную цену.',
        'An ordinary step is free, but the rook can stop you. Switch on a permit before entering. The number on the exit shows the total cost.') :
      move && index === 4 && cheap ? t('Та же позиция. В этом режиме шаг с допуском стоит 2 пропуска, прыжок — 3. Войдите под защитой допуска и проверьте остаток.',
        'Same position. Here a step with a permit costs 2 passes and a jump costs 3. Use a permit to enter and check how many passes you keep.') :
      move ? exercise.prompt[language] :
      unpaid && phase === 'reply' ? t('Белые вошли бесплатно. У чёрных остался ход, чтобы взять выход под бой.',
        'White entered for free. Black has one chance to attack the exit.') :
      unpaid ? t('Ладья атаковала выход. Без допуска посол в безопасности, но победы нет. Чтобы получить допуск, надо выйти и войти снова.',
        'The rook attacked the exit. Without a permit the envoy is safe but cannot win here. Leave and re-enter to use a permit.') :
      phase === 'reply' && cheap ? t('За шаг списаны два пропуска, один остался. Чёрным по-прежнему нужны две атаки, чтобы сорвать проход.',
        'You paid two and kept one pass. Black still needs two attackers to stop you.') :
      phase === 'reply' ? exercise.consequence![language] : exercise.result[language]
    return <section className="rp-course" data-exercise={index+1} data-phase={phase} data-profile={profile}>
      <p className="rp-lesson-count">{context}</p>
      <h2>{exercise.title[language]}</h2>
      <p role="status">{message}</p>
      <div className="ct-actions">
        {diplomaticActions()}
        {move && final && selected === undefined && <button onClick={() => journal.edit({hint:!hint,retry:false})}>
          {hint ? t('К задаче','Task') : t('Подсказка','Hint')}
        </button>}
        {index === 4 && (phase === 'done' || move && selected === undefined) &&
          <button onClick={() => setLesson({index,phase:'move',cheap:!cheap})}>{cheap
            ? t('Сравнить с базовым','Try Two exits')
            : t('Допуск за два пропуска','Two-pass permit')}</button>}
        {phase === 'reply' && <button className="ct-primary" onClick={() => setLesson({ ...stage, phase:'done' })}>
          {t('Показать ответ чёрных', 'Show Black’s reply')}
        </button>}
        {index === 0 && phase === 'reply' && <button onClick={() => setLesson({index,phase:'quiet'})}>
          {t('А если уйдёт посол?', 'What if the envoy moves?')}
        </button>}
        {phase === 'quiet' && <button onClick={journal.back}>{t('К ответу чёрных','Compare replies')}</button>}
        {phase === 'done' && !final && <button className="ct-primary"
          onClick={() => setLesson({ index:index+1,phase:'move' })}>{t('Следующее упражнение','Next exercise')}</button>}
        {phase === 'done' && final && <>
          <select aria-label={t('Правила партии','Game rules')} value={stage.destination ?? 'standard'}
            onChange={event => { if (isProfile(event.target.value)) journal.edit({destination:event.target.value}) }}>
            {matchProfiles.map(p => <option key={p.id} value={p.id}>{p.label[language]}</option>)}
          </select>
          <button className="ct-primary" onClick={() => match.openNewGame(stage.destination ?? 'standard')}>
            {t('Новая партия','New game')}
          </button>
          <button onClick={() => {journal.finish(); match.menu()}}>{t('Завершить обучение','Finish tutorial')}</button>
        </>}
      </div>
    </section>
  }

  const firstAnswer = exercise.answers[0]
  const hint = learning && stage.phase === 'move' && (!exercise.discover || stage.hint)
    ? selected === undefined ? [firstAnswer.from] : exercise.discover ? [] : [firstAnswer.to]
    : []
  const cells = board.map((piece, at) => {
    const gate = gates.white.includes(at) ? 'white' : gates.black.includes(at) ? 'black' : null
    const standby = reserve && (reserveGate.white === at || reserveGate.black === at)
    const jump = jumps.some(move => move.to === at)
    const paid = choices.find(move => move.to === at && paymentFor(move))
    const description = piece ? colorName(piece > 0 ? 'white' : 'black', t) + ' · ' + pieceName(piece, t) +
      (Math.abs(piece) === Envoy ? t(' · дипломатический иммунитет', ' · diplomatic immunity') : '') : undefined
    const gateLabel = gate === 'white' ? t('выход белых', 'White exit') : gate === 'black' ? t('выход чёрных', 'Black exit') : ''
    const standbyLabel = !standby ? '' : reserve === 'open'
      ? t('запасной выход открыт', 'reserve exit open') : t('запасной выход ещё закрыт', 'reserve exit still closed')
    const portrait = diplomatPortrait(piece, flipped)
    return {
      piece, description, portrait,
      tag: paid ? String(moveCost(state, paid)) : jump ? '↟' : standby ? reserve === 'open' ? '◇' : '·' : undefined,
      tagLabel: [gateLabel, standbyLabel, paid
        ? (paid.deportation ? t('Депортация. Расход ', 'Deportation. Cost ') : t('Допуск. Расход ', 'Permit. Cost ')) + moveCost(state, paid)
        : jump ? t('прыжок за один пропуск', 'jump for one pass') : ''].filter(Boolean).join(' · ') || undefined,
    }
  })

  const help = <><div className="ct-menu">{tutorialButton()}</div><RuleBook t={t} rules={state.rules} permit={permit} /></>
  const entry = match.entry('right-of-passage', t('Гонка двух послов', 'The envoy race'),
    t('Дипломатический иммунитет защищает посла от взятия. Проведите его к выходу на дальнем краю и удержите клетку до своего следующего хода.',
      'Diplomatic immunity protects your envoy from capture. Guide it to an exit on the far edge and hold the square until your next turn.'),
    help, startTutorial, !!progress)
  const rounds = completedRefillRounds(ply)
  const matchProfile = matchProfiles.find(option => option.id === profile)!
  const panel = entry ?? (learning ? lessonPanel() : <>
    <div role="status" data-testid="match-status" data-ply={ply} data-turn={turn}>
      <h2>{end ? (end.winner ? (end.winner === 'white' ? t('Белые выиграли', 'White wins') : t('Чёрные выиграли', 'Black wins'))
        : t('Ничья', 'Draw')) : t('Ход', 'Turn') + ' · ' + colorName(turn, t)}</h2>
      {end && <p>{endText(end, t)}</p>}
      {!end && profile !== 'standard' && <p className="rp-match-profile">{matchProfile.label[language]}</p>}
      {!end && exits.map(({ at, side, covered, pending, mustEnter }) => <p className="rp-exit-status" key={side}
        data-covered={covered > 0}>
        {colorName(side, t)} · {name(at)} · {mustEnter ? t('нужно сойти и войти снова', 'step off and enter again')
          : pending ? t('допуск действует до ответа', 'permit active until the reply')
          : covered ? t('выход под боем', 'exit under attack') : t('выход удерживается до ответа соперника', 'exit held until the opponent replies')}
      </p>)}
      {!end && last?.refill && <p className="rp-refill">{t('Обе стороны получили по одному пропуску.', 'Both sides gained one pass.')}</p>}
      {!end && last?.move.deportation && <p>{t('Депортация на ', 'Deportation on ') + name(last.move.to) +
        t('. Потрачено пять пропусков.', '. Five passes were spent.')}</p>}
    </div>
    {immunityNotice && <p role="status">{t('Дипломатический иммунитет защищает чужого посла от взятия.',
      'Diplomatic immunity protects the opposing envoy from capture.')}</p>}
    {diplomaticActions()}
    {payment === 'permit' && choices.length > 0 && <p className="rp-jump">
      {t('Число на клетке показывает расход. Соперник может остановить проход двумя атаками.',
        'The number on each destination is the cost. The opponent can stop the exit with two attackers.')}
    </p>}
    {payment === 'deportation' && <p className="rp-jump">
      {t('Выберите соседнюю чужую фигуру с меткой 5. Посол займёт её клетку.',
        'Choose an adjacent enemy piece marked 5. Your envoy will take its square.')}
    </p>}
    {!payment && selected !== undefined && Math.abs(board[selected]) === Envoy && typeof deportationAfter === 'number' && !canDeport &&
      <p className="rp-reserve">{!deportationOpen(state)
        ? t('Депортация открывается после ', 'Deportation unlocks after ') + (deportationAfter / 2) + t(' полных ходов.', ' full turns.')
        : passes[turn] < 5
          ? t('Для депортации нужно пять пропусков.', 'Deportation costs five passes.')
          : t('Рядом с послом нет целей для депортации.', 'No adjacent pieces can be deported.')}</p>}
    {!end && reserve && <p className="rp-reserve">
      {ply < RESERVE_OPENS_AT ? t('d7 и d2 откроются после 20-го хода чёрных.', 'd7 and d2 open after Black’s twentieth turn.')
        : t('Запасные выходы открыты · d7 для белых, d2 для чёрных.', 'Reserve exits open · d7 for White, d2 for Black.')}
    </p>}
    {!end && <div className="rp-supply">
      <div><span>{t('До пополнения', 'Pass refill')}</span><strong>{rounds} / {REFILL_ROUNDS}</strong></div>
      <progress value={rounds} max={REFILL_ROUNDS} aria-label={t('Сыграно пар ходов для пополнения', 'Completed turn pairs toward refill')} />
    </div>}
    {jumps.length > 0 && !payment && <p className="rp-jump">{t('Метка ↟ — прыжок за 1 пропуск. Чужая фигура останется на месте.', '↟ marks a jump for 1 pass. The enemy piece stays on its square.')}</p>}
    {promotion && <div className="rp-promotion" role="group" aria-label={t('Превращение пешки', 'Pawn promotion')}
      ref={promotionPanel} tabIndex={-1}>
      <h3>{t('Выберите фигуру', 'Choose a piece')}</h3>
      <div className="ct-actions">
        {promotion.map(move => <button key={move.promotion} onClick={() => {
          refocusBoard.current = true
          finishMove(move)
        }}>
          <img alt="" className="rp-promotion-piece" src={diplomatPortrait(move.promotion! * sign(turn), flipped)} />
          {pieceName(move.promotion!, t)}
        </button>)}
        <button onClick={() => { refocusBoard.current = true; setPromotion(undefined) }}>{t('Отмена', 'Cancel')}</button>
      </div>
    </div>}
    <details className="ct-details">
      <summary>{t('История', 'History')} · {history.length}</summary>
      <ol>{history.map(({ move, pass, refill, captured }, index) => <li key={index}>
        {name(move.from)}{captured ? ' × ' : ' → '}{name(move.to)}
        {move.promotion ? ' · ' + pieceName(move.promotion, t) : ''}
        {pass ? t(' · пропуск', ' · pass') : ''}
        {move.priorityEntry ? t(' · допуск', ' · permit') : ''}
        {move.deportation ? t(' · депортация', ' · deportation') : ''}
        {refill ? t(' · пополнение', ' · refill') : ''}
      </li>)}</ol>
    </details>
    {match.matchActions()}
    <details className="ct-details"><summary>{t('Правила', 'Rules')}</summary>{help}</details>
  </>)

  return <Table theme={theme} page={page}
    header={<Header title={title} pref={pref} t={t} change={match.change} menu={match.active ? match.menu : undefined}
      navigation={learning && <LessonNav game="right-of-passage" ru={pref.ru} failed={journal.failed} restart={journal.restart} leave={match.menu}
        back={journal.canBack ? journal.back : selected !== undefined || retry ? () => journal.edit({selected:undefined,retry:false}) : undefined}/>} />}
    top={player(opposite(bottom))} bottom={player(bottom)}
    controls={<BoardTools t={t} pref={pref} change={match.change} flipped={flipped} onFlip={learning ? () => journal.edit({flipped:!flipped}) : match.flip} />}
    board={<div className="rp-board" data-flipped={flipped} data-reserve={reserve} ref={boardArea}>
      <Board lesson={learning} badgeTags={learning} id={theme.id} palette={theme.palette} cells={cells} ru={pref.ru} three={pref.three} flipped={flipped}
        drawFrame={(ctx, tile, edge) => drawFrame(ctx, tile, edge, reserve)} lowAngle={pref.lowAngle}
        selected={selected} targets={learning && exercise.discover && !stage.hint && !payment
          ? [] : [...new Set(choices.map(move => move.to))]} accent={hint}
        marked={last ? [last.move.from, last.move.to] : []} danger={exits.filter(exit => exit.covered > 0).map(exit => exit.at)}
        motion={last ? [last.move] : []}
        onPick={pick} onFail={() => match.change('three', false)} />
    </div>}
    panel={<>{match.savingError && <p role="alert">{t('Браузер не смог сохранить партию.', 'The browser could not save this game.')}</p>}{panel}</>}
  />
}
