import * as THREE from 'three';

/** First-person jacket below the clavicle. Open neck, flattened chest and a
 * continuous cloth hem; the external operative uses its separate accepted rig. */
export function createOwnJacket(material: THREE.MeshStandardMaterial): THREE.Mesh {
  const points:number[]=[],uvs:number[]=[],indices:number[]=[];
  const rows=24,sides=32;
  const shape=(t:number)=>{
    const y=.78+t*.58;
    const width=.18+.025*Math.sin(t*Math.PI)-.015*t;
    const depth=.105-.022*t;
    return {y,width,depth,back:.27+Math.max(0,y-1)*.32};
  };
  for(let row=0;row<=rows;row++){
    const t=row/rows,{y,width,depth,back}=shape(t);
    for(let side=0;side<=sides;side++){
      const angle=side/sides*Math.PI*2,s=Math.sin(angle),c=Math.cos(angle);
      const fold=.004*Math.sin(t*29+angle*3)*Math.sin(t*Math.PI)+.003*Math.sin(angle*9)*(1-t);
      points.push(Math.sign(s)*Math.pow(Math.abs(s),.7)*(width+fold),y,back+Math.sign(c)*Math.pow(Math.abs(c),.7)*(depth+fold));
      uvs.push(side/sides,t);
    }
  }
  for(let row=0;row<rows;row++)for(let side=0;side<sides;side++){
    const a=row*(sides+1)+side,b=a+sides+1;indices.push(a,a+1,b+1,a,b+1,b);
  }
  // A shaped shoulder-to-neck transition closes the carry jacket around the
  // collar. At rest these extra rings collapse into the existing upper seam.
  const collarStart=points.length/3,collarRings=8;
  for(let ring=0;ring<collarRings;ring++)for(let side=0;side<=sides;side++){
    const source=(rows*(sides+1)+side)*3;points.push(points[source],points[source+1],points[source+2]);uvs.push(side/sides,1+ring*.08);
    if(side<sides){const a=(ring?collarStart+(ring-1)*(sides+1):rows*(sides+1))+side,b=collarStart+ring*(sides+1)+side;indices.push(a,a+1,b+1,a,b+1,b);}
  }
  const collarEnd=points.length/3;
  const clothCount=indices.length,placketStart=points.length/3;
  // Sewn overlap follows the real chest surface, not a separate floating plate.
  for(let row=0;row<=rows;row++){
    const t=row/rows,{y,depth,back}=shape(t);
    const fold=.004*Math.sin(t*29+Math.PI*3)*Math.sin(t*Math.PI);
    for(const x of [-.008,.008]){points.push(x,y,back-depth-fold-.002);uvs.push(x<0?0:1,t*4);}
  }
  for(let row=0;row<rows;row++){const a=placketStart+row*2;indices.push(a,a+2,a+3,a,a+3,a+1);}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geometry.setIndex(indices);geometry.computeVertexNormals();
  geometry.addGroup(0,clothCount,0);geometry.addGroup(clothCount,indices.length-clothCount,1);
  const prone=geometry.clone(),p=prone.attributes.position;
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),depth=p.getZ(i)-.27-Math.max(0,y-1)*.32;
    p.setXYZ(i,p.getX(i),.14+depth*.7,.32+1.5-y);
  }
  prone.computeVertexNormals();
  // Carry bends the upper jacket toward the handle, keeping the pelvis fixed.
  // Its collar now meets the lowered, inward shoulders in the body frame.
  const carry=geometry.clone(),cp=carry.attributes.position;
  for(let i=0;i<cp.count;i++){
    const y=cp.getY(i),t=THREE.MathUtils.clamp((y-.78)/.58,0,1);
    const oldBack=.27+Math.max(0,y-1)*.32;
    cp.setXYZ(i,cp.getX(i),y-.14*t,cp.getZ(i)-oldBack+THREE.MathUtils.lerp(.27,.28,t)-.23*THREE.MathUtils.smoothstep(t,0,1));
  }
  for(let i=collarStart;i<collarEnd;i++){
    const ring=Math.floor((i-collarStart)/(sides+1)),side=(i-collarStart)%(sides+1),t=(ring+1)/collarRings;
    const angle=side/sides*Math.PI*2,sm=Math.sin(angle),cm=Math.cos(angle);
    const width=THREE.MathUtils.lerp(.165,.045,t),depth=THREE.MathUtils.lerp(.083,.04,t);
    cp.setXYZ(i,Math.sign(sm)*Math.pow(Math.abs(sm),.7)*width,1.22+.28*t,.05-.05*t+Math.sign(cm)*Math.pow(Math.abs(cm),.7)*depth);
  }
  carry.computeVertexNormals();
  const neckTranslations=['x','z'].map(axis=>{
    const target=geometry.clone(),positions=target.attributes.position;
    for(let i=0;i<positions.count;i++){
      const shift=.1*THREE.MathUtils.smoothstep(positions.getY(i),1.0,1.2);
      if(axis==='x')positions.setX(i,positions.getX(i)+shift);else positions.setZ(i,positions.getZ(i)+shift);
    }
    target.computeVertexNormals();return target;
  });
  geometry.morphAttributes.position=[p,cp,...neckTranslations.map(t=>t.attributes.position)];geometry.morphAttributes.normal=[prone.attributes.normal,carry.attributes.normal,...neckTranslations.map(t=>t.attributes.normal)];
  const seam=material.clone();seam.color.multiplyScalar(.78);
  const jacket=new THREE.Mesh(geometry,[material,seam]);jacket.updateMorphTargets();jacket.name='own-cloth-body';jacket.castShadow=jacket.receiveShadow=true;
  return jacket;
}

