import { useLayoutEffect, useState } from 'react'
import { Room } from './remote'
import { loadPractice, newPractice, Practice, type Connection } from './session'
import { Harbour } from './ui/Map'
import { Home } from './ui/Home'
import { Play } from './ui/Play'
import { Lesson } from './ui/Lesson'
import { useOptions, type Language } from './ui/preferences'
import './ui/stage.css'
import './ui/table.css'
import './ui/small.css'
import './ui/stability.css'

export type Entry = {
  lang: Language
  invite?: (language: Language) => Promise<boolean>
  connection?: Connection
  canVote?: boolean
  voted?: boolean
}

export default function MonsterView(entry: Entry) {
  return <Harbour><Visit {...entry}/></Harbour>
}

function Visit({ lang,invite,connection,voted,canVote }: Entry) {
  const options = useOptions(lang)
  const [room] = useState(() => connection ? new Room(connection) : undefined)
  const [local, setLocal] = useState<Practice>()
  const [lesson, learn] = useState(false)
  const session = room ?? local
  useLayoutEffect(() => session?.start(), [session])
  useLayoutEffect(() => { session?.pause(lesson) }, [session,lesson])
  const teach = () => learn(true)
  const leave = () => { if (connection) connection.exit(); else setLocal(undefined) }
  const resume = () => {
    const saved = loadPractice()
    if (saved) setLocal(new Practice(saved.match,saved.elapsed))
  }
  if (lesson) return <Lesson options={options} active={!!session} online={!!room} leave={() => learn(false)}/>
  if (session) return <Play options={options} session={session} lesson={teach} home={leave}
    live={connection} voted={voted} canVote={canVote} restart={(proposal) => local && setLocal(local.again(proposal))}/>
  return <Home options={options} invite={invite} lesson={teach} resume={resume}
    begin={(count,difficulty) => setLocal(newPractice(count,difficulty))}/>
}
