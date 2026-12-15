import { useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes } from 'react'
import { tutorialOpenings, type TutorialGame } from './tutorial-openings'
import './tutorial.css'

export type { TutorialGame } from './tutorial-openings'

type EntryProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & {
  game: TutorialGame
  language: 'ru' | 'en'
  onStart(): void
  resume?: boolean
}

type OpeningProps = Pick<EntryProps, 'game' | 'language'> & {
  reviewing?: boolean
  onNext(): void
  onLeave(): void
}

export function TutorialOpening({ game, language, reviewing, onNext, onLeave }: OpeningProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const ru = language === 'ru'
  const index = ru ? 0 : 1
  const opening = tutorialOpenings[game]
  useLayoutEffect(() => {
    const modal = dialog.current!
    modal.showModal()
    return () => modal.close()
  }, [])

  return <dialog ref={dialog} className="chess-tutorial-intro" lang={language}
    aria-labelledby={heading} onCancel={event => {
      event.preventDefault()
      if (reviewing) onNext()
      else onLeave()
    }} onKeyDown={event => event.stopPropagation()}>
    <h2 id={heading} tabIndex={-1} autoFocus>{opening.title[index]}</h2>
    <p>{opening.change[index]}</p>
    <p>{opening.rule[index]}</p>
    <p className="chess-tutorial-example">{opening.exercise[index]}</p>
    <div className="chess-tutorial-actions">
      <button type="button" data-testid="tutorial-start" onClick={onNext}>
        {reviewing ? (ru ? 'К упражнению' : 'Back to exercise') : (ru ? 'К первому упражнению' : 'Start the first exercise')}
      </button>
      <button type="button" onClick={onLeave}>
        {reviewing ? (ru ? 'Выйти из обучения' : 'Leave tutorial') : (ru ? 'Назад' : 'Back')}
      </button>
    </div>
  </dialog>
}

export function TutorialEntry({ game, language, onStart, resume, children, className = '', ...button }: EntryProps) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)

  function leave(start: boolean) {
    setOpen(false)
    if (start) onStart()
    else trigger.current?.focus({ preventScroll: true })
  }

  return <>
    <button type="button" {...button} className={`chess-tutorial-trigger ${className}`} ref={trigger} aria-haspopup={resume ? undefined : 'dialog'}
      onClick={() => resume ? onStart() : setOpen(true)}>{children}</button>
    {open && <TutorialOpening game={game} language={language} onNext={() => leave(true)} onLeave={() => leave(false)} />}
  </>
}
