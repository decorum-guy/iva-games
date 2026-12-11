import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { name, opposite, sign } from '@chess-2/engine-sdk/geometry'
import type { Side } from '@chess-2/engine-sdk/geometry'
import { TutorialEntry } from '@iva-games/chess-guide/tutorial'
import { chessArtUrl } from '@iva-games/chess-table/art-url'
import { Board, imageUrl } from '@iva-games/chess-table/board'
import { BoardTools, Header, Player, Table, TableIcon, colorName } from '@iva-games/chess-table/controls'
import { useOpenMatch } from '@iva-games/chess-table/open-match'
import { read, write } from '@iva-games/chess-table/room'
import { playSound, unlockSound } from '@iva-games/chess-table/sound'
import {
  apply, completedRefillRounds, createMatch, deportationOpen, enteredReserve, Envoy, envoySquare, gateThreats, gates, isProfile, moveCost, moves,
  openGates, pendingPermit, permitPrice, profileOf, REFILL_ROUNDS, reserveGate, reserveOpen, RESERVE_OPENS_AT, samePassageMove, usedPass, valid,
} from '../core/rules'
import type { PassageMove, State } from '../core/rules'
import { exercises, first, lessonState, progressKey, restoreProgress } from './lesson'
import type { Progress } from './lesson'
import { drawFrame, theme } from './theme'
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
  const [progress, setProgress] = useState<Progress | null>(() => restoreProgress(read(progressKey, null)))
  const [selected, setSelected] = useState<number>()
  const [promotion, setPromotion] = useState<PassageMove[]>()
  const [payment, setPayment] = useState<PaidMove>()
  const [retry, setRetry] = useState(false)
  const [immunityNotice, setImmunityNotice] = useState(false)
  const boardArea = useRef<HTMLDivElement>(null)
  const promotionPanel = useRef<HTMLDivElement>(null)
  const refocusBoard = useRef(false)
  const learning = page === 'lesson'
  const stage = progress ?? first
  const exercise = exercises[stage.index]
  const lesson = useMemo(() => lessonState(stage), [stage])
  const state = learning ? lesson : match.state
  const { position, end, ply, history, passes } = state
  const { board, turn } = position
  const canPick = learning ? stage.phase === 'move' : match.playable
  const last = history.at(-1)
  const language = pref.ru ? 0 : 1
  const title = t('Дипломат', 'Diplomat')
  const flipped = match.flipped
  const bottom = flipped ? 'black' : 'white'
  const profile = profileOf(state)
  const permit = permitPrice(state)
  const deportationAfter = state.rules?.deportationAfter
  const reserve = profile === 'reserve' ? reserveOpen(state) ? 'open' : 'closed' : undefined
  const legal = useMemo(() => moves(state), [state])
  const selectedMoves = canPick && selected !== undefined && !promotion
    ? legal.filter(move => move.from === selected && (!learning || exercise.discover ||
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

  function setLesson(next: Progress | null) {
    setProgress(next)
    write(progressKey, next)
  }
  function startTutorial() {
    if (!progress) setLesson(first)
  }
  function tutorialButton() {
    return <TutorialEntry game="right-of-passage" language={pref.ru ? 'ru' : 'en'} resume={!!progress}
      onStart={() => match.startTutorial(startTutorial)}>
      <TableIcon name="lesson" />
      {progress ? t('Продолжить обучение', 'Resume tutorial') : t('Обучение', 'Tutorial')}
    </TutorialEntry>
  }

  useEffect(() => {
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
  }, [promotion])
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
    if (answer < 0) {
      setRetry(true)
      return
    }
    setSelected(undefined)
    setPromotion(undefined)
    setPayment(undefined)
    setRetry(false)
    if (learning) setLesson({ ...stage, answer, phase: exercise.reply ? 'reply' : 'done' })
    else match.submit({ kind: 'move', move })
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
    return <>
      <p className="rp-lesson-count">{t('Упражнение', 'Exercise')} {stage.index + 1} / {exercises.length}</p>
      <h2>{exercise.title[language]}</h2>
      <p role="status">{stage.phase === 'move' ? (retry ? exercise.retry : exercise.prompt)[language]
        : stage.phase === 'reply' ? exercise.consequence?.[language] : exercise.result[language]}</p>
      {diplomaticActions()}
      {stage.phase === 'reply' && <button className="ct-primary" onClick={() => setLesson({ ...stage, phase: 'done' })}>
        {t('Показать ответ чёрных', 'Show Black’s reply')}
      </button>}
      {stage.phase === 'done' && <button className="ct-primary" onClick={() => {
        if (stage.index + 1 === exercises.length) { setLesson(null); match.menu() }
        else setLesson({ index: stage.index + 1, phase: 'move' })
      }}>{stage.index + 1 === exercises.length ? t('Завершить обучение', 'Finish tutorial') : t('Следующее упражнение', 'Next exercise')}</button>}
      <button className="ct-text rp-exit" onClick={match.menu}>{t('Выйти из обучения', 'Leave tutorial')}</button>
    </>
  }

  const firstAnswer = exercise.answers[0]
  const hint = learning && stage.phase === 'move'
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
    const portrait = piece === (flipped ? -Envoy : Envoy)
      ? chessArtUrl('/assets/' + theme.id + '/sculpted-v1/' + (piece > 0 ? 'w' : 'b') + '-king-rear.webp')
      : undefined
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
          <img alt="" className="rp-promotion-piece" src={imageUrl(theme, move.promotion! * sign(turn))} />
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
    header={<Header title={title} pref={pref} t={t} change={match.change} menu={match.active ? match.menu : undefined} />}
    top={player(opposite(bottom))} bottom={player(bottom)}
    controls={<BoardTools t={t} pref={pref} change={match.change} flipped={flipped} onFlip={match.flip} />}
    board={<div className="rp-board" data-flipped={flipped} data-reserve={reserve} ref={boardArea}>
      <Board id={theme.id} palette={theme.palette} cells={cells} ru={pref.ru} three={pref.three} flipped={flipped}
        drawFrame={(ctx, tile, edge) => drawFrame(ctx, tile, edge, reserve)} lowAngle={pref.lowAngle}
        selected={selected} targets={[...new Set(choices.map(move => move.to))]} accent={hint}
        marked={last ? [last.move.from, last.move.to] : []} danger={exits.filter(exit => exit.covered > 0).map(exit => exit.at)}
        motion={last ? [last.move] : []}
        onPick={pick} onFail={() => match.change('three', false)} />
    </div>}
    panel={<>{match.savingError && <p role="alert">{t('Браузер не смог сохранить партию.', 'The browser could not save this game.')}</p>}{panel}</>}
  />
}
