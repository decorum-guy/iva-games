import { Table } from './Table.tsx'
import { displayed } from './material.ts'
import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Chess, type Move } from 'chess.js'
import { code, exportGame, opposite, play, result, side, timeline } from './core.ts'
import { I, Language, num, Popup, Tool, useEnd, useT } from './ui.tsx'
import { cache, read, write, type Match } from './store.ts'
import { analysis, grades, type Assessment } from './review.ts'
import { engine } from './engine.ts'
import { clamp, pinned, soundDefence } from './tactics.ts'
import { MoveMark, MoveVerdict, type Mark } from './MoveMark.tsx'
import { names, accuracy, keyMove, run, score, trapStory, explain, reveal } from './journalLogic.ts'
import { fx } from './sound.ts'
import './journal.css'
type Branch = { fen: string; moves: Move[]; label: string; cursor: number }
function useReview(m: Match, moves: Move[], ply: number) {
  const [rows, update] = useState<Assessment[]>([]),
    [error, set] = useState(false),
    [version, retry] = useState(0)
  const chosen = useRef(ply)
  chosen.current = ply
  useEffect(() => {
    if (!m.s.end || !moves.length) return
    const db = cache(m.id)
    let live = true,
      stop = () => {}
    let data: Assessment[] = []
    async function process() {
      set(false)
      data = await db.load()
      if (!live) return
      update([...data])
      if (moves.every((_, i) => data[i]?.deep)) return
      const kit = engine()
      stop = kit.stop
      for (const deep of [false, true]) {
        const evalMove = analysis(kit.search, deep)
        const todo = new Set(moves.map((_, i) => i).filter((i) => (deep ? !data[i]?.deep : !data[i])))
        let priority = chosen.current
        while (todo.size && live) {
          if (document.hidden) {
            await new Promise((r) => setTimeout(r, 500))
            continue
          }
          const first = todo.values().next().value!
          const i =
            deep &&
            todo.has(chosen.current - 1) &&
            (chosen.current !== priority || todo.size === moves.length)
              ? chosen.current - 1
              : first
          priority = chosen.current
          todo.delete(i)
          const a = await evalMove(moves[i], m.s.moves[i - 1], m.elo || 1200)
          if (!live) return
          data[i] = a
          if (deep || i % 5 === 0 || !todo.size) {
            update([...data])
            void db.save([...data])
          }
        }
      }
    }
    void process()
      .catch(() => {
        if (live) set(true)
      })
      .finally(() => {
        stop()
      })
    return () => {
      live = false
      stop()
      if (data.length) void db.save([...data])
      db.close()
    }
  }, [m, moves, version])
  return { rows, error, retry: () => retry(version + 1) }
}
export default function Journal({ m, exit }: { m: Match; exit: () => void }) {
  const t = useT(),
    en = useContext(Language),
    end = useEnd()
  const moves = useMemo(() => timeline(m.s), [m.s]),
    count = moves.length
  const [ply, seek] = useState(() => clamp(read('ply.' + m.id, 1), 0, count)),
    [bottom, flip] = useState(m.me)
  const [panel, set] = useState<'' | 'summary' | 'export' | 'key'>('')
  const [branch, explore] = useState<Branch>(),
    [drill, train] = useState<'' | 'ask' | 'thinking' | 'yes' | 'no' | 'retry'>(''),
    [tryMove, guess] = useState<Move>()
  const { rows, error, retry } = useReview(m, moves, ply)
  const [custom, show] = useState(false)
  const strip = useRef<HTMLDivElement>(null)
  const guard = useRef<() => void>(() => {})
  const selected = ply - 1,
    move = moves[selected],
    a = rows[selected],
    trap = a?.trap
  const n = rows.filter((v) => v?.deep).length,
    complete = n === count
  const white = accuracy(rows.filter((x, i) => x && moves[i].color === 'w'))
  const black = accuracy(rows.filter((x, i) => x && moves[i].color === 'b'))
  const here = branch ? branch.moves[branch.cursor - 1] : move
  const fen = branch ? here?.after || branch.fen : drill && tryMove ? tryMove.after : move?.after || m.s.start
  const range = branch?.moves.length ?? count,
    cursor = branch?.cursor ?? ply
  const prefix = move ? num(move) + ' ' + move.san : t('Старт', 'Start')
  const status = complete
    ? t('Уточнено', 'Refined')
    : n
      ? t('Уточнение', 'Refining')
      : t('Первый проход', 'First pass')
  const progress = n || rows.length
  function normal() {
    explore(undefined)
    show(false)
    train('')
    guess(undefined)
    guard.current()
  }
  function go(k: number) {
    normal()
    const next = clamp(k, 0, count)
    seek(next)
    write('ply.' + m.id, next)
    set('')
  }
  function shift(k: number) {
    if (!branch) {
      go(k)
      return
    }
    explore({ ...branch, cursor: clamp(k, 0, range) })
  }
  function line(start: string, pv: string[], label: string) {
    normal()
    const list = run(start, pv)
    if (list.length) explore({ fen: start, moves: list, label, cursor: 1 })
  }
  useEffect(() => {
    const bar = strip.current,
      el = bar?.querySelector<HTMLElement>('[aria-current=true]')
    if (el && bar) bar.scrollLeft = el.offsetLeft - bar.clientWidth / 2 + el.clientWidth / 2
  }, [ply, branch, drill])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (panel || drill || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        shift(cursor + (e.key === 'ArrowRight' ? 1 : -1))
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  useEffect(() => () => guard.current(), [])
  async function attempt(u: string) {
    if (!trap) return
    const attempt = play(new Chess(move.after), u)
    guess(attempt)
    if (soundDefence(trap, u)) {
      train('yes')
      fx('activate')
      return
    }
    if (u === trap.bait.pv[0]) {
      train('no')
      return
    }
    train('thinking')
    const kit = engine()
    let valid = true
    guard.current = () => {
      valid = false
      kit.stop()
    }
    try {
      const b = new Chess(attempt.after)
      const value = b.isCheckmate()
        ? 19999
        : b.isGameOver()
          ? 0
          : -(await kit.search(attempt.after, 78000))[0].cp
      if (!valid) return
      const good = soundDefence(trap, u, value)
      train(good ? 'yes' : 'no')
      if (good) fx('activate')
    } catch {
      if (valid) train('retry')
    } finally {
      kit.stop()
    }
  }
  function practice(u: string) {
    const step = play(new Chess(fen), u)
    const base = branch?.fen || move?.before || m.s.start
    explore({
      fen: base,
      moves: [...(branch?.moves || []).slice(0, cursor), step],
      label: t('Своя линия', 'Your line'),
      cursor: cursor + 1,
    })
    fx('move')
  }
  function defence() {
    normal()
    train('ask')
    flip(opposite(side(move.color)))
  }
  function openPractice() {
    normal()
    show(true)
    explore({
      fen: move?.before || m.s.start,
      label: t('Переиграйте ход', 'Try another move'),
      moves: [],
      cursor: 0,
    })
  }
  const chart = rows
    .map((row, i) =>
      row
        ? [
            (100 * (i + 1)) / count,
            50 - 45 * Math.tanh((row.actual.cp * (moves[i].color === 'w' ? 1 : -1)) / 390),
          ]
        : null,
    )
    .filter(Boolean) as number[][]
  const points = [[0, 50], ...chart].map((x) => x.join(',')).join(' ')
  function save() {
    const a = document.createElement('a'),
      url = URL.createObjectURL(new Blob([exportGame(m.s)], { type: 'application/x-chess-pgn' }))
    a.href = url
    a.download = 'Tricky-Chess-' + new Date(m.time).toISOString().slice(0, 10) + '.pgn'
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  function variation(f: string, pv: string[], label: string, kind = '') {
    const arr = run(f, pv.slice(0, 4))
    if (!arr.length) return null
    return (
      <button className={'line ' + kind} onClick={() => line(f, pv, label)}>
        <span>{label}</span>
        <b>{arr.map((v) => v.san).join(' ')}</b>
        <I n="right" />
      </button>
    )
  }
  const label = (kind: Mark) => (en || kind === 'Tricky' ? kind : names[kind])
  const describe = (row: Assessment) => (row.trap ? 'Tricky · ' : '') + label(row.grade)
  const note = a && !branch && !drill ? { label: describe(a), icon: <MoveVerdict row={a} /> } : undefined
  const tags = [
    t('Вилка', 'Fork'),
    t('Жертва', 'Sacrifice'),
    t('Матовая атака', 'Mating attack'),
    t('Ловушка', 'Trap'),
  ]
  const reply = trap && run(move.after, trap.bait.pv.slice(0, 2))[1]
  const trapName =
    reply && pinned(reply)
      ? t('Связка', 'Pin')
      : trap
        ? tags[['fork', 'offer', 'mate', 'line'].indexOf(trap.motif)]
        : ''
  return (
    <main className="layout book">
      <div className="reviewBoard">
        <Table
          moves={displayed(moves, ply, branch, drill ? tryMove : undefined)}
          bottom={bottom}
          fen={fen}
          last={drill && tryMove ? code(tryMove) : here ? code(here) : undefined}
          moveNote={note}
          action={drill === 'ask' ? attempt : custom ? practice : undefined}
        />
        <div className="scrub">
          <Tool n="flip" hint={t('Развернуть доску', 'Flip board')} act={() => flip(opposite(bottom))} />
          {!drill ? (
            <>
              <Tool n="first" hint={t('К началу', 'First move')} disabled={!cursor} act={() => shift(0)} />
              <Tool
                n="left"
                hint={t('Назад', 'Previous move')}
                disabled={!cursor}
                act={() => shift(cursor - 1)}
              />
              <span>
                {cursor} / {range}
              </span>
              <Tool
                n="right"
                hint={t('Вперёд', 'Next move')}
                disabled={cursor === range}
                act={() => shift(cursor + 1)}
              />
              <Tool
                n="last"
                hint={t('К концу', 'Last move')}
                disabled={cursor === range}
                act={() => shift(range)}
              />
            </>
          ) : (
            <span>{t('Найдите защиту', 'Find a defence')}</span>
          )}
          <button className="small" onClick={() => set('export')}>
            PGN
          </button>
        </div>
      </div>
      <section className="rail">
        <div className="row tools">
          <button className="small" onClick={exit}>
            <I n="back" />
            {m.mode === 'room' ? t('В комнату', 'Room') : t('Меню', 'Menu')}
          </button>
          {!drill && !branch && (
            <button
              className="plot"
              aria-label={t('График перевеса. Выбрать ход', 'Evaluation chart. Select move')}
              onClick={(e) => {
                const box = e.currentTarget.getBoundingClientRect()
                go(Math.round(((e.clientX - box.x) / box.width) * count))
              }}
            >
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
                <polygon
                  points={'0,100 ' + points + ' ' + (chart.at(-1)?.[0] || 0) + ',100'}
                  fill="#efd5a8"
                />
                <polyline points="0,50 100,50" stroke="#958671" strokeDasharray="1 1" />
                <line
                  x1={(ply * 100) / count}
                  x2={(ply * 100) / count}
                  y1="0"
                  y2="100"
                  stroke="#f7794d"
                  strokeWidth="2.5"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            </button>
          )}
          <button className="small accent" onClick={() => set('summary')}>
            <I n="chart" />
            {t('Итоги', 'Summary')} {result(m.s)}
          </button>
        </div>
        {error && (
          <button className="secondary" onClick={retry}>
            {t('Продолжить расчёт', 'Resume analysis')}
          </button>
        )}
        {!drill && !branch ? (
          <>
            <div className="curve">
              <div className="row">
                <span>
                  <i className="disc white" /> {white}
                </span>
                <small data-refined={n}>
                  {status} · {progress}/{count}
                </small>
                <span>
                  {black} <i className="disc black" />
                </span>
              </div>
            </div>
            <div className="strip" ref={strip}>
              {moves.map((v, i) => (
                <button
                  key={i}
                  className={rows[i]?.trap ? 'Tricky' : undefined}
                  aria-current={i === selected}
                  title={rows[i] ? describe(rows[i]) : undefined}
                  aria-label={num(v) + ' ' + v.san + (rows[i] ? ' · ' + describe(rows[i]) : '')}
                  onClick={() => go(i + 1)}
                >
                  <small>{num(v)}</small>
                  {v.san}
                  <span className="markSlot">{rows[i] && <MoveVerdict row={rows[i]} />}</span>
                </button>
              ))}
            </div>
            <div className="analysis">
              <div className="row">
                <h2 className={trap ? 'Tricky' : undefined}>{prefix}</h2>
                {a && (
                  <>
                    <span className={'grade ' + a.grade} title={a.grade}>
                      <MoveMark kind={a.grade} /> {label(a.grade)}
                    </span>
                    <b className="score">{score(a.actual, move.color === 'w')}</b>
                  </>
                )}
              </div>
              {!move ? (
                <p>{t('Начальная позиция. Выберите ход.', 'Starting position. Select a move.')}</p>
              ) : !a ? (
                <p>{t('Считаю варианты…', 'Calculating lines…')}</p>
              ) : (
                <>
                  <p>
                    {!a.deep && <b>{t('Предварительно. ', 'Preliminary. ')}</b>}
                    {explain(move, a, t)}
                  </p>
                  {variation(
                    move.before,
                    a.best.pv,
                    t('Лучший ход', 'Best line') + ' ' + score(a.best, move.color === 'w'),
                  )}
                  {a.loss > 0 && variation(move.before, a.actual.pv, t('Ответ', 'Reply'))}
                  {trap && (
                    <div className="trap">
                      <div className="row">
                        <b>
                          <MoveMark kind="Tricky" />
                          Tricky
                        </b>
                        <span>{trapName}</span>
                      </div>
                      <p>
                        {a.offer && reveal(move, trap, t) + ' '}
                        {trapStory(moves, rows, selected, t)}
                      </p>
                      {variation(move.after, trap.bait.pv, t('Приманка', 'Bait'), 'bait')}
                      <div className="answers">
                        <small>{t('Защита', 'Defence')}</small>
                        {trap.defences.map((l) => (
                          <button
                            key={l.pv[0]}
                            onClick={() => line(move.after, l.pv, t('Защита', 'Defence'))}
                          >
                            {run(move.after, l.pv.slice(0, 1))[0]?.san}
                          </button>
                        ))}
                      </div>
                      <button className="secondary" onClick={defence}>
                        {t('Найти защиту', 'Find a defence')}
                      </button>
                    </div>
                  )}
                  {!trap && a.offer && variation(move.after, a.offer.pv, t('Жертва', 'Sacrifice'))}
                  {rows[selected - 1]?.trap && (
                    <p className="after">{trapStory(moves, rows, selected - 1, t)}</p>
                  )}
                </>
              )}
            </div>
            <div className="pair">
              <button className="secondary" onClick={() => set('key')}>
                {t('Все ходы', 'All moves')}
              </button>
              <button className="secondary" onClick={openPractice}>
                {t('Переиграть', 'Try again')}
              </button>
            </div>
          </>
        ) : drill ? (
          <div className="exercise">
            <h2>{drill === 'yes' ? t('Защита найдена', 'Well defended') : t('После ', 'After ') + prefix}</h2>
            <p role="status">
              {drill === 'ask'
                ? t(
                    'Найдите ответ за ' + (move.color === 'w' ? 'чёрных.' : 'белых.'),
                    'Find a defence for ' + (move.color === 'w' ? 'Black.' : 'White.'),
                  )
                : drill === 'yes'
                  ? t(tryMove?.san + ' спасает от ловушки.', tryMove?.san + ' avoids the trap.')
                  : drill === 'no'
                    ? t(
                        tryMove?.san + ' уступает более надёжной защите.',
                        tryMove?.san + ' misses a stronger defence.',
                      )
                    : drill === 'thinking'
                      ? t('Проверяю ход…', 'Checking move…')
                      : t('Расчёт прерван.', 'Analysis interrupted.')}
            </p>
            {['no', 'retry'].includes(drill) && (
              <button className="primary" onClick={defence}>
                {t('Ещё попытка', 'Try again')}
              </button>
            )}
            <button className="secondary" onClick={normal}>
              {t('К разбору', 'Back to review')}
            </button>
          </div>
        ) : (
          branch && (
            <div className="exercise">
              <h2>{branch.label}</h2>
              <p>
                {custom
                  ? t(
                      'Сделайте ход на доске за любую сторону по очереди.',
                      'Move the pieces for each side in turn.',
                    )
                  : t('Листайте вариант стрелками под доской.', 'Step through the line below the board.')}
              </p>
              <div className="chips">
                {branch.moves.map((v, i) => (
                  <button aria-pressed={i === branch.cursor - 1} key={i} onClick={() => shift(i + 1)}>
                    {num(v)} {v.san}
                  </button>
                ))}
              </div>
              {!custom && (
                <button className="secondary" onClick={() => show(true)}>
                  {t('Сыграть свой вариант', 'Play your line')}
                </button>
              )}
              <button className="primary" onClick={normal}>
                {t('К разбору', 'Back to review')}
              </button>
            </div>
          )
        )}
      </section>
      {panel === 'summary' && (
        <Popup title={t('Итоги', 'Summary') + ' · ' + result(m.s)} close={() => set('')}>
          <p>
            {end(m.s.end!)} · {status} {progress}/{count}
          </p>
          <div className="stats">
            <b>{t('Точность', 'Accuracy')}</b>
            <b>
              <i className="disc white" /> {white}
            </b>
            <b>
              <i className="disc black" /> {black}
            </b>
            {[...grades, 'Tricky' as const].map((g) => (
              <div key={g} className={g}>
                <span>
                  <MoveMark kind={g} /> {label(g)}
                </span>
                {['w', 'b'].map((c) => (
                  <b key={c}>
                    {
                      rows.filter(
                        (x, i) => x && moves[i].color === c && (g === 'Tricky' ? x.trap : x.grade === g),
                      ).length
                    }
                  </b>
                ))}
              </div>
            ))}
          </div>
          <button className="primary" onClick={() => set('key')}>
            {t('Ключевые моменты', 'Key moments')}
          </button>
          <details>
            <summary>{t('Что означают числа', 'How to read the scores')}</summary>
            <p>
              {t(
                'Плюс в пользу белых, минус в пользу чёрных. Единица примерно равна пешке. M — мат. Точность падает с потерей шансов на победу. Tricky отмечает ловушку отдельно от качества хода.',
                'Positive scores favour White, negative favour Black. One unit is about one pawn. M means mate. Accuracy reflects drops in winning chances. Tricky marks traps independently of move quality.',
              )}
            </p>
          </details>
        </Popup>
      )}
      {panel === 'key' && (
        <Popup title={t('Ходы', 'Moves')} close={() => set('')}>
          <h3>{t('Ключевые моменты', 'Key moments')}</h3>
          <div className="chips">
            {rows.map(
              (x, i) =>
                keyMove(x) && (
                  <button
                    key={i}
                    className={x.trap ? 'Tricky' : x.grade}
                    title={describe(x)}
                    aria-label={num(moves[i]) + ' ' + moves[i].san + ' · ' + describe(x)}
                    onClick={() => go(i + 1)}
                  >
                    {num(moves[i])} {moves[i].san}
                    <span className="markSlot">
                      <MoveVerdict row={x} />
                    </span>
                  </button>
                ),
            )}
            {!rows.some((x) => keyMove(x)) && <span>{complete ? '—' : status + '…'}</span>}
          </div>
          <h3>{t('Вся партия', 'Full game')}</h3>
          <div className="allMoves">
            {moves.map((v, i) => (
              <button key={i} onClick={() => go(i + 1)}>
                <span>
                  {num(v)} {v.san}
                </span>
                <span className="moveGrades">
                  {rows[i] ? (
                    <>
                      <span className={rows[i].grade}>
                        <MoveMark kind={rows[i].grade} /> {label(rows[i].grade)}
                      </span>
                      {rows[i].trap && (
                        <span className="Tricky">
                          <MoveMark kind="Tricky" /> Tricky
                        </span>
                      )}
                    </>
                  ) : (
                    '…'
                  )}
                </span>
                <b>{rows[i] ? score(rows[i].actual, v.color === 'w') : ''}</b>
              </button>
            ))}
          </div>
        </Popup>
      )}
      {panel === 'export' && (
        <Popup title="PGN" close={() => set('')}>
          <textarea readOnly rows={7} value={exportGame(m.s)} onClick={(e) => e.currentTarget.select()} />
          <button className="primary" onClick={save}>
            {t('Скачать PGN', 'Save PGN')}
          </button>
        </Popup>
      )}
    </main>
  )
}
