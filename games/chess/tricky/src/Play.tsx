import { useLessonJournal } from '@iva-games/chess-guide/lesson'
import { useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { apply, claim, claimOptions, code, create, opposite, timeline, type Command } from './core.ts'
import { Table } from './Table.tsx'
import { I, num, Popup, Tool, useEnd, useSide, useT } from './ui.tsx'
import { fx, hear } from './sound.ts'
import { read, write, link, type Match, type Room } from './store.ts'
import { observe, fresh, type Memory } from './habits.ts'
type Props = {
  m: Match
  r?: Room
  offline: boolean
  busy: boolean
  flip: boolean
  rotate: () => void
  exit: () => void
  review: () => void
  restart: () => void
  commit: (m: Match, p?: Memory) => void
  post: (c: Command | { kind: 'rematch' }) => void
}
export function Play({ m, r, offline, busy, flip, rotate, exit, review, restart, commit, post }: Props) {
  const { s, mode, me } = m,
    t = useT(),
    side = useSide(),
    ending = useEnd()
  const bot = mode === 'bot',
    remote = mode === 'room',
    waiting = r?.status === 'waiting'
  const mine = mode === 'pair' || me === s.position.turn
  const turn = mine && !s.end && !waiting && !busy && !offline
  const [panel, set] = useState<'' | 'resign' | 'draw' | 'invite'>('')
  const [copied, copy] = useState(false),
    [error, fail] = useState(false),
    [retry, again] = useState(0)
  const log = useRef<HTMLDivElement>(null)
  const moves = timeline(s),
    last = moves.at(-1),
    check = new Chess(s.position.fen).inCheck()
  const endingTitle = s.end?.winner
    ? s.end.winner === 'white'
      ? t('Белые победили', 'White wins')
      : t('Чёрные победили', 'Black wins')
    : t('Ничья', 'Draw')
  const title = s.end
    ? endingTitle
    : waiting
      ? t('Ждём соперника', 'Waiting for a friend')
      : mine && mode !== 'pair'
        ? t('Ваш ход', 'Your move')
        : bot
          ? t('Лис думает', 'Fox is thinking')
          : s.position.turn === 'white'
            ? t('Ход белых', 'White to move')
            : t('Ход чёрных', 'Black to move')
  const label = bot
    ? t('Лис · ', 'Fox · ') + m.elo + ' Elo'
    : remote
      ? t('По ссылке', 'Online')
      : t('За одной доской', 'Same screen')
  const yourSide =
    me === 'white' ? t('Вы играете белыми', 'You play White') : t('Вы играете чёрными', 'You play Black')
  const drawNow = turn && claim(s),
    claimMoves = turn ? claimOptions(s) : []
  const offer = s.offer && s.offer !== (mode === 'pair' ? s.position.turn : me)
  const caption = s.end
    ? ending(s.end)
    : offline
      ? t('Восстанавливаем связь…', 'Reconnecting…')
      : waiting
        ? t('Отправьте другу ссылку. Вы играете белыми.', 'Send the link to your friend. You play White.')
        : check
          ? t('Шах', 'Check')
          : mode === 'pair'
            ? t('Передавайте ход друг другу', 'Take turns on this board')
            : yourSide
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [s.moves.length])
  useEffect(() => {
    if (!bot || mine || s.end) return
    let live = true,
      stop = () => {}
    fail(false)
    const delay = window.setTimeout(async () => {
      try {
        const [{ engine }, { choose, respond }] = await Promise.all([
          import('./engine.ts'),
          import('./player.ts'),
        ])
        if (!live) return
        const kit = engine()
        stop = kit.stop
        if (claim(s)) {
          commit({ ...m, s: apply(s, { kind: 'claim' }) })
          return
        }
        const p = read<Memory>('profile', fresh())
        const mem = m.pending
          ? await respond(kit.search, p, m.pending, s.moves.at(-1)!, s.position.fen, m.elo!)
          : p
        if (!live) return
        const { uci, trap, plan } = await choose(kit.search, s, m.elo!, mem, Math.random(), m.pending, m.plan)
        if (live) commit({ ...m, s: apply(s, { kind: 'move', uci }), pending: trap, plan }, mem)
      } catch {
        if (live) fail(true)
      } finally {
        stop()
      }
    }, 320)
    return () => {
      live = false
      clearTimeout(delay)
      stop()
    }
  }, [m, retry])
  function act(c: Command) {
    set('')
    if (remote) post(c)
    else {
      const next = { ...m, s: apply(s, c, mode === 'pair' ? s.position.turn : me) }
      if (mode === 'bot' && c.kind === 'move' && mine) {
        const p = read<Memory>('profile', fresh())
        const style = observe(p.style, s.position.fen, s.moves.at(-1) || '', c.uci, m.elo!)
        commit(next, { ...p, style })
      } else commit(next)
    }
  }
  const invite = link(r?.roomId || '')
  const send = async () => {
    try {
      await navigator.clipboard.writeText(invite)
      copy(true)
      setTimeout(() => copy(false), 2400)
    } catch {
      set('invite')
    }
  }
  const voted = r?.rematch.includes(me)
  return (
    <main className="layout play">
      <Table
        moves={moves}
        bottom={flip ? opposite(me) : me}
        fen={s.position.fen}
        last={s.moves.at(-1)}
        action={turn ? (uci) => act({ kind: 'move', uci }) : undefined}
      />
      <section className="rail">
        <div className="row tools">
          <button className="small" onClick={exit}>
            <I n="back" />
            {t('Меню', 'Menu')}
          </button>
          <span className="eyebrow">{label}</span>
          <Tool n="flip" hint={t('Развернуть доску', 'Flip board')} act={rotate} />
        </div>
        <div className="status" role="status">
          <h2>
            <i className={'disc ' + s.position.turn} />
            {title}
          </h2>
          <p>{caption}</p>
        </div>
        {!waiting && (
          <div className="notation" ref={log}>
            {!moves.length ? (
              <span className="empty">{t('Здесь появятся ходы', 'Moves will appear here')}</span>
            ) : (
              moves.map((move, i) => (
                <span className={move === last ? 'recent' : ''} key={i}>
                  <small>{num(move)}</small> {move.san}
                </span>
              ))
            )}
          </div>
        )}
        {waiting && (
          <div className="invite">
            <input
              aria-label={t('Ссылка', 'Link')}
              readOnly
              onClick={(e) => e.currentTarget.select()}
              value={invite}
            />
            <button className="primary" onClick={send}>
              <I n={copied ? 'check' : 'copy'} />
              {copied ? t('Скопировано', 'Copied') : t('Скопировать ссылку', 'Copy link')}
            </button>
          </div>
        )}
        {error && (
          <button className="primary" onClick={() => again(retry + 1)}>
            {t('Лис не ответил. Повторить', 'No reply. Retry')}
          </button>
        )}
        {s.end ? (
          <div className="pair">
            <button className="primary" disabled={!moves.length} onClick={review}>
              <I n="chart" />
              {t('Разбор', 'Review')}
            </button>
            <button
              className="secondary"
              disabled={busy || voted || offline}
              onClick={() => (remote ? post({ kind: 'rematch' }) : restart())}
            >
              {voted
                ? t('Ждём ответа', 'Requested')
                : r?.rematch.length
                  ? t('Принять реванш', 'Accept rematch')
                  : t('Ещё партию', 'Play again')}
            </button>
          </div>
        ) : (
          !waiting && (
            <div className="pair">
              {(!bot || drawNow || !!claimMoves.length) && (
                <button
                  className="secondary"
                  disabled={
                    busy || offline || (!offer && !drawNow && !claimMoves.length && (!turn || !!s.offer))
                  }
                  onClick={() => set('draw')}
                >
                  {offer
                    ? t('Предложена ничья', 'Draw offered')
                    : drawNow || claimMoves.length
                      ? t('Заявить ничью', 'Claim draw')
                      : t('Ничья', 'Draw')}
                </button>
              )}
              <button className="secondary" disabled={busy || offline} onClick={() => set('resign')}>
                <I n="flag" />
                {t('Сдаться', 'Resign')}
              </button>
            </div>
          )
        )}
        {panel === 'resign' && !s.end && (
          <Popup title={t('Сдаться?', 'Resign?')} close={() => set('')}>
            <p>
              {side(mode === 'pair' ? s.position.turn : me)}{' '}
              {t('проиграют эту партию.', 'will lose the game.')}
            </p>
            <button className="primary" onClick={() => act({ kind: 'resign' })}>
              {t('Да, сдаюсь', 'Resign game')}
            </button>
          </Popup>
        )}
        {panel === 'invite' && (
          <Popup title={t('Ссылка для друга', 'Invitation link')} close={() => set('')}>
            <input readOnly value={invite} onClick={(e) => e.currentTarget.select()} />
          </Popup>
        )}
        {panel === 'draw' && !s.end && (
          <Popup title={t('Ничья', 'Draw')} close={() => set('')}>
            {drawNow && (
              <button className="primary" onClick={() => act({ kind: 'claim' })}>
                {ending(drawNow)}
              </button>
            )}
            {!!claimMoves.length && (
              <>
                <p>{t('Заявить ничью с намерением сыграть', 'Claim a draw with the intended move')}</p>
                <div className="chips">
                  {claimMoves.map((a) => (
                    <button key={a.san} onClick={() => act({ kind: 'claim', uci: code(a) })}>
                      {a.san}
                    </button>
                  ))}
                </div>
              </>
            )}
            {!bot &&
              (offer ? (
                <>
                  <p>{t('Чтобы отклонить, просто сделайте ход.', 'Make your move to decline.')}</p>
                  <button className="primary" onClick={() => act({ kind: 'accept-draw' })}>
                    {t('Согласиться на ничью', 'Accept draw')}
                  </button>
                </>
              ) : (
                !s.offer &&
                turn && (
                  <>
                    <p>
                      {t(
                        'После предложения сделайте ход. Соперник сможет принять ничью или сыграть дальше.',
                        'Make your move after offering. Your opponent may accept or play on.',
                      )}
                    </p>
                    <button className="secondary" onClick={() => act({ kind: 'offer-draw' })}>
                      {t('Предложить ничью', 'Offer draw')}
                    </button>
                  </>
                )
              ))}
          </Popup>
        )}
      </section>
    </main>
  )
}
const steps = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']
export function Lesson({ exit, again }: { exit: () => void; again: () => void }) {
  const t = useT()
  const journal = useLessonJournal<number>('tricky', 0, (raw) =>
    typeof raw === 'number' && [0, 2, 4, 6].includes(raw) ? raw : null,
  )
  const [mist, mistake] = useState(false),
    [done, finish] = useState(false),
    [reply, wait] = useState(false)
  const i = done ? 7 : journal.frame
  useEffect(() => {
    if (!reply) return
    const timer = setTimeout(() => {
      wait(false)
      fx('move')
    }, 420)
    return () => clearTimeout(timer)
  }, [reply])
  const [head, task] = [
    [
      t('Мат в четыре хода', 'Mate in four'),
      t(
        'Нажмите на пешку e2, затем на e4. Откроем слону путь к f7.',
        'Tap the e2 pawn, then e4. Open the way for your bishop to attack f7.',
      ),
    ],
    [
      t('Нацельтесь на f7', 'Target f7'),
      t(
        'Пешка на f7 под защитой одного короля. Подведите слона с f1 на c4.',
        'Only the king defends f7. Move the bishop from f1 to c4.',
      ),
    ],
    [
      t('Второй нападающий', 'Bring in the queen'),
      t(
        'Теперь ферзя с d1 на h5. Ферзь и слон смотрят на f7.',
        'Move the queen from d1 to h5. Both pieces now target f7.',
      ),
    ],
    [
      t('Поставьте мат', 'Give checkmate'),
      t(
        'Конь напал на ферзя, а король в опасности. Заберите ферзём пешку на f7.',
        'The knight attacks your queen. Take the f7 pawn with your queen.',
      ),
    ],
    [
      t('Мат в четыре хода', 'Mate in four'),
      t(
        'Слон защищает ферзя. Король не может его взять и отступать некуда. Другая защита за чёрных могла спасти партию.',
        'The bishop guards the queen. The king cannot capture or escape. Black could have defended earlier.',
      ),
    ],
  ][Math.ceil(i / 2)]
  const s = steps.slice(0, i).reduce((a, uci) => apply(a, { kind: 'move', uci }), create()),
    u = steps[i]
  return (
    <main className="layout play">
      <Table
        moves={timeline(s).slice(0, reply ? -1 : undefined)}
        fen={reply ? timeline(s).at(-1)!.before : s.position.fen}
        last={s.moves.at(reply ? -2 : -1)}
        bottom="white"
        focus={u && !reply ? ([u.slice(0, 2), u.slice(2, 4)] as import('chess.js').Square[]) : []}
        invalid={() => mistake(true)}
        action={
          u && !reply
            ? (move) => {
                if (u !== move) {
                  mistake(true)
                  return
                }
                const n = Math.min(7, i + 2)
                const next = steps.slice(i, n).reduce((a, uci) => apply(a, { kind: 'move', uci }), s)
                hear(s, apply(s, { kind: 'move', uci: move }))
                if (next.end) {
                  write('lesson', true)
                  finish(true)
                  journal.finish()
                } else {
                  journal.advance(n)
                  wait(true)
                }
                mistake(false)
              }
            : undefined
        }
      />
      <section className="rail">
        <div className="row">
          <button className="small" onClick={exit}>
            <I n="back" />
            {t('Меню', 'Menu')}
          </button>
          <Tool
            n="left"
            hint={t('На шаг назад', 'Previous step')}
            disabled={!i || reply || done}
            act={() => {
              mistake(false)
              if (journal.canBack) journal.back()
              else journal.restart()
            }}
          />
          <span className="eyebrow">
            {t('Урок', 'Lesson')} · {Math.min(4, 1 + i / 2)}/4
          </span>
        </div>
        <h2>{head}</h2>
        <p className="task">{task}</p>
        <div className="note" role="status">
          {mist
            ? t('Попробуйте ещё раз. Обе клетки в рамке.', 'Try again. Look for the two outlined squares.')
            : u
              ? t('Вы играете белыми', 'You play White')
              : t('Урок пройден', 'Lesson complete')}
        </div>
        {u ? (
          <button className="secondary" onClick={again}>
            {t('Перейти к партии', 'Skip to game')}
          </button>
        ) : (
          <div className="pair">
            <button
              className="secondary"
              onClick={() => {
                finish(false)
                journal.restart()
                fx('activate')
              }}
            >
              {t('Ещё раз', 'Repeat')}
            </button>
            <button className="primary" onClick={again}>
              {t('Играть', 'Play')}
            </button>
          </div>
        )}
      </section>
    </main>
  )
}
