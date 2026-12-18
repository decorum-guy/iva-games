const many = (n:number, f:(i:number)=>string) => Array.from({length:n},(_,i)=>f(i)).join('')
export function scenery(host:HTMLElement, id:string){
 const night=id==='moon-heist', wool=id==='dragon-by-the-yard'
 const colors=night?['#131643','#615195','#ed937d','#151837']:wool?['#5e2230','#bd5442','#ffb764','#672335']:['#379baa','#91d8d0','#ffe3aa','#924055']
 const [a,b,c,d]=colors
 const lights=many(74,i=>'<path transform="translate('+((i*179)%798)+' '+(i*143%385)+') scale('+(i%7===1?1:.32)+')" d="M0 -7L1 -1L5 0L1 1L0 7L-1 1L-5 0L-1 -1Z" fill="#ffffcd"/>')
 const city=(near:boolean)=>many(19,i=>{
 const x=i*47-28,y=(near?534:385)-(i*97%156)
 const color=night?(near?'#191939':'#433665'):(near?['#c86d51','#ae5750','#c6845b'][i%3]:['#e69366','#eead6c','#e37354'][i%3])
 return '<g transform="translate('+x+' '+y+')"><path fill="'+color+'" d="M0 400V0L24 -29L49 0V400Z"/><path fill="'+(night?'#252448':'#a44c49')+'" d="M-5 2L24 -32L54 2H46L24 -21L2 2ZM32 -16V-29H38V-9Z"/>'+many(12,k=>'<rect x="'+(8+13*(k%3))+'" y="'+(11+21*Math.floor(k/3))+'" width="7" height="12" rx="3" fill="'+((k*17+i)%5<2?'#ffcd72':night?'#111631':'#763b45')+'"/>')+'</g>'
 })
 const arch='<path d="M250 680V184a150 150 0 0 1 300 0v496Z" fill="url(#sun)" stroke="#542535" stroke-width="26"/><path d="M400 35V480M250 186H550" stroke="#903b33" stroke-width="11"/>'+many(2,i=>'<g transform="translate('+(i?800:0)+' 0) scale('+(i?-1:1)+' 1)"><path fill="#85273a" d="M0 0H319Q305 124 146 220Q222 400 160 800H0Z"/><path fill="#ad3940" d="M50 0H273Q220 161 103 220Q142 130 134 0M87 228Q152 305 124 685H49Z"/><path stroke="#ecad4e" stroke-width="12" d="M0 230L151 211"/><path stroke="#eb995c" stroke-width="3" fill="none" d="M304 0Q283 131 150 206"/></g>')
 const yarn=many(14,i=>'<g transform="translate('+(i*63-19)+' '+(760-((i*31)%49))+') rotate('+(i*41%167)+')"><circle r="46" fill="'+['#1b7a79','#dc7151','#f5a440','#942741'][i%4]+'"/>'+many(7,j=>'<path d="M-39 '+(j*5-22)+'Q0 '+(6+j*5)+' 39 '+(j*5-18)+'" stroke="#ffe494" fill="none" opacity=".42" stroke-width="2"/>')+'</g>')
 const flags='<path d="M0 45Q400 163 800 45" stroke="#48374b" stroke-width="3" fill="none"/>'+many(18,i=>{
 const x=i*45+19,y=45+236*x/800*(1-x/800)
 return '<g transform="translate('+x+' '+y+') rotate('+(17-x*.042)+')">'+(wool?'<path d="M0 0V21" stroke="#582831" stroke-width="3"/><circle cy="25" r="8" fill="#ffef93"/>':'<path d="M-15 0H15L2 38Z" fill="'+['#fb7862','#fff8d5','#ebad35','#288787'][i%4]+'"/>')+'</g>'
 })
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 800 800" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="'+a+'"/><stop offset=".31" stop-color="'+b+'"/><stop offset=".6" stop-color="'+c+'"/><stop offset="1" stop-color="'+d+'"/></linearGradient><radialGradient id="sun"><stop stop-color="#fffdd5"/><stop offset="1" stop-color="#ffb452"/></radialGradient></defs><rect width="800" height="800" fill="url(#sky)"/>'+(wool?arch+lights+flags+yarn:(night?lights+'<path d="M481 43A66 66 0 1 0 563 133A74 74 0 0 1 481 43" fill="#ffdf94"/>':'<circle cx="488" cy="142" r="72" fill="#ffedbd"/>'+many(9,i=>'<ellipse cx="'+(i*175%800)+'" cy="'+(55+i*79%206)+'" rx="84" ry="15" fill="#fff5da" opacity=".6"/>')+flags)+city(false)+city(true))+'<rect width="800" height="800" fill="'+d+'" opacity=".14"/></svg>'
 host.style.backgroundImage='url("data:image/svg+xml,'+encodeURIComponent(svg)+'")'
}
