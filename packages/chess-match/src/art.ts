import type { BoardArt } from '@iva-games/chess-table/theme'
import type { Game } from './types'

export const stories = {
  market: ['В портовой Палате мер спор решают на весах. На её столе стоят монеты, гири и ключ от хранилища.',
    'At the port’s Assay House, disputes are settled at the scales. Coins, measures and the vault key stand on its table.'],
  seam: ['На дорожном станке ткачихи края полотна сходятся у последней нити. Обе стороны ведут по ней свои челноки.',
    'On the weaver’s travelling loom, the two selvedges meet at the last thread. Either player may send a shuttle across.'],
  impostor: ['В Театре двух лиц две труппы разыгрывают одну пьесу. У каждого режиссёра есть актёр в чужой маске.',
    'At the Theatre of Two Faces, two companies perform one play. Each director has an actor wearing the other company’s mask.'],
} as const

export const objects = {
  market: [['Монета','Coin'],['Конный курьер','Mounted courier'],['Весы казначея','Treasurer’s scales'],['Сейф','Strongbox'],['Солнце биржи','Exchange sun'],['Ключ хранилища','Vault key']],
  seam: [['Шпулька','Bobbin'],['Челнок','Boat shuttle'],['Игла','Needle'],['Ткацкий гребень','Weaving comb'],['Кружевной веер','Lace fan'],['Рама станка','Warping frame']],
  impostor: [['Пьеро','Pierrot'],['Глашатай','Herald'],['Суфлёр','Prompter'],['Ложа','Theatre box'],['Примадонна','Prima donna'],['Дож','Doge']],
} as const

type Stock = Omit<BoardArt,'url'|'drawFrame'>
const editions: Record<Game,Stock> = {
  market: { name:'assay-house', white:{body:'#ffdea1',metal:'#ce9852',accent:'#186656',inset:'#313736'},
    black:{body:'#224b40',metal:'#dfb771',accent:'#80b697',inset:'#162a2b'},
    cabinet:{body:'#cdb893',metal:'#b69456',accent:'#335c4c',inset:'#302f25'},roughness:{body:.27,metal:.31,accent:.23,inset:.46},metalness:.63 },
  seam: { name:'travelling-loom', white:{body:'#f4d9af',metal:'#b28253',accent:'#5486a1',inset:'#463349'},
    black:{body:'#3e385b',metal:'#6a4846',accent:'#e3ae80',inset:'#211e32'},
    cabinet:{body:'#63434b',metal:'#957157',accent:'#c9ae8b',inset:'#2a2634'},roughness:{body:.52,metal:.44,accent:.81,inset:.6},metalness:.18 },
  impostor: { name:'two-faced-theatre', white:{body:'#f6dbca',metal:'#c99b54',accent:'#9e4b54',inset:'#432e39'},
    black:{body:'#42334a',metal:'#deba84',accent:'#946379',inset:'#201b2a'},
    cabinet:{body:'#ffdea7',metal:'#b78a5a',accent:'#753c50',inset:'#332633'},roughness:{body:.32,metal:.35,accent:.78,inset:.46},metalness:.53, frontFacing:true },
}

type Frame = BoardArt['drawFrame']
function rule(ctx: CanvasRenderingContext2D, color: string, width: number, points: number[][]) {
  ctx.strokeStyle=color; ctx.lineWidth=width; ctx.beginPath()
  points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y))
  ctx.stroke()
}
function oval(ctx: CanvasRenderingContext2D, x: number, y: number, a: number, b: number, color: string) {
  ctx.beginPath(); ctx.ellipse(x,y,a,b,0,0,Math.PI*2); ctx.fillStyle=color; ctx.fill()
}
// Frame coordinates are in squares. Leave the band in the middle free for the coordinates.
const assay: Frame = (ctx, tile, edge) => {
  ctx.save(); ctx.scale(tile,tile)
  const margin=edge/tile, w=8+2*margin
  ctx.strokeStyle='#c9a462';ctx.lineWidth=.024
  ctx.strokeRect(.072,.072,w-.144,w-.144)
  for(let turn=0;turn<4;turn++) {
    ctx.save();ctx.translate(w/2,w/2);ctx.rotate(turn*Math.PI/2);ctx.translate(-w/2,-w/2)
    rule(ctx,'#c89b56',.033,[[.13,.77],[.13,.36],[.24,.36],[.24,.24],[.36,.24],[.36,.13],[.78,.13]])
    for(let i=0;i<8;i++){
      const x=margin+i+.5
      rule(ctx,'#94a38c',.015,[[x-.35,.10],[x-.15,.10]])
      rule(ctx,'#94a38c',.015,[[x+.15,.10],[x+.35,.10]])
    }
    ctx.restore()
  }
  ctx.restore()
}
const weave: Frame = (ctx,tile,edge,row) => {
  ctx.save();ctx.scale(tile,tile)
  const margin=edge/tile, w=8+margin*2
  for(let turn=0;turn<4;turn++){
    ctx.save();ctx.translate(w/2,w/2);ctx.rotate(turn*Math.PI/2);ctx.translate(-w/2,-w/2)
    rule(ctx,'#ba8b64',.045,[[.08,.086],[w-.08,.086]])
    for(let i=0;i<16;i++){
      const x=margin+i*.5+.17
      rule(ctx,i%2?'#9584a1':'#c6a481',.029,[[x,.093],[x+.1,.146],[x+.172,.086]])
    }
    oval(ctx,.226,.228,.087,.089,'#cc9f71');oval(ctx,.226,.228,.033,.036,'#564459')
    ctx.restore()
  }
  if(row !== null && row !== undefined) {
    const y=margin+7-row+.5
    for(const direction of [0,1]){
      ctx.save()
      if(direction){ctx.translate(w,0);ctx.scale(-1,1)}
      rule(ctx,'#302439',.108,[[.049,y-.197],[.13,y],[margin+.15,y]])
      rule(ctx,'#faca80',.063,[[.049,y-.197],[.13,y],[margin+.15,y]])
      ctx.restore()
    }
  }
  ctx.restore()
}
const stage: Frame = (ctx,tile,edge) => {
  ctx.save();ctx.scale(tile,tile)
  const w=8+edge/tile*2
  ctx.strokeStyle='#b38d66';ctx.lineWidth=.02;ctx.strokeRect(.105,.105,w-.21,w-.21)
  for(let turn=0;turn<4;turn++){
    ctx.save();ctx.translate(w/2,w/2);ctx.rotate(turn*Math.PI/2);ctx.translate(-w/2,-w/2)
    ctx.fillStyle='#965969';ctx.beginPath();ctx.moveTo(.046,.046);ctx.lineTo(1.02,.046)
    ctx.bezierCurveTo(.75,.11,.44,.155,.31,.261);ctx.bezierCurveTo(.163,.40,.119,.73,.046,1.02);ctx.closePath();ctx.fill()
    for(const d of [.48,.75]){
      ctx.beginPath();ctx.moveTo(d,.055);ctx.quadraticCurveTo(.164,.16,.055,d);ctx.strokeStyle='#d5ab7d';ctx.lineWidth=.016;ctx.stroke()
    }
    oval(ctx,.244,.242,.043,.043,'#e1ba84');ctx.restore()
  }
  ctx.restore()
}
const frames: Record<Game,Frame> = { market:assay, seam:weave, impostor:stage }
export function makeArt(game: Game, url: string): BoardArt {
  return {...editions[game],url,drawFrame:frames[game]}
}
