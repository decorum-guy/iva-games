import * as THREE from 'three';

/** Pose-space cloth surface. The anatomical bones still drive the hands and
 * limb lengths; a curved sleeve avoids LBS collapse at the sewn raglan bend. */
export class CarryCloth {
  readonly root = new THREE.Group();
  private readonly rows=40;
  private readonly sides=24;
  private readonly sleeves:THREE.Mesh[]=[];
  constructor(material:THREE.Material){
    this.root.name='carry-continuous-cloth';
    for(const side of [-1,1]){
      const positions=new Float32Array((this.rows+1)*(this.sides+1)*3),uv=new Float32Array((this.rows+1)*(this.sides+1)*2),indices:number[]=[];
      for(let row=0;row<=this.rows;row++)for(let k=0;k<=this.sides;k++){
        const v=row*(this.sides+1)+k;uv[v*2]=k/this.sides;uv[v*2+1]=row/this.rows*2;
        if(row<this.rows&&k<this.sides){const b=v+this.sides+1;indices.push(v,v+1,b+1,v,b+1,b);}
      }
      const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));geometry.setIndex(indices);
      const mesh=new THREE.Mesh(geometry,material);mesh.name=side<0?'left-carry-sleeve':'right-carry-sleeve';mesh.frustumCulled=false;mesh.layers.set(1);this.sleeves.push(mesh);this.root.add(mesh);
    }
  }
  update(rig:THREE.Object3D):void {
    rig.updateWorldMatrix(true,true);this.root.updateWorldMatrix(true,false);
    for(const [i,side] of ['left','right'].entries()){
      const points=['jacket_seam','upper_arm','forearm','hand'].map(name=>this.root.worldToLocal(rig.getObjectByName(`${side}_${name}`)!.getWorldPosition(new THREE.Vector3())));
      const curve=new THREE.CatmullRomCurve3(points,false,'centripetal');
      const p=this.sleeves[i].geometry.attributes.position;
      const center=new THREE.Vector3(),axis=new THREE.Vector3(),previousAxis=new THREE.Vector3(),across=new THREE.Vector3(),other=new THREE.Vector3(),v=new THREE.Vector3(),transport=new THREE.Quaternion();
      for(let row=0;row<=this.rows;row++){
        const t=row/this.rows;curve.getPoint(t,center);curve.getTangent(t,axis).normalize();
        // Parallel transport avoids a collapsed/flipped cross-section when a
        // shoulder tangent aligns with the old fixed X reference axis.
        if(row===0){across.set(0,1,0).projectOnPlane(axis);if(across.lengthSq()<1e-8)across.set(0,0,1).projectOnPlane(axis);across.normalize();}
        else across.applyQuaternion(transport.setFromUnitVectors(previousAxis,axis)).projectOnPlane(axis).normalize();
        previousAxis.copy(axis);other.crossVectors(axis,across).normalize();
        const radius=t<1/3?THREE.MathUtils.lerp(.03,.045,t*3):t<2/3?THREE.MathUtils.lerp(.045,.043,(t-1/3)*3):THREE.MathUtils.lerp(.043,.024,(t-2/3)*3);
        for(let k=0;k<=this.sides;k++){
          const angle=k/this.sides*Math.PI*2;
          const compression=.003*Math.exp(-(((t-.66)/.11)**2))+.0025*Math.exp(-(((t-.92)/.06)**2));
          const fold=compression*Math.sin(t*94+angle*2)+.0018*Math.sin(t*63+angle*2)*Math.sin(t*Math.PI)+.001*Math.sin(angle*5+t*12);
          v.copy(center).addScaledVector(across,Math.cos(angle)*(radius+fold)).addScaledVector(other,Math.sin(angle)*(radius+fold)*.94);
          p.setXYZ(row*(this.sides+1)+k,v.x,v.y,v.z);
        }
      }
      p.needsUpdate=true;this.sleeves[i].geometry.computeVertexNormals();
      // UVs split at the sewn wrap, but position and shading remain continuous.
      const normals=this.sleeves[i].geometry.attributes.normal;
      for(let row=0;row<=this.rows;row++){
        const a=row*(this.sides+1),b=a+this.sides;
        v.fromBufferAttribute(normals,a).add(other.fromBufferAttribute(normals,b)).normalize();
        normals.setXYZ(a,v.x,v.y,v.z);normals.setXYZ(b,v.x,v.y,v.z);
      }
      normals.needsUpdate=true;
    }
  }
}
