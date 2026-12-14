import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Band } from '../foley'
import type { Translate } from './Hud'

export type Language = 'ru' | 'en'
export type Options = {
  ru: boolean
  lang: Language
  t: Translate
  toggleLanguage: () => void
  band: Band
  muted: boolean
  toggleSound: () => void
  reduced: boolean
  toggleMotion: () => void
}
const load = (k: string) => {
  try { return localStorage.getItem('iva.monster-view.' + k) } catch { return null }
}
const save = (k:string,v:string) => {
  try { localStorage.setItem('iva.monster-view.' + k, v) } catch { /* Private browsing. */ }
}

export function useOptions(initial: Language): Options {
  const [lang, language] = useState<Language>(() => {
    const saved = load('lang')
    return saved === 'en' || saved === 'ru' ? saved : initial
  })
  const [muted, mute] = useState(() => load('muted') === 'true')
  const [reduced, reduce] = useState(() => load('still') === null ?
    matchMedia('(prefers-reduced-motion: reduce)').matches : load('still') === 'true')
  const [band] = useState(() => new Band())
  const life = useRef(0)
  useEffect(() => {
    const id = ++life.current
    return () => queueMicrotask(() => { if (life.current === id) band.destroy() })
  },[band])
  useEffect(() => {
    const visibility = () => band.silence(muted || document.hidden)
    visibility()
    const unlock = () => { if (!muted && !document.hidden) band.unlock() }
    const restoreMap = (e: MouseEvent) => {
      if (!e.detail || !(e.target instanceof Element)) return
      const button = e.target.closest<HTMLButtonElement>('.mv button')
      if (button && document.activeElement === button && !button.closest('dialog')) button.blur()
    }
    const followFocus = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return
      // The portal's navigation is still mounted behind this full-screen view.
      const controls = Array.from(document.querySelectorAll<HTMLElement>(
        '.mv button:enabled,.mv a[href],.room-tools-toggle:enabled',
      )).filter((node) => node.tabIndex >= 0 && node.getClientRects().length && getComputedStyle(node).visibility === 'visible')
      if (!controls.length) return
      const i = controls.findIndex((b) => b === document.activeElement)
      const next = i < 0 ? e.shiftKey ? controls.length - 1 : 0 : (i + (e.shiftKey ? -1 : 1) + controls.length) % controls.length
      e.preventDefault()
      controls[next].focus()
    }
    window.addEventListener('keydown',followFocus)
    window.addEventListener('click',restoreMap)
    document.addEventListener('visibilitychange',visibility)
    window.addEventListener('pointerdown',unlock,true)
    window.addEventListener('keydown',unlock,true)
    return () => {
      window.removeEventListener('keydown',followFocus)
      window.removeEventListener('click',restoreMap)
      document.removeEventListener('visibilitychange',visibility)
      window.removeEventListener('pointerdown',unlock,true)
      window.removeEventListener('keydown',unlock,true)
    }
  },[band,muted])
  const toggleSound = () => {
    band.silence(!muted)
    if (muted) { band.unlock(); band.play('camera') }
    mute(!muted)
    save('muted',String(!muted))
  }
  const toggleMotion = () => {
    reduce(!reduced)
    save('still',String(!reduced))
  }
  const ru = lang === 'ru'
  const toggleLanguage = () => {
    const next = ru ? 'en' : 'ru'
    language(next)
    save('lang',next)
  }
  return { ru, lang, t:(a,b) => ru ? a : b, toggleLanguage, band, muted, toggleSound, reduced, toggleMotion }
}

export function Sound({ options: { muted, toggleSound, t } }: { options: Options }) {
  const label = muted ? t('Включить звук','Enable sound') : t('Выключить звук','Mute sound')
  return <button aria-pressed={!muted} data-do="sound" onClick={toggleSound} title={label} aria-label={label}>
    <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 9 L7 9 L12 5 V19 L7 15 H3Z" fill="currentColor"/>
      <path d={muted ? 'M16 9l6 6m0-6l-6 6' : 'M16 9q2 3 0 6M19 5q6 7 0 14'}/>
    </svg>
  </button>
}
export function Settings({ options: o }: { options: Options }) {
  const { t } = o
  return <div className="mv-settings">
    <button onClick={o.toggleLanguage}>{t('Язык','Language')}<b>{o.ru ? 'English' : 'Русский'}</b></button>
    <button onClick={o.toggleSound} aria-pressed={!o.muted}>{t('Звук','Sound')}<b>{o.muted ? t('Выкл.','Off') : t('Вкл.','On')}</b></button>
    <button onClick={o.toggleMotion} aria-pressed={o.reduced}>{t('Движение','Motion')}<b>{o.reduced ? t('Меньше','Reduced') : t('Обычное','Full')}</b></button>
  </div>
}

export function Popup({ t, title, onClose, children, wide = false }:{
  t: Translate; title: string; onClose: () => void; children: ReactNode; wide?: boolean
}) {
  const node = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const d = node.current!
    d.showModal()
    return () => d.close()
  },[])
  return <dialog className={'mv-popup' + (wide ? ' mv-wide' : '')} ref={node} aria-label={title}
    onCancel={(e) => { e.preventDefault(); onClose() }} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
    <div>
      <header><h2>{title}</h2><button className="mv-close" onClick={onClose} aria-label={t('Закрыть','Close')}>×</button></header>
      {children}
    </div>
  </dialog>
}
