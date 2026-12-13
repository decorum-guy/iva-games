import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Bishop, checked, King, name, opposite, Pawn, Rook, sameMove, sign, reach } from '@chess-2/engine-sdk/geometry'
import type { Move, Side } from '@chess-2/engine-sdk/geometry'
import { TutorialEntry } from '@iva-games/chess-guide/tutorial'
import { Board, imageUrl } from '@iva-games/chess-table/board'
import { BoardTools, Header, Player, Table, TableIcon, colorName } from '@iva-games/chess-table/controls'
import { useOpenMatch } from '@iva-games/chess-table/open-match'
import { read, write } from '@iva-games/chess-table/room'
import { playSound, unlockSound } from '@iva-games/chess-table/sound'
import { HIRED, MOVED, PERMIT, apply, create, moves, office, score, sees, sideways, sites, valid } from '../core/rules'
import { stamp, primeStamp } from './stamp'
import { exercises, first, lessonState, practiceLimit, progressKey, restoreProgress } from './lesson'
import { instantReplies } from './queue'
import type { Progress } from './lesson'
import { drawBadge, drawFrame, theme } from './theme'
import { pieceMotion } from './motion'
import { RuleBook, endText, matchProfiles, pieceName, eventText } from './text'

const spec = {
  theme, create, valid, apply,
  profiles: {
    inline: true,
    options: matchProfiles,
    create: (profile: string) => create(undefined, { profile: profile === 'sponsor' ? 'sponsor' : 'standard' }),
    current: (s: ReturnType<typeof create>) => s.profile,
  },
  worker: () => new Worker(new URL('../core/worker.ts', import.meta.url), { type: 'module' }),
}

