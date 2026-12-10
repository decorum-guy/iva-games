// Original two-dimensional engravings for the three cabinets. No rendered thumbnails.
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const path=(d,paint='body')=>'<path class="'+paint+'" d="'+d+'"/>'
const line=(d,paint='line')=>path(d,paint)
const oval=(x,y,rx,ry,paint)=>'<ellipse class="'+paint+'" cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'"/>'
const pierced=d=>'<path class="body" fill-rule="evenodd" d="'+d+'"/>'
const exchangeBase=path('M21 75 29 70H66L75 76V84L68 89H26L19 83Z','metal')+path('M20 79 29 84H66L74 79V84L68 89H26L19 83Z')
const loomBase=oval(48,81,31,9,'metal')+path('M19 80Q48 88 77 80Q76 73 66 72H30Q22 73 19 80Z')
const stageBase=path('M16 79Q20 72 33 72H65Q77 73 80 80L75 86Q51 92 22 86Z','inset')+line('M20 79Q48 88 77 79','brassLine')
const cloak=path('M22 76Q30 69 34 52L38 44H60L68 66 75 76Q66 84 58 79Q49 87 39 80Q30 84 22 76Z')+
  line('M32 75 41 56M63 75 57 57','line')
const mask=(x,y,k=1)=>'<g transform="translate('+x+' '+y+') scale('+k+')">'+
  pierced('M-18-9Q-14-17-1-12Q10-17 18-9L15 3Q9 15 0 17Q-10 14-16 3ZM-12-5Q-7-8-3-4L-4-1Q-9 0-12-5ZM3-4Q8-8 13-6Q11-1 5-1Z')+
  line('M0-3-2 4 2 4M-5 9Q0 11 5 8','line')+'</g>'

const market={
  pawn: path('M21 62Q48 52 72 61L72 72Q47 82 21 73Z','metal')+path('M24 55Q48 47 70 54V63Q49 74 24 65Z')+
    pierced('M28 42A21 23 0 1 1 70 42A21 23 0 1 1 28 42ZM43 35V48H55V35Z')+line('M32 42A17 19 0 0 1 48 23M65 41Q65 55 54 59','brassLine')+exchangeBase,
  knight: path('M25 73 34 61Q41 52 43 48L33 51 24 56 13 51 12 45 26 33 32 21 41 18 42 8 50 16 59 11 60 22Q78 36 73 66L67 74Z')+
    path('M55 22 64 28 73 43 71 60 66 63 65 45Z','metal')+line('M17 48Q31 52 46 34','brassLine')+
    oval(40,31,2.1,2.2,'inset')+exchangeBase,
  bishop: path('M34 73 40 64 44 31 52 31 55 64 62 73Z')+
    path('M13 34 23 28 48 32 74 39 83 34 78 43 48 37 22 33 16 39Z','metal')+
    path('M42 33 48 12 56 25 51 38Z','accent')+line('M22 33 12 52H31ZM74 40 64 59H84Z','line')+
    path('M9 51H34Q32 61 22 61Q12 60 9 51ZM61 58H86Q84 68 74 68Q64 68 61 58Z','metal')+exchangeBase,
  rook: path('M26 73V36H69V73Z')+path('M19 27V12H29V20H37V10H45V20H52V10H61V20H67V12H77V27L71 36H24Z','metal')+
    path('M28 40H66V69H28Z','accent')+oval(47,54,13,13,'body')+line('M47 54V44M47 54 55 61M47 54 38 60','line')+
    oval(47,54,2.5,2.5,'metal')+exchangeBase,
  queen: path('M31 74 39 64 44 45H53L57 64 65 74Z')+
    pierced('M49 5 54 14 63 8 65 19 77 17 74 27 85 31 76 38 84 47 71 48 72 59 61 55 57 66 49 58 40 65 36 54 25 58 26 47 14 46 21 37 12 31 23 26 20 17 32 19 35 9 43 14ZM34 35A15 15 0 1 0 64 35A15 15 0 1 0 34 35Z')+
    path('M49 22 58 35 49 49 40 35Z','accent')+line('M36 21Q48 13 59 20M63 47Q54 59 42 52','brassLine')+exchangeBase,
  king: path('M39 74V44H53V52H66V60H54V64H63V71H53V74Z')+
    pierced('M25 43 20 36V23L29 18V12H38V7H44V2H53V7H59V12H68V18L76 23V36L70 43 60 48H37ZM35 29 39 23H57L62 29 58 36H39Z')+
    line('M29 27 36 19H60L67 26M31 39 38 43H59','brassLine')+path('M34 47H60V53H34Z','metal')+exchangeBase,
}

