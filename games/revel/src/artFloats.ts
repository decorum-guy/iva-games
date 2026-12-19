import * as T from 'three';

export const tau = Math.PI * 2;
const {sin,cos} = Math;
const v = (p:number[]) => new T.Vector3(...p);
export const rgb = (colour: T.ColorRepresentation) => new T.Color(colour);

// A sculpted part is one indexed surface. 'shine' is foil, 'paint' is lacquer,
// 'lit' is used only for the luminous elements of the float.
export class Batch {
  pos:number[]=[]; nor:number[]=[]; col:number[]=[]; idx:number[]=[];
  add(g:T.BufferGeometry, color:T.ColorRepresentation,x=0,y=0,z=0,rx=0,ry=0,rz=0){
    const c=rgb(color);
    if(rx||ry||rz) g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz)));
    const p=g.getAttribute('position'), n=g.getAttribute('normal'),i=g.getIndex(),start=this.pos.length/3;
    for(let j=0;j<p.count;j++){
      this.pos.push(x+p.getX(j),y+p.getY(j),z+p.getZ(j));
      this.nor.push(n.getX(j),n.getY(j),n.getZ(j));
      this.col.push(c.r,c.g,c.b);
    }
    for(let j=0;j<(i?i.count:p.count);j++) this.idx.push(start+(i?i.getX(j):j));
    g.dispose();
    return this;
  }
  box(c:T.ColorRepresentation,x:number,y:number,z:number,w:number,h:number,d:number,rz=0,ry=0){
    return this.add(new T.BoxGeometry(w,h,d),c,x,y,z,0,ry,rz);
  }
  bead(c:T.ColorRepresentation,x:number,y:number,z:number,w:number,h=w,d=w,r=0,segments=12){
    return this.add(new T.SphereGeometry(1,segments,Math.max(4,segments/2)).scale(w,h,d),c,x,y,z,0,0,r);
  }
  cord(c:T.ColorRepresentation,pts:number[][],radius:number,segments=16,closed=false){
    return this.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(v),closed),segments,radius,6,closed),c);
  }
  bake(){
    const geo=new T.BufferGeometry();
    geo.setIndex(this.idx);
    geo.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(this.col,3));
    geo.setAttribute('normal',new T.Float32BufferAttribute(this.nor,3));
    return geo;
  }
}
function part(){
  const paint=new Batch(),shine=new Batch(),lit=new Batch(),node=new T.Group();
  function build(){
    for(const [b,mat] of [
      [paint,{metalness:.25,roughness:.27}],
      [shine,{metalness:.79,roughness:.23}],
      [lit,null],
    ] as const){
      if(!b.pos.length)continue;
      node.add(new T.Mesh(b.bake(),mat?new T.MeshStandardMaterial({vertexColors:true,...mat}):new T.MeshBasicMaterial({vertexColors:true})));
    }
    return node;
  }
  return {node,paint,shine,lit,build};
}
const gold='#ffc56a',copper='#cc753a',ink='#171029',pearl='#fff6db',light=rgb('#ffe599').multiplyScalar(2.9);
// Blade outline in the local XY plane; bevels catch moving reflections.
function blade(p:ReturnType<typeof part>,path:number[][],base:T.ColorRepresentation,thickness=.045){
  const shape=new T.Shape();
  shape.moveTo(...(path[0] as [number,number]));
  shape.splineThru(path.slice(1).map(a=>new T.Vector2(...a)));
  shape.closePath();
  const g=new T.ExtrudeGeometry(shape,{curveSegments:2,depth:thickness,bevelSegments:2,bevelSize:.018,bevelThickness:.016}).translate(0,0,-thickness/2);
  p.paint.add(g,base);
  p.shine.cord(gold,path.slice(0,-1).map(([x,y])=>[x,y,0]),.038,32,true);
}
function whale(hue:T.Color){
  const partMain=part(), {shine,paint,lit}=partMain;
  // Revolved, asymmetric hull. x, height of the keel centre, vertical and horizontal radii.
  const stations=[
    [-2.82,.14,.12,.17],[-2.35,.02,.28,.31],[-1.60,-.04,.46,.54],
    [-.86,0,.76,.82],[.04,.03,.96,1.08],[1.08,.06,1.05,1.16],[1.85,.07,1.02,1.14],
    [2.4,.09,.81,1],[2.77,.1,.56,.78],[2.96,.12,.22,.38],[3.02,.15,.01,.01]
  ];
  const enamel=hue.clone().lerp(rgb('#082746'),.93), jade=rgb('#0c6574').lerp(hue,.085);
  // Construct separate longitudinal plates around the hull with a true curved normal field.
  const hull=(a:number[],s:number,inflate=0)=>[a[0],a[1]+(a[2]+inflate)*sin(s), (a[3]+inflate)*cos(s)];
  const longitudinal=(s:number,inflate=0)=>stations.map(a=>hull(a,s,inflate));
  for(let k=0;k<16;k++){
    const u=k*tau/16, w=(k+1)*tau/16;
    const g=new T.PlaneGeometry(1,1,20,3),pos=g.getAttribute('position');
    for(let i=0;i<4;i++){
      const curve=new T.CatmullRomCurve3(longitudinal(T.MathUtils.lerp(u,w,i/3)).map(v));
      curve.getPoints(20).forEach(({x,y,z},j)=>pos.setXYZ(i*21+j,x,y,z));
    }
    g.scale(1,1,-1);g.computeVertexNormals();
    paint.add(g,k>8&&k<15?pearl:k===8||k===15?jade:k%3===0?enamel.clone().multiplyScalar(1.6):enamel);
    shine.cord(k>8&&k<15?copper:gold,longitudinal(u,.006),k===0||k===8?.047:.018,28);
  }
  for(const [j,a] of stations.entries()){
    if(![0,2,3,4,5,7].includes(j))continue;
    const hoop=Array.from({length:28},(_,i)=>hull(a,i*tau/28,.018));
    shine.cord(gold,hoop,j===4||j===2?.052:.033,36,true);
    for(const i of [1,3,5,7,9,11,13,15,17,19,21,23,25,27]){
      const [x,y,z]=hoop[i];
      shine.bead(copper,x,y,z,.044,.044,.044,0,6);
    }
  }
  for(const sign of [-1,1]){
    // Jewel eyes, viewing ports and grin.
    shine.bead(gold,1.98,.20,sign*1.10,.235,.235,.107);
    paint.bead(ink,2,.2,sign*1.14,.184,.181,.105);
    lit.bead(light,2.053,.246,sign*1.232,.057,.058,.022);
    for(const [x,y,z] of [[-.48,.16,.95],[.34,.19,1.10],[.82,.19,1.13],[1.39,.19,1.145]]){
      shine.bead(gold,x,y,sign*z,.19,.19,.089);
      lit.bead(light,x,y,sign*(z+.05),.137,.137,.072);
      shine.box(copper,x,y,sign*(z+.12),.022,.278,.018);
    }
    shine.cord(copper,[[1.27,-.23,1.134],[2.1,-.28,1.048],[2.71,-.20,.723],[2.97,-.02,.2],[3.006,.032,0]].map(([x,y,z])=>[x,y,z*sign]),.052);
    for(let j=0;j<7;j++){
      const x=-1.42+.2*j;
      lit.bead(hue.clone().multiplyScalar(2.7),x,.10+.095*j,sign*(.58+.031*j),.052);
    }
  }
  for(const [x,h,r] of [[-.7,.87,.17],[.15,1.28,.21],[.82,1.14,.20]]){
    shine.add(new T.CylinderGeometry(r*.78,r, .46,16),copper,x,h-.1,0);
    shine.add(new T.CylinderGeometry(r*1.14,r*.98,.095,16),gold,x,h+.13,0);
    lit.add(new T.CylinderGeometry(r*.77,r*.77,.011,16),light,x,h+.18,0);
  }
  shine.box(copper,.42,-1.05,0,1.42,.10,.61);
  for(let i=-1;i<2;i++)lit.bead(light,.43+.45*i,-1.19,0,.093,.149,.093);
  const root=partMain.build();
  const paddles=[-1,1].map(s=>{
    const a=part();
    blade(a,[[0,0],[.09,.39],[-.18,1],[-.83,1.6],[-1.34,1.77],[-1.16,1.47],[-.87,.63],[-.55,.09],[0,0]],jade);
    for(const z of [-.045,.045]){
      a.shine.cord(gold,[[.02,.14,z],[-.09,.5,z],[-.46,1,z],[-1.2,1.69,z]],.022);
      a.lit.bead(hue.clone().multiplyScalar(1.8),-.42,.75,z,.077,.29,.035,.61);
    }
    a.shine.bead(gold,0,0,0,.26,.23,.17);
    root.add(a.build());
    a.node.position.set(.9,-.31,s*1.05);
    return a.node;
  });
  const tail=part();
  blade(tail,[[0,0],[.13,1.1],[-.36,1.82],[-.42,1.36],[-.88,.5],[-.8,0],[-.88,-.5],[-.42,-1.36],[-.36,-1.82],[.13,-1.10],[0,0]],enamel);
  for(const sign of [1,-1])for(const z of [-.043,.043]){
    tail.shine.cord(gold,[[0,0,z],[-.15,.85*sign,z],[-.4,1.67*sign,z]],.028);
    tail.paint.bead(jade,-.49,.62*sign,z,.128,.39,.029,.18*sign);
  }
  tail.node.position.set(-2.7,.16,0);
  tail.node.rotation.x=Math.PI/2;
  root.add(tail.build());
  return {root,animate(t:number,concert:number){
    tail.node.rotation.z=-.42-.26*sin(t*3);
    paddles.forEach((g,i)=>g.rotation.x=(i*2-1)*(1.70+.30*cos(t*3)-concert*.64));
  }};
}
function peacock(hue:T.Color){
  const body=part(), {shine,paint,lit}=body;
  const teal=rgb('#087186').lerp(hue,.20),pewter=rgb('#c1f0ff');
  paint.bead(pearl,.14,-.38,0,1.63,.88,.86,0,32);
  paint.bead(teal,-.24,-.11,0,1.34,.74,.92,0,28);
  const neck=[[.54,-.48,0],[1,.04,0],[1.02,.71,0],[.9,1.21,0],[1.02,1.74,0],[1.27,1.93,0]];
  paint.cord(teal,neck,.28,24);
  paint.bead(teal,.9,.03,0,.53,.80,.6,-.38,20);
  for(const s of [-1,1]){
    for(let i=0;i<6;i++){
      const x=-1.05+i*.244;
      shine.bead(gold,x,-.22,.782*s,.36,.53,.16,-.86);
      paint.bead(i%2?teal:pewter,x,-.22,.824*s,.31,.491,.159,-.86);
    }
    shine.cord(gold,neck.map(([x,y])=>[x,y,s*.275]),.043,20);
    shine.bead(gold,1.42,2,.314*s,.145,.12,.064);
    paint.bead(ink,1.44,2,.352*s,.09,.08,.066);
    lit.bead(light,1.48,2.025,.408*s,.032);
    for(let j=0;j<4;j++)lit.bead(light,-.45+j*.39,-1,.456*s,.069);
  }
  paint.bead(teal,1.35,1.96,0,.53,.418,.374,0,24);
  shine.add(new T.ConeGeometry(.205,.63,12),gold,1.98,1.94,0,0,0,-1.73);
  for(let i=-1;i<=1;i++){
    shine.cord(gold,[[1.27,2.21,0],[1.14,2.48,.15*i],[.94,2.74,.35*i]],.034);
    lit.bead(hue.clone().multiplyScalar(2.5),.94,2.74,.35*i,.084);
  }
  const feather=part();
  blade(feather,[[0,0],[.178,.89],[.28,1.84],[.455,2.95],[.34,3.47],[0,3.92],[-.34,3.47],[-.455,2.95],[-.28,1.84],[-.178,.89],[0,0]],teal,.027);
  for(const s of [-1,1]){
    feather.shine.box(gold,0,1.36,.039*s,.042,2.70,.037);
    for(let j=0;j<5;j++)for(const side of [-1,1]){
      const x=(.073+j*.017)*side;
      feather.shine.box(j%2?pewter:gold,x,1.14+j*.277,.039*s,.023,.55,.031,-side*(.29+j*.063));
    }
  }
  for(const [j,c] of [gold,pewter,ink,hue,ink].entries()){
    const b=j===3?feather.lit:j%2||!j?feather.shine:feather.paint;
    b.bead(c,0,2.98-j*.017,0,.37-.071*j,.57-.107*j,.107+j*.026);
  }
  const model=feather.build();
  const fan=new T.Group();
  fan.position.set(-1.06,-.12,0);
  fan.rotation.y=Math.PI/2;
  for(let i=-5;i<=5;i++) {
    const f=model.clone();
    f.position.z=(Math.abs(i)%2)*.08;
    fan.add(f);
  }
  const root=body.build();
  root.add(fan);
  return {root,animate(t:number,concert:number){
    fan.rotation.x=-.96+.69*concert+.07*sin(2*t);
    fan.children.forEach((f,i)=>{
      f.rotation.z=(i-5)*(.171+concert*.106)+.024*sin(t*3+i*.4);
      f.rotation.y=(i-5)*.11+.12*cos(t*3+i*.4);
      f.scale.y=.92+.05*sin(i+3*t);
    });
  }};
}
export function floatModel(id:number,colour:string){
  const hue=rgb(colour);
  const float=id%2?peacock(hue):whale(hue);
  float.root.rotation.order='YXZ';
  return float;
}
