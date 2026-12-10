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

export function TutorialEntry({ game, language, onStart, resume, children, className = '', ...button }: EntryProps) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const ru = language === 'ru'
  const index = ru ? 0 : 1
  const opening = tutorialOpenings[game]

  useLayoutEffect(() => {
    if (!open) return
    const modal = dialog.current
    if (!modal) return
    modal.showModal()
    return () => modal.close()
  }, [open])

  function leave(start: boolean) {
    dialog.current?.close()
    setOpen(false)
    if (start) onStart()
    else trigger.current?.focus({ preventScroll: true })
  }

  return <>
    <button type="button" {...button} className={`chess-tutorial-trigger ${className}`} ref={trigger} aria-haspopup={resume ? undefined : 'dialog'}
      onClick={() => resume ? onStart() : setOpen(true)}>{children}</button>
    {open && <dialog ref={dialog} className="chess-tutorial-intro" lang={language}
      aria-labelledby={heading} onCancel={event => { event.preventDefault(); leave(false) }}
      onKeyDown={event => event.stopPropagation()}>
      <h2 id={heading} tabIndex={-1} autoFocus>{opening.title[index]}</h2>
      <p>{opening.change[index]}</p>
      <p>{opening.rule[index]}</p>
      <p className="chess-tutorial-example">{opening.exercise[index]}</p>
      <div className="chess-tutorial-actions">
        <button type="button" data-testid="tutorial-start" onClick={() => leave(true)}>{ru ? 'К первому упражнению' : 'Start the first exercise'}</button>
        <button type="button" onClick={() => leave(false)}>{ru ? 'Назад' : 'Back'}</button>
      </div>
    </dialog>}
  </>
}