const seam={
  pawn: path('M28 33Q48 38 69 33L66 59Q63 65 48 65Q30 64 27 59Z')+
    line('M28 38 67 46M28 46 66 54M27 54 62 61','thread')+
    oval(48,31,24,7,'metal')+oval(48,30,8,2.8,'inset')+
    path('M23 60Q48 68 72 60L73 68Q52 78 24 70Z','metal')+loomBase,
  knight: pierced('M26 74Q41 64 46 56Q54 48 49 42Q43 38 36 43L25 52 14 51 11 43Q16 32 29 28Q46 18 53 10L64 6 62 19Q75 32 77 49Q77 65 60 76ZM55 54Q61 48 58 37Q65 41 66 48Q67 54 60 58Z')+
    line('M31 70Q63 67 69 48','brassLine')+oval(29,35,3.8,3.8,'accent')+loomBase,
  bishop: pierced('M42 74 39 46Q29 36 38 19L49 4Q64 20 62 35Q63 44 55 54L54 74ZM44 32Q44 22 49 16Q57 28 54 35L48 42Q43 37 44 32Z')+
    line('M29 59Q24 47 33 38Q39 35 49 31Q62 28 68 46Q71 57 65 65','thread')+loomBase,
  rook: path('M32 75 34 62 31 51 20 44 18 18 25 15 29 34 35 37 33 14 41 12 45 35H50L52 12 60 13 59 37 65 34 68 16 76 17 75 44 64 52 61 61 63 75Z')+
    line('M24 42 35 46 48 43 59 46 71 42M27 49 37 53 48 50 59 53 68 50','thread')+loomBase,
  queen: path('M36 74 42 49H54L60 74Z')+
    line('M47 56Q31 39 19 21M47 55Q39 30 33 14M48 54V9M49 55Q55 30 64 14M49 56Q65 36 78 22','heavy')+
    line('M26 29Q49 16 70 29M31 37Q49 25 66 37M37 44Q49 34 60 44','thread')+
    [[19,21],[33,14],[48,9],[64,14],[78,22]].map(([x,y])=>oval(x,y,3.5,4,'metal')).join('')+oval(48,55,5,4,'metal')+loomBase,
  king: pierced('M34 74 38 62 32 51 22 37 30 21 39 16 39 8 45 12 49 4 54 12 60 8 60 16 69 21 76 36 65 53 59 62 63 74ZM33 37 40 47H57L65 37 58 26 49 20 39 26Z')+
    line('M28 33Q45 33 67 44','brassLine')+line('M28 45Q45 40 70 30','thread')+path('M35 64H61V69H35Z','metal')+loomBase,
}

