import { createRoot } from 'react-dom/client'
import '@fontsource-variable/manrope'
import '@fontsource-variable/cormorant-garamond'
import { App } from './ui/App'
import './ui/umbra.css'
createRoot(document.getElementById('root')!).render(<App />)
