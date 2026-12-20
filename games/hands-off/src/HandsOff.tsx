import { resumeGameAudio } from '@iva-games/session-kit/audio';
import {useLayoutEffect, useRef} from 'react'
import cake from '../fraisier.webp'
import {mount} from '../game.mjs'
import style from '../style.css?raw'
import russian from '../ru.html?raw'
import english from '../en.html?raw'

export default function HandsOff({lang}:{lang:'ru'|'en'}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = ref.current!
    const root = node.shadowRoot ?? node.attachShadow({mode:'open'})
    const title = document.title
    document.title = (lang === 'ru' ? 'Руки прочь!' : 'Hands Off!') + ' · Iva Games'
    root.innerHTML = '<style>'+style+'</style><div class="surface">'+(lang==='en'?english:russian)+'</div>'
    const dispose = mount(root,lang==='en',cake,resumeGameAudio)
    return () => {dispose();root.replaceChildren();document.title=title}
  }, [lang])
  return <div data-hands-off="" ref={ref} lang={lang}/>
}
