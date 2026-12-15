import { clamp, point } from './geometry';
import type { Point } from './model';

export type Bounds={left:number;top:number;right:number;bottom:number;notice?:boolean;rival?:boolean};
export function rect(p:Point,rx:number,ry:number):Bounds {
  return {left:p.x-rx,right:p.x+rx,top:p.z-ry,bottom:p.z+ry};
}

/** Fit one small sign in the actual empty area of the viewport.
 * Static HUD rectangles are measured on layout changes only. The crown,
 * transfer badge and already placed signs move in screen space each frame.
 * This never changes the projected position used for the contact solver. */
export function dock(width:number,height:number,blocked:Bounds[]) {
  return function fit(aim:Point,rx:number,ry:number,max=Infinity,previous?:Point):Point|undefined {
    const minX=rx+4,minZ=ry+4,maxX=width-minX,maxZ=height-minZ;
    const px=clamp(aim.x,minX,maxX),pz=clamp(aim.z,minZ,maxZ);
    const clear=(x:number,z:number)=>{
      for(const b of blocked)if(x+rx>b.left&&x-rx<b.right&&z+ry>b.top&&z-ry<b.bottom)return false;
      return true;
    };
    let best:Point|undefined,limit=max*max;
    function test(x:number,z:number){
      if(x<minX||x>maxX||z<minZ||z>maxZ)return;
      // When both sides of the crown are available, keep the same one.
      const hop=previous ? Math.min((6*rx)**2,(previous.x-x)**2+(previous.z-z)**2) : 0;
      const d=(aim.x-x)**2+(aim.z-z)**2+hop*.55;
      if(d>limit||!clear(x,z))return;
      best=point(x,z);
      limit=d;
    }
    test(px,pz);
    if(!best&&limit>0){
      // A closest free point is either normal to one obstruction or at
      // the intersection of two edges. Test the latter only if necessary.
      const xs=[px],zs=[pz];
      for(const b of blocked){
        xs.push(b.left-rx,b.right+rx);
        zs.push(b.top-ry,b.bottom+ry);
      }
      for(const x of xs)for(const z of zs)test(x,z);
    }
    if(!best&&blocked.some(b=>b.rival)){
      best=dock(width,height,blocked.filter(b=>!b.rival))(aim,rx,ry,max,previous);
    }
    if(best)blocked.push(rect(best,rx,ry));
    return best;
  };
}

export function fixedHud(root:HTMLElement) {
  const anchors=Array.from(root.querySelectorAll<HTMLElement>(
    '.wc-standings,.wc-tools,.wc-festival,.wc-notice,.wc-action,.wc-estimate,.wc-receipt,.wc-atlas'));
  let key='',items:Bounds[]=[];
  return (width:number,height:number,large:boolean,row:number,score:string)=>{
    const stamp=[width,height,document.fonts.status,large,row,score,
      ...anchors.map(a=>a.hidden?'':a.classList.contains('wc-notice')?a.textContent:a.childElementCount+1)].join('/');
    if(stamp!==key){
      key=stamp;
      items=[];
      for(const el of anchors) {
        const b=el.getBoundingClientRect();
        if(b.width>0)items.push(el.classList.contains('wc-notice')?
          {left:b.left,top:b.top,right:b.right,bottom:b.bottom,notice:true}:b);
      }
    }
    return [...items];
  };
}
