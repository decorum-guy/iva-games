import { junctions } from './roads';
import { flags, colors } from './emblems';
import { HZ, parade, type Point, type Span, type Valley } from './model';
import { flow, ford, gates, LINE, open, orchards, permanent, pools, rivers, roadZ, WATER, winds } from './valley';

const width=100, height=75;
const bread='#fa5a30', flour='#fff9d1', water='#228997', ink='#153247';
const paper=['#ff844d','#48d4b2','#8476fc'];
const pennants=flags.map(d=>new Path2D(d));

/** Every mark is derived from the same world coordinates as the board.
 * Shapes survive reduction: pastry ring, four vanes, crescent, pennant. */
export function drawMap(canvas:HTMLCanvasElement,w:Valley,seat:number,trace:Point[],large:boolean) {
  const size=large?1400:450;
  if(canvas.width!==size) {
    canvas.width=size;
    canvas.height=size*height/width;
  }
  const ctx=canvas.getContext('2d')!;
  const scale=size/width;
  ctx.setTransform(scale,0,0,scale,size/2,size*height/width/2);
  ctx.fillStyle=ink;
  ctx.fillRect(-50,-37.5,width,height);
  const fill=(color:string,x:number,z:number,r:number)=>{
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.arc(x,z,r,0,Math.PI*2);
    ctx.fill();
  };
  const path=(points:Point[],color:string,thick:number)=>{
    ctx.lineWidth=thick;
    ctx.strokeStyle=color;
    ctx.beginPath();
    for(const p of points)ctx.lineTo(p.x,p.z);
    ctx.stroke();
  };
  ctx.lineJoin='round';
  ctx.lineCap='round';
  ctx.fillStyle=w.round===4?'#597a84':'#d6a957';
  ctx.fillRect(-46,-34,92,68);
  if(w.round===2)for(const p of pools)fill('#cb5e68',p.x,p.z,8.5);
  if(large)junctions(w.layout,(thick,draw,lane)=>{
    ctx.beginPath();
    draw(ctx);
    ctx.strokeStyle=lane?'#c48f4d':'#f1cb85';
    ctx.lineWidth=thick*.70;
    ctx.stroke();
  });
  for(const x of [-ford(w.layout),ford(w.layout)])path([{x,z:-32},{x,z:32}],'#ffe5ab',2.4);
  path(Array.from({length:47},(_,j)=>({x:j*2-46,z:roadZ(j*2-46)})),'#ffe5ab',2.4);
  path([{x:-46,z:-6},{x:46,z:-6}],'#f7d68c',3.3);
  if(w.round===3||w.round===4) {
    winds.forEach((z,i)=>{
      const sign=flow(w,i);
      for(let x=-39;x<=39;x+=6)path([{x:x-sign*1.35,z:z-1.1},{x,z},{x:x-sign*1.35,z:z+1.1}],'#f8f2d4',.81);
    });
  }
  for(const z of rivers) {
    ctx.fillStyle=water;
    ctx.fillRect(-46,z-WATER,92,WATER*2);
    path([{x:-46,z},{x:46,z}],'#56c7c7',.47);
  }
  for(const b of orchards(w.layout)) {
    // A fenced orchard stops the street even when the wind blows through
    // it. Keep the fence on the collision boundary, including at night.
    const dx=b.right-b.left,dz=b.bottom-b.top;
    ctx.fillStyle='#174934';
    ctx.fillRect(b.left,b.top,dx,dz);
    ctx.strokeStyle='#ffdf95';
    ctx.lineWidth=large?.32:.46;
    ctx.strokeRect(b.left,b.top,dx,dz);
    if(large){
      const nx=Math.max(1,Math.floor(dx/1.82)),nz=Math.max(1,Math.floor(dz/1.82));
      const r=Math.min(dx/nx,dz/nz)*.4;
      for(let i=0;i<nx;i++)for(let j=0;j<nz;j++) {
        const x=b.left+(i+.5)*dx/nx,z=b.top+(j+.5)*dz/nz;
        fill((i+j)%2?'#5c913b':'#87a63e',x,z,r);
        fill('#d9c954',x-r*.28,z-r*.34,r*.34);
      }
    }
  }
  const decks:(Span|(Point & {width:number}))[]=[...permanent(w.layout),...w.bridges];
  for(const b of decks) {
    const {x,z,width:d}=b;
    if('round' in b&&!open(w,b)) {
      if(b.round!==w.round)continue;
      ctx.fillStyle=b.started===-1?'#e28749':flour;
      for(const sign of [-1,1])ctx.fillRect(x-d/2,z+WATER*sign-.82,d,1.64);
      continue;
    }
    ctx.fillStyle='#8c4f30';
    ctx.fillRect(x-d/2,z-WATER-.45,d,WATER*2+.9);
    ctx.fillStyle='#ffd784';
    ctx.fillRect(x-d/2+.63,z-WATER-.45,d-1.26,WATER*2+.9);
    if('authors' in b)for(const [i,p] of b.authors.entries())fill(colors[p.seat],x-d/2+i*1.6,z-WATER,.87);
  }
  ctx.fillStyle='#845038';
  ctx.fillRect(-14,-23,28,13);
  ctx.fillStyle='#ffecc1';
  ctx.fillRect(-11.8,-21,23.6,9.5);
  for(const x of gates.slice(0,parade(w)?3:2)){
    ctx.fillStyle=ink;
    ctx.fillRect(x-2.85,LINE-4.9,5.7,5.9);
    ctx.fillStyle='#ffdc45';
    ctx.fillRect(x-2.39,LINE-3.49,4.78,4.1);
    ctx.fillRect(x-2.39,LINE-4.01,1.43,1);
    ctx.fillRect(x+.97,LINE-4.01,1.43,1);
  }
  if(trace.length) {
    path(trace,ink,1.59);
    ctx.setLineDash([1.67,1.22]);
    path(trace,'#fffa8b',1.14);
    ctx.setLineDash([]);
  }
  function mark(x:number,z:number,family:number,preview:boolean){
    const r=large?1.67:2.22;
    fill(ink,x,z,r*1.1);
    fill(preview?'#b9d1ca':flour,x,z,r*.9);
    ctx.save();ctx.translate(x,z);ctx.scale(r,r);
    if(family===0){
      fill(bread,0,0,.7);fill('#91351e',0,0,.4);fill(flour,0,0,.25);
    }else if(family===1){
      for(const s of [-1,1])path([{x:-s*.42,z:-.42},{x:s*.42,z:.42}],'#006851',.42);
    }else {
      fill('#4930aa',0,0,.71);fill(flour,.23,-.19,.47);
    }
    if(preview) {
      ctx.setLineDash([.48,.42]);
      ctx.strokeStyle=flour;
      ctx.lineWidth=.25;
      ctx.beginPath();ctx.arc(0,0,1.21,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
    }
    ctx.restore();
  }
  // Pennants can cover an entire pickup several metres in front of the
  // king. Put the fabric behind the family seals. The real path and the
  // crown stay on top of both, at the exact positions of the houses.
  for(let j=1;j<=w.streets.length;j++) {
    const i=(seat+j)%w.streets.length,local=i===seat;
    const h=w.streets[i].row[0];
    ctx.save();
    ctx.translate(h.x-.24,h.z);
    const zoom=(local?8:6.4)/32;
    ctx.scale(zoom,zoom);
    ctx.translate(-3,-29);
    ctx.strokeStyle=ink;ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(4,local?22:29);ctx.lineTo(4,3);ctx.stroke();
    ctx.fillStyle=colors[i];
    ctx.stroke(pennants[i]);ctx.fill(pennants[i]);
    ctx.strokeStyle=local?'#fffad1':'#fff';ctx.lineWidth=local?3:1.69;ctx.stroke(pennants[i]);
    ctx.restore();
  }
  for(const h of w.free)mark(h.x,h.z,h.family,false);
  for(const h of w.next){
    mark(h.x,h.z,h.family,true);
    if(large){
      ctx.font='bold 2px sans-serif';ctx.textAlign='center';ctx.lineWidth=.76;
      const wait=String(Math.ceil((h.due-w.tick)/HZ));
      ctx.strokeStyle=ink;ctx.strokeText(wait,h.x,h.z-2.25);ctx.fillStyle=flour;ctx.fillText(wait,h.x,h.z-2.25);
    }
  }
  for(let j=1;j<=w.streets.length;j++) {
    const i=(seat+j)%w.streets.length;
    const s=w.streets[i],h=s.row[0],local=i===seat;
    if(s.row.length>1){
      const line=s.row.flatMap((p,j)=>j?[...s.bends[j-1],p]:[p]);
      path(line,ink,1.52);
      path(line,colors[i],.97);
      const tail=s.row[s.row.length-1];
      if(large)fill(paper[tail.family],tail.x,tail.z,1);
    }
    fill(ink,h.x,h.z,local?2.54:1.55);
    if(local)fill(flour,h.x,h.z,2.25);
    if(local){
      // A red flag sits beside a solid crown. An empty red bakery on the
      // same path is a hollow ring, including on a phone's small map.
      fill(colors[i],h.x,h.z,1.94);
      ctx.beginPath();ctx.fillStyle=flour;
      ctx.moveTo(h.x-1.09,h.z+.84);ctx.lineTo(h.x-1.38,h.z-.85);
      ctx.lineTo(h.x-.56,h.z-.23);ctx.lineTo(h.x,h.z-1.16);
      ctx.lineTo(h.x+.56,h.z-.23);ctx.lineTo(h.x+1.38,h.z-.85);
      ctx.lineTo(h.x+1.09,h.z+.84);ctx.closePath();ctx.fill();
    }else fill(colors[i],h.x,h.z,1.16);
  }
}
