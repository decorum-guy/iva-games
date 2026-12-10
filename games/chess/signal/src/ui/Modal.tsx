import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
export function Modal({
  title,
  onClose,
  children,
  closeLabel,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  closeLabel: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      className="signal-modal"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      aria-label={title}
    >
      <header>
        <h2>{title}</h2>
        <button className="icon-button" onClick={onClose} aria-label={closeLabel}>
          ×
        </button>
      </header>
      {children}
    </dialog>
  )
}
