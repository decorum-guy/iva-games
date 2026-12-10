import { useEffect, useRef, useState } from 'react'

type Seat = { roomId: string; token: string; side: 'white' | 'black' }
export function useDirectInvitation(open: (id: string) => void) {
  const tried = useRef(false)
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('room')
    if (id === null || tried.current) return
    tried.current = true
    open(id)
  }, [])
}
export function invalidSignedLink(hash: string, room: { invite?: string } | null) {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  return (params.has('room') || params.has('invite')) && (!room || (params.has('invite') && !room.invite))
}
export function archivedSeat<T extends Seat>(game: string, id: string, current: T | null): Seat | null {
  if (current?.roomId === id) return current
  try {
    const seat = JSON.parse(localStorage.getItem('chess.seat.' + game + '.' + id) ?? 'null') as Seat | null
    return seat?.roomId === id &&
      typeof seat.token === 'string' &&
      (seat.side === 'white' || seat.side === 'black')
      ? seat
      : null
  } catch {
    return null
  }
}
export function rememberSeat(game: string, current: Seat | null, next: Seat) {
  try {
    for (const seat of [current, next])
      if (seat) localStorage.setItem('chess.seat.' + game + '.' + seat.roomId, JSON.stringify(seat))
  } catch {
    /* The active seat is still held by the game. */
  }
  const url = new URL(location.href)
  url.searchParams.set('room', next.roomId)
  history.replaceState(history.state, '', url)
}
export function invitationError(code: string, ru: boolean) {
  if (['roomFull', 'full'].includes(code)) return ru ? 'Оба места в комнате заняты.' : 'Both seats are taken.'
  if (['roomMissing', 'missing', 'roomExpired', 'finished', 'invalidMessage', 'inviteInvalid'].includes(code))
    return ru ? 'Комната закрыта или ссылка недействительна.' : 'This room is closed or the link is invalid.'
  if (['notYourSeat', 'session'].includes(code))
    return ru ? 'Это место недоступно в этом браузере.' : 'This seat is unavailable in this browser.'
  return ru
    ? 'Не удалось подключиться. Проверьте соединение и повторите.'
    : 'Could not connect. Check the connection and try again.'
}
export function InviteAddress({ game, roomId, ru }: { game: string; roomId: string; ru: boolean }) {
  const ref = useRef<HTMLInputElement>(null),
    [status, setStatus] = useState('')
  const url = new URL('/' + game + '/', location.origin)
  url.searchParams.set('room', roomId)
  return (
    <>
      <input
        ref={ref}
        readOnly
        aria-label={ru ? 'Пригласительная ссылка' : 'Invite link'}
        value={url.href}
        onFocus={(e) => e.currentTarget.select()}
        style={{ maxWidth: '100%', boxSizing: 'border-box', minWidth: 0 }}
      />
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url.href)
            setStatus('copied')
          } catch {
            ref.current?.focus()
            ref.current?.select()
            setStatus('manual')
          }
        }}
      >
        {ru ? 'Скопировать ссылку' : 'Copy invite link'}
      </button>
      {status && (
        <span role="status">
          {status === 'copied'
            ? ru
              ? 'Ссылка скопирована'
              : 'Link copied'
            : ru
              ? 'Ссылка выделена. Скопируйте её.'
              : 'The link is selected. Copy it now.'}
        </span>
      )}
    </>
  )
}
