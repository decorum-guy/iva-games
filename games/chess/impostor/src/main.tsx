import cover from '@iva-games/game-registry/art/impostor.webp'
import modelUrl from '../art/impostor-set.glb?url'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/manrope'
import '@fontsource-variable/cormorant-garamond'
import { App } from '@iva-games/chess-match/client'

createRoot(document.getElementById('root')!).render(<App game="impostor" modelUrl={modelUrl} cover={cover} />)
