import { useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { appendFrame, lessonKey, readFrames, type Decoder } from './lesson-history'
import { TutorialOpening, type TutorialGame } from './TutorialEntry'
import './lesson-nav.css'

export { useSquareKeys } from './board-keys'
export { firstStudy, replayStudy, restoreStudy, studyTarget } from './study'
export { indexIn, isRecord, lessonKey, optionalSquare } from './lesson-history'

export function useLessonJournal<F>(
  game: TutorialGame, first: F, decode: Decoder<F>, legacy?: () => F[],
) {
  const key = lessonKey(game)
  const [frames, render] = useState<F[]>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw === null ? legacy?.() ?? [] : readFrames(raw, decode)
    } catch { return [] }
  })
  const live = useRef(frames)
  const [failed, setFailed] = useState(false)
  const frame = frames.at(-1) ?? first

  // Persist synchronously with the gesture, including a selection just before
  // a reload. Never write from mount, cleanup, a background match or a menu.
  function save(next: F[]) {
    live.current = next
    render(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
      setFailed(false)
    } catch { setFailed(true) }
  }
  function edit(changes: Partial<F> | ((old: F) => Partial<F>)) {
    const current = live.current
    const old = current.at(-1) ?? first
    const patch = typeof changes === 'function' ? changes(old) : changes
    save([...current.slice(0, -1), { ...old, ...patch }])
  }
  function back() {
    if (live.current.length > 1) save(live.current.slice(0, -1))
  }
  // A side exercise can link straight to the last main decision. Advancing
  // to that frame (rather than truncating) keeps Back reversible as well.
  function findPrevious(matches: (step: F) => boolean): F | undefined {
    for (let i = frames.length - 2; i >= 0; i--) {
      if (matches(frames[i])) return frames[i]
    }
    return undefined
  }
  function restart() { save([first]) }
  function begin() { if (!live.current.length) restart() }
  // An empty journal also prevents re-importing completed v1 lessons.
  function finish() { save([]) }
  function advance(next: F) { save(appendFrame(frames, next)) }

  return { frame, resume: frames.length > 0, canBack: frames.length > 1, failed,
    begin, edit, advance, back, restart, finish, findPrevious }
}

// Keep the ordinary board's transient controls out of the lesson, including
// while the player switches between a live game and a lesson in the same tab.
export function useLessonField<F, K extends keyof F>(
  journal: Pick<ReturnType<typeof useLessonJournal<F>>, 'frame' | 'edit'>,
  active: boolean, key: K, initial: F[K],
): [F[K], Dispatch<SetStateAction<F[K]>>] {
  const [outside, setOutside] = useState(initial)
  if (!active) return [outside, setOutside]
  return [journal.frame[key] ?? initial, value => journal.edit(old => {
    const next = typeof value === 'function'
      ? (value as (previous: F[K]) => F[K])(old[key] ?? initial)
      : value
    const changes: Partial<F> = {}
    changes[key] = next
    return changes
  })]
}

type Navigation = {
  game: TutorialGame
  ru: boolean
  back?: () => void
  restart(): void
  restartText?: string
  leave(): void
  failed?: boolean
}

export function LessonNav({ game, ru, back, restart, restartText, leave, failed }: Navigation) {
  const [review, setReview] = useState(false)
  const again = ru ? 'Начать обучение заново' : 'Restart tutorial'
  const exit = ru ? 'Выйти из обучения' : 'Leave tutorial'
  return <>
    <nav className="chess-lesson-nav" aria-label={ru ? 'Управление обучением' : 'Tutorial controls'}>
      <button type="button" onClick={back ?? (() => setReview(true))}
        aria-haspopup={back ? undefined : 'dialog'} title={back ? undefined : ru ? 'Показать цель игры' : 'Review the goal'}>
        {ru ? 'Назад' : 'Back'}
      </button>
      <button type="button" aria-label={again} title={again} onClick={restart}>{restartText ?? (ru ? 'Заново' : 'Restart')}</button>
      <button type="button" aria-label={exit} title={exit} onClick={leave}>{ru ? 'Выйти' : 'Exit'}</button>
      {failed && <span role="alert">{ru ? 'Не удалось сохранить урок в браузере.' : 'Your browser couldn’t save this lesson.'}</span>}
    </nav>
    {review && <TutorialOpening game={game} language={ru ? 'ru' : 'en'} reviewing
      onNext={() => setReview(false)} onLeave={leave} />}
  </>
}