const theatre={
  pawn: cloak+path('M28 59Q43 51 62 56L67 61Q47 70 27 62Z','accent')+mask(48,46,1)+
    path('M30 33 44 11Q46 7 50 9L63 33Q49 29 30 33Z','accent')+oval(48,9,3.7,3.8,'metal')+stageBase,
  knight: cloak+path('M20 61 36 55 52 59 70 53 73 62 51 69 29 65Z','accent')+
    pierced('M11 45Q18 32 33 26L39 18 40 10 51 19 67 12 74 24Q82 42 67 55L56 61 37 57 28 52 39 47Q44 41 38 39L22 49 13 53ZM37 32 45 27 52 27 46 34 40 36Z')+
    line('M32 29Q44 20 56 23','brassLine')+path('M65 29 75 8 80 15 76 32 70 39Z','accent')+stageBase,
  bishop: cloak+path('M25 61Q44 55 70 59L72 64 49 70 24 65Z','accent')+mask(47,43,.9)+
    path('M25 52Q21 39 28 28L44 11 60 5 57 18Q71 32 70 52L61 43 57 33 49 29 41 30 34 40 32 51Z','accent')+
    line('M32 37 54 15','brassLine')+stageBase,
  rook: pierced('M23 74V32L18 28V12H29V19H37V10H45V20H52V10H61V19H67V12H77V28L72 32V74ZM34 67V43Q36 32 48 32Q60 33 61 43V67Z')+
    path('M26 34H46Q43 41 33 48L37 67 29 68ZM50 34H69L66 68 59 66 63 49Q54 43 50 34Z','accent')+
    line('M29 49 34 48M61 49 68 50','brassLine')+stageBase,
  queen: cloak+path('M16 28 20 13 40 30 31 11 37 7 48 25 49 5 56 9 58 26 72 11 77 15 68 33 82 22 83 30 65 50H31Z','accent')+
    line('M22 19 40 39M37 13 46 35M56 14 53 34M73 18 60 39','brassLine')+
    path('M19 59 26 53 34 56 44 51 54 54 65 52 77 59 69 66 51 71 31 66Z','accent')+mask(48,44,.95)+stageBase,
  king: cloak+line('M34 74 40 58M64 74 57 58','brassLine')+
    path('M21 60 28 54 39 58 48 52 60 58 70 54 76 60 65 66 48 69 30 65Z','accent')+mask(48,43,1.08)+
    path('M25 30 23 13 35 20 42 11 48 3 55 12 60 20 73 13 71 30 60 36 36 36Z')+
    path('M48 10 53 19 48 26 43 19Z','accent')+line('M27 29Q48 38 68 29','brassLine')+stageBase,
}

const colors={
  market:[['#fff1c8','#ddbd7d','#dbad69','#217667','#36342c','#62513c'],['#507868','#173e36','#dfb679','#8ba98c','#222e2b','#bfccae']],
  seam:[['#fff0c9','#d7ad81','#d69865','#508399','#403444','#755d52'],['#776782','#342b4c','#b28b76','#f3bf85','#252035','#d0b6aa']],
  impostor:[['#fff0df','#dcb9ac','#cfa362','#a74e5e','#422d3a','#624054'],['#77627d','#3d2c49','#dfb87b','#b08494','#251c29','#d6b7b9']],
}
const root=fileURLToPath(new URL('../../../',import.meta.url))
for(const [game,drawings] of Object.entries({market,seam,impostor:theatre})){
  const dir=root+'games/chess/'+game+'/public/assets/'+game+'/'
  await mkdir(dir,{recursive:true})
  for(const [side,palette] of colors[game].entries()){
    const [light,dark,metal,accent,inset,ink]=palette
    const style='.body{fill:url(#body)}.metal{fill:'+metal+'}.accent{fill:'+accent+'}.inset{fill:'+inset+'}.line,.brassLine,.thread,.heavy{fill:none}.line{stroke:'+ink+';stroke-width:2}.brassLine{stroke:'+metal+';stroke-width:2.6}.thread{stroke:'+accent+';stroke-width:3.7}.heavy{stroke:'+dark+';stroke-width:6.3}'
    for(const [kind,drawing] of Object.entries(drawings)){
      const content='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 96 96"><defs><linearGradient id="body" x2=".8" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="'+light+'"/><stop offset="1" stop-color="'+dark+'"/></linearGradient></defs><style>'+style+'</style><g stroke="'+(side?'#181623':'#51403e')+'" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">'+drawing+'</g></svg>\n'
      await writeFile(dir+(side?'b':'w')+'-'+kind+'.svg',content)
    }
  }
}
