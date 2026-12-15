import { LINE, spans } from './valley';

type Trace = (g:CanvasRenderingContext2D)=>void;
type Lane = (width:number,trace:Trace,dirt?:boolean)=>void;

/** Same curves on the diorama and on the atlas. This is paint. The two
 * continuous stone highways through the jam are defined by paved(). */
export function junctions(layout:number, path:Lane) {
  const decks=spans(layout);
  for(const sign of [-1,1]){
    const [main,south,outer,orchard]=[1,3,5,7].map(i=>decks[i].x*sign);
    path(3.6,g=>{
      g.moveTo(sign*8,LINE-2);
      if(layout!==0)g.bezierCurveTo(sign*8,-7,main,-5.7,main,-2);
      g.lineTo(main,1);
      const bend=layout===0?5.9:layout===1?13.16:6.14;
      g.bezierCurveTo(main,6,sign*(bend-.9),9,sign*bend,12);
      g.bezierCurveTo(sign*(bend+1.1),16,south,15,south,19);
      g.lineTo(south,22);
      g.bezierCurveTo(south,30,sign*20,24,sign*27,31);
    });
    path(2.94,g=>{
      g.moveTo(sign*35,-24);
      g.bezierCurveTo(sign*46,-13,outer-sign,-8,outer,2);
      g.bezierCurveTo(outer+sign,9,orchard-2*sign,14,orchard,21);
      g.bezierCurveTo(orchard+sign,29,sign*42,26,sign*45,29);
    },true);
    if(layout===1){
      path(2.73,g=>{
        g.moveTo(sign*7,10);
        g.bezierCurveTo(sign*6,14,0,14.4,0,17);
        g.lineTo(0,19);
        g.bezierCurveTo(0,22,sign*10,20.45,sign*11,24);
        g.lineTo(sign*13,27);
      });
    }else if(layout===2){
      path(2.6,g=>{
        g.moveTo(sign*39,-11);
        g.bezierCurveTo(sign*39,-8,sign*36,-5,sign*36,-2);
        g.lineTo(sign*36,3);
        g.bezierCurveTo(sign*36,7,sign*30,8,sign*30,11);
      },true);
    }
  }
}
