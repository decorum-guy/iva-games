import { ChessCameraControl, useChessCameraOpening } from './camera'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode, CSSProperties } from 'react'
import type { Side } from '@chess-2/engine-sdk/geometry'
import type { TableTheme } from './theme'
import { read, write } from './room'
import { unlockSound } from './sound'
import './table.css'

export type L10n = (ru: string, en: string) => string
export type Preference = { ru: boolean; sound: boolean; three: boolean; lowAngle: boolean; level: number; side: Side }
export type Page = 'menu' | 'new' | 'friend' | 'settings' | 'help' | 'lesson' | 'local' | 'online'
export const colorName = (side: Side, t: L10n) => side === 'white' ? t('Белые', 'White') : t('Чёрные', 'Black')
export function usePreference(id: string) {
  const [pref, set] = useState<Preference>(() => read('iva-table.' + id + '.settings', {
    ru: true, sound: true, three: true, lowAngle: false, level: 4, side: 'white',
  }))
  useEffect(() => {
    document.documentElement.lang = pref.ru ? 'ru' : 'en'
    write('iva-table.' + id + '.settings', pref)
  }, [id, pref])
  const change = <K extends keyof Preference>(key: K, value: Preference[K]) => {
    set(current => ({ ...current, [key]: value }))
    if (key === 'sound' && value) unlockSound(true)
  }
  return { pref, change, t: ((ru, en) => pref.ru ? ru : en) as L10n }
}

const iconPaths = {
  start: 'M6 4l13 8-13 8z',
  lesson: 'M3 5q5-2 9 1q4-3 9-1v13q-5-2-9 1q-4-3-9-1zM12 6v13',
  friend: 'M5 8a3.1 3.1 0 1 0 6.2 0a3.1 3.1 0 1 0-6.2 0M2 19v-2q0-4 6-4t6 4v2M15 5a3 3 0 0 1 0 6m1 2q6 0 6 5',
  settings: 'M3 7h6m4 0h8M3 17h11m4 0h3M9 4v6m6 4v6',
  rotate: 'M4 10a8 8 0 1 1 2 8M4 4v6h6',
  angle: 'M3 17l15-11 3 11zM8 17l10-11',
  copy: 'M8 7h12v14H8zM15 7V3H4v13h4',
  scout: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 12l6-6M12 2v3m0 14v3M2 12h3m14 0h3',
}
export function TableIcon({ name }: { name: keyof typeof iconPaths }) {
  return <svg className="ct-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={iconPaths[name]} /></svg>
}

