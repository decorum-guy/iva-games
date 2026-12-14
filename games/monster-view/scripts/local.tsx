import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import MonsterView from '../src/client'

const lang = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'ru'
createRoot(document.getElementById('root')!).render(<StrictMode><MonsterView lang={lang}/></StrictMode>)
