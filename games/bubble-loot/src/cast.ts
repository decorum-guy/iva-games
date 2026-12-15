import { Group, Mesh, type BufferGeometry, type Material, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Glaze } from './glaze';

export type Rig = {
  root:Object3D;
  joint:Record<string,Object3D>;
};

export class Company {
  private library = new Group();
  private meshes = new Set<BufferGeometry>();
  private glaze:Glaze;
  private constructor(glaze:Glaze) { this.glaze=glaze; }
  static async load(glaze:Glaze) {
    const group = new Company(glaze);
    try {
      await group.add(new URL('./company.glb',import.meta.url).href);
      return group;
    } catch (e) {
      group.close();
      throw e;
    }
  }
  private async add(url:string) {
    const gltf=await new GLTFLoader().loadAsync(url);
    const old = new Set<Material>();
    gltf.scene.traverse(obj=>{
      if (!(obj instanceof Mesh)) return;
      this.meshes.add(obj.geometry);
      for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) old.add(mat);
      obj.material=this.glaze.porcelain;
    });
    this.library.add(gltf.scene);
    for (const mat of old) mat.dispose();
  }
  take(name:string, player=-1):Rig {
    const model=this.library.getObjectByName(name);
    if (!model) throw Error('Missing puppet '+name);
    const root=model.clone(true);
    const joint:Record<string,Object3D>={};
    root.traverse(obj=>{
      joint[obj.name]=obj;
      if (obj instanceof Mesh && player>=0) obj.material=this.glaze.crew[player];
    });
    return {root,joint};
  }
  close() {
    this.library.clear();
    for (const g of this.meshes) g.dispose();
    this.meshes.clear();
  }
}