export function Header({ title, t, pref, change, menu }: {
  title: string; t: L10n; pref: Preference
  change: <K extends keyof Preference>(key: K, value: Preference[K]) => void
  menu?: () => void
}) {
  useEffect(() => { document.title = title + ' · Iva Games' }, [title])
  return <header className="ct-header">
    <a className="ct-brand chess-collection-link" href="/" aria-label={t('Все шахматы', 'All chess games')}>
      <i aria-hidden="true" />{title}
    </a>
    <div className="ct-toolbar">
      <button onClick={() => change('ru', !pref.ru)} lang={pref.ru ? 'en' : 'ru'} aria-label={t('English', 'Русский')}>{pref.ru ? 'EN' : 'RU'}</button>
      <button className="ct-sound" aria-pressed={pref.sound} aria-label={t('Звук', 'Sound')} onClick={() => change('sound', !pref.sound)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" width="21" height="21" aria-hidden="true">
          <path d="M3 9h4l5-4v14l-5-4H3z" />
          {pref.sound ? <path d="M16 8c2.4 2.4 2.4 5.6 0 8m2.8-11c4.2 4.2 4.2 9.8 0 14" /> : <path d="m16 9 5 6m0-6-5 6" />}
        </svg>
      </button>
      {menu ? <button onClick={menu}>{t('Меню', 'Menu')}</button> : null}
    </div>
  </header>
}
export function Table({ theme, page, header, board, top, bottom, panel, controls }: {
  theme: TableTheme; page?: Page; header: ReactNode; board: ReactNode; top: ReactNode; bottom: ReactNode
  panel: ReactNode; controls: ReactNode
}) {
  useChessCameraOpening(page === 'lesson' || page === 'local' || page === 'online' ? page : 'menu')
  const p = theme.palette
  const style = {
    '--ct-light': p.light, '--ct-dark': p.dark, '--ct-fog': p.fog, '--ct-fog-light': p.fogLight,
    '--ct-frame': p.frame, '--ct-inlay': p.inlay ?? p.rim, '--ct-rim': p.rim, '--ct-signal': p.signal, '--ct-target': p.target,
    '--ct-danger': p.danger, '--ct-white': p.white, '--ct-black': p.black,
  } as CSSProperties
  return <main className={'ct-app ' + theme.id} data-page={page} style={style}>
    {header}
    <div className="ct-shell">
      <section className="ct-table">
        <div className="ct-row">{top}</div>
        {board}
        <div className="ct-row">{bottom}{controls}</div>
      </section>
      <aside className="ct-panel">{panel}</aside>
    </div>
  </main>
}
export function BoardTools({ t, pref, change, onFlip, flipped }: {
  t: L10n; pref: Preference; change: <K extends keyof Preference>(key: K, value: Preference[K]) => void
  flipped: boolean; onFlip: () => void
}) {
  return <div className="ct-toolbar ct-board-tools">
    <button aria-pressed={!pref.three} onClick={() => change('three', false)}>2D</button>
    <button aria-pressed={pref.three} onClick={() => change('three', true)}>3D</button>
    {pref.three && <ChessCameraControl ru={pref.ru} />}
    <button aria-pressed={flipped} aria-label={t('Развернуть доску', 'Flip board')} title={t('Развернуть доску', 'Flip board')} onClick={onFlip}><TableIcon name="rotate" /></button>
  </div>
}
export function Player({ side, title, active, children }: { side: Side; title: string; active?: boolean; children?: ReactNode }) {
  return <div className={'ct-player ct-' + side + (active ? ' ct-active' : '')}>
    <i aria-hidden="true" /><strong>{title}</strong>{children}
  </div>
}
export function BotOptions({ t, pref, change }: {
  t: L10n; pref: Preference; change: <K extends keyof Preference>(key: K, value: Preference[K]) => void
}) {
  return <>
    <label className="ct-field">{t('Движок · уровень', 'Engine · level')}
      <select value={pref.level} onChange={event => change('level', Number(event.target.value))}>
        {Array.from({ length: 10 }, (_, n) => <option key={n + 1} value={n + 1}>{n + 1}/10</option>)}
      </select>
    </label>
    <details className="ct-details">
      <summary>{t('Выбор цвета', 'Choose side')}</summary>
      <label className="ct-field">{t('Ваш цвет', 'Your pieces')}
        <select value={pref.side} onChange={event => change('side', event.target.value as Side)}>
          {(['white', 'black'] as const).map(side => <option value={side} key={side}>{colorName(side, t)}</option>)}
        </select>
      </label>
    </details>
  </>
}
export function InvitePanel({ url, t }: { url: string; t: L10n }) {
  const input = useRef<HTMLInputElement>(null)
  const [copy, setCopy] = useState<'copied' | 'manual'>()
  const label = t('Пригласительная ссылка', 'Invite link')
  return <div className="ct-invite">
    <label className="ct-field" title={url}>{label}
      <input ref={input} readOnly value={url} onFocus={event => event.currentTarget.select()} />
    </label>
    <button className="ct-primary" onClick={async () => {
      try {
        await navigator.clipboard.writeText(url)
        setCopy('copied')
      } catch {
        input.current?.focus(); input.current?.select()
        setCopy('manual')
      }
    }}><TableIcon name="copy" />{t('Скопировать ссылку', 'Copy invite link')}</button>
    {copy && <p role="status">{copy === 'copied' ? t('Ссылка скопирована', 'Link copied') : t('Адрес выделен. Скопируйте его из поля.', 'The address is selected. Copy it from the field.')}</p>}
  </div>
}
export function networkError(error: string, t: L10n) {
  switch (error) {
    case 'roomMissing': return t('Ссылка недействительна или комната закрыта.', 'This link is invalid or the room has closed.')
    case 'roomFull': return t('В комнате уже два игрока.', 'The room already has two players.')
    case 'guestRequired': case 'notYourSeat': return t('Место недоступно в этом браузере.', 'This seat is unavailable in this browser.')
    case 'staleRevision': return t('Партия обновилась. Повторите действие.', 'The game changed. Try the action again.')
    case 'finished': return t('Партия завершена.', 'This game has ended.')
    case 'rateLimited': return t('Слишком много запросов. Попробуйте чуть позже.', 'Too many requests. Try again shortly.')
    case 'protocolMismatch': return t('Обновите страницу для новой версии игры.', 'Reload the page for the current game version.')
    case 'connection': case 'serverError': return t('Связь прервалась. Восстанавливаем соединение…', 'Connection lost. Reconnecting…')
    default: return t('Действие недоступно. Проверьте текущее положение.', 'That action is unavailable. Check the current position.')
  }
}
