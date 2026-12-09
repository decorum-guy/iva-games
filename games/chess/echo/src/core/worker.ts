import { choose } from '@chess-2/echo/engine'
import type { State } from '@chess-2/echo/core'
self.onmessage=(event:MessageEvent<{state:State;level:number}>)=>self.postMessage(choose(event.data.state,event.data.level))