/** Rounded work-boot last, raised instep and sewn tongue. Local -Z is the toe. */
export function createOwnBoot():THREE.Group {
  const boot=new THREE.Group();boot.name='own-work-boot';
  const leather=new THREE.MeshStandardMaterial({color:'#485452',roughness:.88});
  const rubber=new THREE.MeshStandardMaterial({color:'#252e30',roughness:.94});
  const stitching=new THREE.MeshStandardMaterial({color:'#6c7165',roughness:1});
  type Ring={y:number;width:number;front:number;back:number};
  const loft=(rings:Ring[],material:THREE.Material)=>{
    const positions:number[]=[],indices:number[]=[],uv:number[]=[];const sides=32;
    rings.forEach((ring,row)=>{for(let i=0;i<=sides;i++){
      const a=i/sides*Math.PI*2,s=Math.sin(a),c=Math.cos(a);
      positions.push(Math.sign(s)*Math.pow(Math.abs(s),.82)*ring.width,ring.y,c>=0?c*ring.back:c*ring.front);uv.push(i/sides,row/(rings.length-1));
    }});
    for(let row=0;row<rings.length-1;row++)for(let i=0;i<sides;i++){const a=row*(sides+1)+i,b=a+sides+1;indices.push(a,a+1,b+1,a,b+1,b);}
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=mesh.receiveShadow=true;boot.add(mesh);
  };
  loft([{y:-.066,width:.072,front:.17,back:.105},{y:-.06,width:.081,front:.181,back:.115},{y:-.035,width:.081,front:.181,back:.115},{y:-.029,width:.075,front:.174,back:.108}],rubber);
  loft([{y:-.03,width:.075,front:.173,back:.105},{y:.015,width:.077,front:.166,back:.102},{y:.05,width:.069,front:.143,back:.096},{y:.088,width:.056,front:.085,back:.09},{y:.15,width:.053,front:.034,back:.083},{y:.20,width:.054,front:.027,back:.079}],leather);
  const line=(points:THREE.Vector3[],radius:number,material:THREE.Material)=>{
    const mesh=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),12,radius,5,false),material);boot.add(mesh);
  };
  // Toe-cap seam follows the leather rather than outlining a square sole.
  line([new THREE.Vector3(-.061,.034,-.095),new THREE.Vector3(-.038,.065,-.11),new THREE.Vector3(0,.071,-.115),new THREE.Vector3(.038,.065,-.11),new THREE.Vector3(.061,.034,-.095)],.0012,stitching);
  for(let i=0;i<4;i++){
    const z=-.073+i*.015,y=.10+i*.018;
    line([new THREE.Vector3(-.027,y,z),new THREE.Vector3(0,y+.006,z+.008),new THREE.Vector3(.027,y,z+.012)],.0022,rubber);
    line([new THREE.Vector3(.027,y,z),new THREE.Vector3(0,y+.008,z+.008),new THREE.Vector3(-.027,y,z+.012)],.0022,rubber);
  }
  return boot;
}

/** Continuous ankle-to-hip cloth with knee volume; open ends sit inside boot
 * and jacket. Morphs bend the same surface instead of exposing cylinder caps. */
export function createOwnTrouser(material:THREE.MeshStandardMaterial):THREE.Mesh {
  const positions:number[]=[],uv:number[]=[],indices:number[]=[];const rows=18,sides=24;
  for(let row=0;row<=rows;row++){
    const t=row/rows,width=.064+.026*t+.006*Math.sin(t*Math.PI*2)-.04*THREE.MathUtils.smoothstep(t,.75,1),y=-.36+t*.84;
    for(let i=0;i<=sides;i++){
      const a=i/sides*Math.PI*2,fold=.0028*Math.sin(t*34+a*3)*Math.sin(t*Math.PI);
      positions.push(Math.sin(a)*(width+fold),y,Math.cos(a)*(width*.88+fold)+.08*t*t-.025*THREE.MathUtils.smoothstep(t,.75,1));uv.push(i/sides,t);
    }
  }
  for(let row=0;row<rows;row++)for(let i=0;i<sides;i++){const a=row*(sides+1)+i,b=a+sides+1;indices.push(a,a+1,b+1,a,b+1,b);}
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();
  const targets=[{z:.16,y:0},{z:-.16,y:0},{z:0,y:.055}].map(offset=>{
    const target=geometry.clone(),p=target.attributes.position;
    for(let i=0;i<p.count;i++){
      const t=(p.getY(i)+.36)/.84;
      p.setY(i,p.getY(i)+offset.y*(1-t));p.setZ(i,p.getZ(i)+offset.z*(1-t)-offset.y*Math.sin(t*Math.PI)*.65);
    }
    target.computeVertexNormals();return target;
  });
  const crouch=geometry.clone(),cp=crouch.attributes.position;
  for(let i=0;i<cp.count;i++){const t=(cp.getY(i)+.36)/.84;cp.setY(i,cp.getY(i)-.4*t);cp.setZ(i,cp.getZ(i)-.12*Math.sin(t*Math.PI));}
  crouch.computeVertexNormals();targets.push(crouch);
  geometry.morphAttributes.position=targets.map(t=>t.attributes.position);geometry.morphAttributes.normal=targets.map(t=>t.attributes.normal);
  const mesh=new THREE.Mesh(geometry,material);mesh.updateMorphTargets();mesh.name='own-trouser';mesh.castShadow=mesh.receiveShadow=true;return mesh;
}
