import { resumeGameAudio } from '@iva-games/session-kit/audio';
import { useLayoutEffect, useRef } from 'react'
import template from '../index.html?raw'
import style from '../style.css?raw'
import poster from '../poster.webp'
import court from '../court.webp'
import fleet from '../fleet.webp'
import { mountValet } from '../game.mjs'

type Language = 'ru' | 'en'
type Connection = {
  path: string
  match: string
  request: <T>(path: string, body?: unknown) => Promise<T>
  exit: () => void
  vote: () => unknown
}
type Props = {
  lang: Language
  connection?: Connection
  invite?: (language: Language) => Promise<boolean>
  voted?: boolean
  canVote?: boolean
}

const sheet = style.replaceAll(':root', ':host').replaceAll('body', '.surface')
const body = template.slice(template.indexOf('<body>')+6, template.indexOf('<script type="module"'))
  .replace('src="poster.png"', 'src="'+poster+'"')

// Use a shadow tree for style isolation. The site disallows frames, including same-origin ones.
export default function ValetRoom(props: Props) {
  const latest = useRef(props)
  const host = useRef<HTMLDivElement>(null)
  const game = useRef<ReturnType<typeof mountValet> | null>(null)
  const match = props.connection?.match
  useLayoutEffect(() => {
    latest.current = props
    if (props.connection) game.current?.refresh()
  }, [props])
  useLayoutEffect(() => {
    const node = host.current!
    const root = node.shadowRoot ?? node.attachShadow({mode:'open'})
    const title = document.title
    // Static, versioned game assets only. Participant names are never injected into the template.
    root.innerHTML = '<style>'+sheet+'</style><div class="surface">'+body+'</div>'
    const room = match ? {
      exit: () => latest.current.connection?.exit(),
      rematch: () => latest.current.connection?.vote(),
      voted: () => !!latest.current.voted,
      canVote: () => !!latest.current.canVote,
      async call(command?: { payload: unknown }) {
        const connection = latest.current.connection
        if (!connection || connection.match !== match) throw Error('Match changed')
        const { path, request } = connection
        const data = await request<{view: {matchId: string}}>(path + (command ? '/actions' : '/match'),
          command ? { ...command, payload: { match, move: command.payload } } : undefined)
        if (data.view.matchId !== match) throw Error('Match changed')
        return data.view
      }
    } : undefined
    game.current = mountValet(root, {
      resumeGameAudio,
      room, lang:latest.current.lang, images:{court,fleet},
      invite: lang => latest.current.invite?.(lang) ?? Promise.resolve(false),
    })
    return () => {
      game.current?.dispose()
      game.current = null
      root.replaceChildren()
      document.title = title
    }
  }, [match])
  return <div ref={host} data-valet="" style={{position:'fixed',inset:0,zIndex:300,overflow:'auto'}} />
}