export function App() {
  const match = useOpenMatch(spec)
  const { page, pref, t } = match
  const [progress, setProgress] = useState<Progress | null>(() => restoreProgress(read(progressKey, null)))
  const [selected, setSelected] = useState<number>()
  const [promotion, setPromotion] = useState<Move[]>()
  const [retry, setRetry] = useState<number>()
  const [example, setExample] = useState(false)
  const boardArea = useRef<HTMLDivElement>(null)
  const promotionPanel = useRef<HTMLDivElement>(null)
  const refocusBoard = useRef(false)
  const learning = page === 'lesson'
  const stage = progress ?? first
  const exercise = exercises[stage.index]
  const lesson = useMemo(() => lessonState(stage), [stage])
  const state = learning ? lesson : match.state
  const { position, end, ply, history, profile } = state
  const { board, turn } = position
  const practice = learning && stage.phase === 'practice'
  const practiced = practice && score(state, 'white') > 0
  const canPick = learning ? stage.phase === 'move' ||
    (practice && !practiced && !end && stage.turns.length < practiceLimit) : match.playable
  const last = history.at(-1)
  const language = pref.ru ? 0 : 1
  const title = t('ФМС', 'Migration Office')
  const flipped = match.flipped
  const bottom = flipped ? 'black' : 'white'
  const legal = useMemo(() => moves(state), [state])
  const choices = canPick && selected !== undefined && !promotion
    ? legal.filter(move => move.from === selected && (!learning || practice || sameMove(exercise.player, move)))
    : []

  const transfers = choices.filter(m => sideways(position,m))
  const inCheck = checked(position)
  const links: [number,number][] = []
  for (const at of state.pending) {
    const side = opposite(turn)
    const type = office(state,at,side)
    for (const [from,piece] of board.entries()) {
      if (piece === sign(side) * (type === 'rook' ? Rook : Pawn) &&
          (type === 'rook' || (state.files[from] & PERMIT && !(state.files[from] & HIRED))) &&
          reach(board,from).includes(at)) links.push([from,at])
    }
  }
  const queueAt = state.queue
  const queueMoves = useMemo(() => instantReplies(state), [state])
  const risks = !learning && state.pending.length ? choices.flatMap(move => {
    if (!state.pending.includes(move.to)) return []
    const replies = instantReplies(apply(state, {kind:'move', move}, turn))
    return replies.length ? [{move, replies}] : []
  }) : []
  useLayoutEffect(() => {
    const panel = boardArea.current?.closest('.ct-shell')?.querySelector('.ct-panel')
    if (panel) panel.scrollTop = 0
  }, [page,stage.index,stage.phase,!!end])
  function setLesson(next: Progress | null) {
    setExample(false)
    setProgress(next)
    write(progressKey, next)
  }
  function startTutorial() {
    if (!progress) setLesson(first)
  }
  function tutorialButton() {
    return <TutorialEntry game="fms" language={pref.ru ? 'ru' : 'en'} resume={!!progress}
      onStart={() => match.startTutorial(startTutorial)}>
      <TableIcon name="lesson" />
      {progress ? t('Продолжить обучение', 'Resume tutorial') : t('Обучение', 'Tutorial')}
    </TutorialEntry>
  }

  useEffect(() => {
    setSelected(undefined)
    setPromotion(undefined)
    setRetry(undefined)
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
      setRetry(undefined)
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
        if (last.signed.length || last.issued || last.filed.length) stamp(pref.sound)
        else playSound(theme, last.transfer ? 'ability' : last.captured ? 'capture' : 'move', pref.sound)
      }
    }
    heard.current = { page, ply, ended: !!end, lesson: stage.index }
  }, [end, last, learning, match.active, page, ply, pref.sound, stage.index])

  function finishMove(move: Move) {
    setSelected(undefined)
    setPromotion(undefined)
    setRetry(undefined)
    if (learning && stage.phase === 'practice') setLesson({ ...stage, turns:[...stage.turns, move] })
    else if (learning) setLesson({ index:stage.index, phase: exercise.reply ? 'reply' : 'done' })
    else match.submit({ kind: 'move', move })
  }
  function pick(at: number) {
    if (!canPick || promotion) return
    unlockSound(pref.sound)
    primeStamp(pref.sound)
    const matching = choices.filter(move => move.to === at)
    if (matching.length) {
      if (matching.length > 1) setPromotion(matching)
      else finishMove(matching[0])
      return
    }
    if (at === selected) {
      setSelected(undefined)
      setRetry(undefined)
    } else if (board[at] * sign(turn) > 0 && (!learning || practice || at === exercise.player.from)) {
      setSelected(at)
      setRetry(undefined)
    } else if (learning && !practice) {
      setRetry(at)
    } else {
      setSelected(undefined)
    }
  }

  function player(side: Side) {
    return <Player side={side} title={match.label(side)} active={match.active && turn === side && !end}>
      <span className="fms-score" data-testid={'score-' + side}
        aria-label={colorName(side,t) + t(' · договоров ', ' · contracts ') + score(state,side)}>
        {score(state,side)} / 2
      </span>
    </Player>
  }
  function graduate() {
    setLesson(null)
    match.openNewGame('sponsor')
  }
  function finishTutorial() {
    setLesson(null)
    match.menu()
  }
  const sponsorButton = <button className="ct-primary" onClick={graduate}>
    {t('Играть в «Поручительство»', 'Play Sponsorship')}
  </button>
  const finishButton = <button className="ct-text" onClick={finishTutorial}>
    {t('Завершить обучение', 'Finish tutorial')}
  </button>
  const leaveButton = <button className="ct-text fms-exit" onClick={match.menu}>
    {t('Выйти из обучения', 'Leave tutorial')}
  </button>
  function practicePanel(turns: Move[]) {
    const permit = board.some((piece, at) => piece === Pawn && !!(state.files[at] & PERMIT))
    const waiting = sites.white.find(at => board[at] === Pawn && state.files[at] & PERMIT)
    const message = practiced ? t('Первый договор подписан! Вы сами получили печать и открыли линию до ладьи.',
      'First contract signed! You earned a permit and opened a line to the rook.') :
      end ? endText(end,t) + t(' Попробуйте оформить пешку.', ' Try getting a pawn hired.') :
      !canPick ? t('Ходы закончились. Попробуйте снова или отмените ход.', 'Out of moves. Try again or undo a move.') :
      inCheck ? t('Шах. Сначала защитите короля.', 'Check. Protect your king first.') :
      waiting !== undefined ? t('Есть печать на ', 'Permit on ') + name(waiting) +
        t('. Откройте прямую линию до своей ладьи. Поможет и рокировка.', '. Open a line to your rook. Castling can help.') :
      permit ? t('Печать получена. Доведите пешку с печатью до c5 или f5 и откройте линию до ладьи.',
        'Permit issued. Take a permitted pawn to c5 or f5 and open a line to your rook.') :
      t('Белыми оформите одну пешку на c5 или f5. Сначала сделайте ход пешкой под защиту слона. Черные ответят сами.',
        'As White, get one pawn hired on c5 or f5. Start by moving a pawn under bishop protection. Black replies automatically.')
    return <>
      <p className="fms-count">{t('Практика', 'Practice')} · {turns.length} / {practiceLimit}</p>
      <h2>{t('Первый договор','First contract')}</h2>
      <p role="status">{example ? t('Пример с начала партии. Сыграйте d3, Сe3, f4, f5. Затем g3, Сg2, Кh3 и короткая рокировка. Ладья увидит f5.',
        'Example from the start. Play d3, Be3, f4, f5. Then g3, Bg2, Nh3 and castle kingside. The rook will see f5.') : message}</p>
      <div className="fms-actions">
        {practiced ? sponsorButton : <>
          <button disabled={!turns.length} onClick={() => setLesson({index:stage.index,phase:'practice',turns:turns.slice(0,-1)})}>
            {t('Отменить ход','Undo move')}
          </button>
          <button onClick={() => setLesson({index:stage.index,phase:'practice',turns:[]})}>{t('Сначала','Restart')}</button>
          <button aria-pressed={example} onClick={() => setExample(!example)}>{example ? t('К задаче','Task') : t('Подсказка','Hint')}</button>
          <button className="ct-text" onClick={() => setLesson({index:stage.index,phase:'done'})}>{t('К урокам','Back to lessons')}</button>
        </>}
        {practiced ? finishButton : leaveButton}
      </div>
    </>
  }
  function lessonPanel() {
    if (stage.phase === 'practice') return practicePanel(stage.turns)
    const final = stage.index + 1 === exercises.length && stage.phase === 'done'
    const alternative = exercise.alternative
    const instruction = retry === undefined ? exercise.prompt[language] :
      selected === undefined ? exercise.retry[language] :
      exercise.selectedRetry && name(retry) === 'd5' ? exercise.selectedRetry[language] :
      t('Выбрано поле ', 'Selected square ') + name(selected) + t('. Нажмите ', '. Tap ') + name(exercise.player.to) + '.'
    return <>
      <p className="fms-count">{t('Упражнение', 'Exercise')} {stage.index + 1} / {exercises.length}</p>
      <h2>{exercise.title[language]}</h2>
      <p role="status">{stage.phase === 'move' ? instruction
        : stage.phase === 'alternative' ? exercise.alternative?.result[language]
        : stage.phase === 'reply' ? exercise.consequence?.[language] : exercise.result[language]}</p>
      <div className="fms-actions">
        {stage.phase === 'reply' && <button className="ct-primary" onClick={() => setLesson({ ...stage, phase: 'done' })}>
          {exercise.replyLabel?.[language] ?? t('Показать ответ чёрных', 'Show Black’s reply')}
        </button>}
        {stage.phase === alternative?.from && <button onClick={() => setLesson({...stage,phase:'alternative'})}>
          {alternative.label[language]}
        </button>}
        {stage.phase === 'alternative' && alternative && <button className="ct-primary"
          onClick={() => setLesson({...stage,phase:alternative.from})}>
          {t('Вернуться к выбору','Back to the choice')}
        </button>}
        {stage.phase === 'done' && !final && <button className="ct-primary"
          onClick={() => setLesson({ index: stage.index + 1, phase: 'move' })}>
          {t('Следующее упражнение', 'Next exercise')}
        </button>}
        {final ? <>
          <button onClick={() => setLesson({index:stage.index,phase:'practice',turns:[]})}>{t('Практика с начала', 'Practice from move one')}</button>
          {sponsorButton}
          {finishButton}
        </> : leaveButton}
      </div>
    </>
  }

  const hint = learning && stage.phase === 'move' ? [selected === undefined ? exercise.player.from : exercise.player.to] : []

  const cells = board.map((piece, at) => {
    const site = sites.white.includes(at) ? t('Вакансия белых','White job') :
      sites.black.includes(at) ? t('Вакансия черных','Black job') : ''
    const flags = state.files[at]
    const transfer = transfers.find(m => m.to === at)
    const tag = transfer ? '↔' : state.pending.includes(at) ? '…' : flags & HIRED ? '★' :
      flags & PERMIT ? flags & MOVED ? '✓' : '↔' : undefined
    const tagLabel = [site, state.filled.includes(at) && t('Занята','Filled'),
      state.pending.includes(at) && t('Заявление подано','Filed'),
      flags & HIRED ? t('Работает','Hired') : '',
      flags & PERMIT ? flags & MOVED ? t('Переезд использован','Transfer used') : t('Разрешение и переезд','Permit and transfer') : '',
      transfer && (piece ? t('Обмен местами','Swap') : t('Переезд','Transfer')),
    ].filter(Boolean).join(' · ')
    return { piece, tag, tagLabel: tagLabel || undefined,
      description: piece ? colorName(piece > 0 ? 'white' : 'black',t) + ' · ' + pieceName(piece,t) : undefined }
  })
  const help = <><div className="ct-menu">{tutorialButton()}</div><RuleBook t={t} /></>
  const chosen = matchProfiles.find(option => option.id === match.selectedProfile) ?? matchProfiles[0]
  const entry = match.entry('fms', chosen.label[language],
    t('Поставьте мат или устройте двух разных пешек на работу. ', 'Checkmate or get two different pawns hired. ') +
      (chosen.id === 'sponsor' ? chosen.description[language] :
      t('Слон выдает разрешение, ладья принимает заявление. У соперника один ход, чтобы помешать.',
        'A bishop issues the permit, a rook files the application. Your opponent gets one move to intervene.')),
    help, startTutorial, !!progress)
  const own = match.player
  const flags = selected === undefined ? 0 : state.files[selected]
  const profileName = matchProfiles.find(option => option.id === profile)!.label[language]
  const panel = entry ?? (learning && !promotion ? lessonPanel() : <>
    {!learning &&
    <div role="status" data-testid="match-status" data-ply={ply} data-turn={turn}>
      <p className="fms-eyebrow">{profileName}</p>
      <h2>{end ? (end.winner ? (end.winner === 'white' ? t('Белые выиграли', 'White wins') : t('Черные выиграли', 'Black wins'))
        : t('Ничья', 'Draw')) : t('Ход', 'Turn') + ' · ' + colorName(turn, t)}</h2>
      {end && <p>{endText(end, t)}</p>}
      {inCheck && !end && <p className="fms-check">{t('Шах. Начальника вызывают на проверку.', 'Check. The director is under review.')}</p>}
      {risks.map(({move,replies}) => <p key={move.to} className="fms-queue">
        {t('Живая очередь. После взятия на ', 'Waiting list. If you capture on ')}{name(move.to)}
        {t(' соперник может сразу получить договор ответом ', ' your opponent can sign immediately with ')}
        {replies.map(reply => name(reply.from) + '×' + name(reply.to)).join(t(' или ', ' or '))}.
      </p>)}
      {!end && state.pending.filter(at => !risks.some(r => r.move.to === at)).map(at => <p key={at} className="fms-queue">
        {name(at)} · {colorName(opposite(turn),t)} · {t('заявление подано. Остался один ответ.', 'application filed. One reply left.')}
      </p>)}
      {!end && queueMoves.length > 0 && <p className="fms-queue">
        {t('Живая очередь. Заберите фигуру на ', 'Waiting list. Recapture on ')}{name(queueAt!)}
        {t(' пешкой с ', ' with the pawn from ')}{queueMoves.map(m => name(m.from)).join(t(' или ', ' or '))}
        {t(' и получите договор сразу.', ' to get hired immediately.')}
      </p>}
      <div className="fms-sheet" aria-label={colorName(own,t)}>
        {sites[own].map((at,i) => <span key={at} data-active={state.pending.includes(at)} data-hired={state.filled.includes(at)}>
          <b>{i ? t('Завод','Factory') : t('Стройка','Site')} · {name(at)}</b>
          {state.filled.includes(at) ? t('Оформлено','Hired') : state.pending.includes(at) ? t('На проверке','Pending') : t('Вакансия','Vacant')}
        </span>)}
      </div>
      {!end && selected !== undefined && Math.abs(board[selected]) === Pawn ?
        <p className="fms-status">
          <b>{name(selected)} · {flags & HIRED ? t('Договор подписан','Employed') :
            flags & PERMIT ? t('Разрешение выдано','Permit issued') : t('Без разрешения','No permit')}</b>
          {flags & MOVED ? t('Переезд уже использован.', 'Transfer already used.') :
            flags & PERMIT ? transfers.length ?
            t('↔ Один переезд на пустое поле или обмен с соседним своим конем либо слоном.', '↔ One transfer to an empty square or a swap with an adjacent friendly knight or bishop.') :
            t('Переезд сохранен. Сейчас пути нет.', 'Transfer saved. No route right now.') :
            sees(board,selected,sign(turn)*Bishop) ?
              t('Слон уже защищает пешку. Для печати сама пешка должна прийти под защиту слона.',
                'Already guarded. To earn a permit, the pawn itself must move into bishop protection.') :
              t('Чтобы получить печать, сделайте ход пешкой под защиту своего слона.', 'Move this pawn under your bishop’s protection for a permit.')}
        </p> :
        last && eventText(last,t) ? <p className="fms-status">{eventText(last,t)}</p> :
          !end && <p className="fms-status">{profile === 'sponsor' ?
            t('Откройте линию до ладьи или защитите заявителя другой свободной пешкой с разрешением.',
              'Open a line to the rook or protect the applicant with another unhired pawn that has a permit.') :
            t('Ведите пешку под защиту слона. Для оформления на вакансии нужна открытая линия до ладьи.',
            'Move a pawn under bishop protection. At a job, open a line to your rook to file.')}</p>}
    </div>}
    {promotion && <div className="fms-promotion" role="group" aria-label={t('Превращение пешки', 'Pawn promotion')}
      ref={promotionPanel} tabIndex={-1}>
      <h3>{t('Выберите фигуру', 'Choose a piece')}</h3>
      <div className="ct-actions">
        {promotion.map(move => <button key={move.promotion} onClick={() => {
          refocusBoard.current = true
          finishMove(move)
        }}>
          <img alt="" className="fms-promotion-piece" src={imageUrl(theme, move.promotion! * sign(turn))} />
          {pieceName(move.promotion!, t)}
        </button>)}
        <button onClick={() => { refocusBoard.current = true; setPromotion(undefined) }}>{t('Отмена', 'Cancel')}</button>
      </div>
    </div>}

    {!learning && <><details className="ct-details">
      <summary>{t('Журнал', 'Log')} · {history.length}</summary>
      <ol className="fms-history">{history.map((e, index) => <li key={index}>
        {name(e.move.from)}{e.captured ? ' × ' : e.transfer === 'swap' ? ' ↔ ' : ' → '}{name(e.move.to)}
        {e.move.promotion ? ' · ' + pieceName(e.move.promotion, t) : ''}
        {eventText(e,t) && ' · ' + eventText(e,t)}
      </li>)}</ol>
    </details>
    {match.matchActions()}
    <details className="ct-details"><summary>{t('Правила', 'Rules')}</summary>{help}</details>
    </>}
  </>)

  return <Table theme={theme} page={page}
    header={<Header title={title} pref={pref} t={t} change={match.change} menu={match.active ? match.menu : undefined} />}
    top={player(opposite(bottom))} bottom={player(bottom)}
    controls={<BoardTools t={t} pref={pref} change={match.change} flipped={flipped} onFlip={match.flip} />}
    board={<div className="fms-board" data-flipped={flipped} ref={boardArea}>
      <Board id={theme.id} palette={theme.palette} cells={cells} ru={pref.ru} three={pref.three} flipped={flipped}
        drawBadge={drawBadge} drawFrame={drawFrame} links={links} lowAngle={pref.lowAngle}
        selected={selected} targets={[...new Set(choices.map(move => move.to))]} accent={hint}
        marked={last ? [last.move.from, last.move.to] : []} danger={inCheck ? [board.indexOf(sign(turn) * King)] : []}
        motion={last ? pieceMotion(last.move, board[last.move.to], last.transfer) : []}
        onPick={pick} onFail={() => match.change('three', false)} />
    </div>}
    panel={<>{page === 'menu' && <p className="fms-eyebrow">{t('Миграционная служба','Migration Office')}</p>}{match.savingError && <p role="alert">{t('Браузер не смог сохранить партию.', 'The browser could not save this game.')}</p>}{panel}</>}
  />
}
