/** Original COLOSSUS reliquary geometry. No external meshes, textures or recordings. */
import * as T from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

globalThis.FileReader = class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then(value => { this.result = value; this.onloadend?.(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then(value => { this.result = `data:${blob.type};base64,${Buffer.from(value).toString('base64')}`; this.onloadend?.(); }); }
};
const out = new URL('../public/assets/colossus/models/', import.meta.url);
await mkdir(out, { recursive: true });
const material = (name, color, roughness, metalness, extras = {}) => new T.MeshStandardMaterial({ name, color, roughness, metalness, ...extras });
const stone = material('ivory_stone', '#e3dabf', .74, .07);
const bronze = material('bronze_inlay', '#b29a61', .39, .68);
const dark = material('recess', '#2b4149', .84, .12);
const plate = material('boss_armour', '#53666b', .57, .44);
const heart = material('boss_heart', '#e2aa6b', .32, .3, { emissive: '#bc7339', emissiveIntensity: .65 });
const mint = material('ward', '#b6d6bd', .32, .32, { emissive: '#668f7d', emissiveIntensity: .45 });
const crack = material('armour_fracture', '#2b4149', .88, .1);
const wood = material('training_wood', '#b1a580', .85, .03);
const verdigris = material('leviathan_patina', '#398b8a', .42, .62);
const copper = material('leviathan_copper', '#ca9b60', .35, .8);
const silver = material('oracle_silver', '#b9ccdc', .20, .86);
const orbitSilver = silver.clone(); orbitSilver.name = 'oracle_orbits';
const porcelain = material('oracle_porcelain', '#d6d0e9', .34, .25);
const mirror = material('oracle_mirror', '#648cb5', .13, .91);
const iron = material('furnace_iron', '#352e30', .69, .77);
const ember = material('furnace_ember', '#e05b26', .51, .4, { emissive: '#e84d12', emissiveIntensity: .55 });
const grain = material('training_wood_dark', '#766f53', .92, .02);
function add(group, geometry, mat, x = 0, y = 0, z = 0, name = 'carving') {
  const mesh = new T.Mesh(geometry, mat); mesh.position.set(x, y, z); mesh.name = name; group.add(mesh); return mesh;
}
function cylinder(group, top, bottom, height, y, mat = stone, sides = 12, x = 0, z = 0, name = 'stone') {
  return add(group, new T.CylinderGeometry(top, bottom, height, sides), mat, x, y, z, name);
}
function box(group, width, height, depth, x, y, z, mat = stone, name = 'stone') {
  return add(group, new T.BoxGeometry(width, height, depth), mat, x, y, z, name);
}
function ring(group, radius, thickness, y, mat = bronze) {
  const mesh = add(group, new T.TorusGeometry(radius, thickness, 5, 28), mat, 0, y, 0, 'inlay'); mesh.rotation.x = Math.PI / 2; return mesh;
}
function line(group, start, end, radius, mat = bronze, name = 'engraving') {
  const direction = new T.Vector3(...end).sub(new T.Vector3(...start));
  const mesh = add(group, new T.CylinderGeometry(radius, radius, direction.length(), 5), mat, (start[0] + end[0]) / 2, (start[1] + end[1]) / 2, (start[2] + end[2]) / 2, name);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize()); return mesh;
}
function relief(group, points, depth, mat, name) {
  const shape = new T.Shape(); shape.moveTo(...points[0]); points.slice(1).forEach(point => shape.lineTo(...point)); shape.closePath();
  const geometry = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 1, steps: 1 });
  geometry.translate(0, 0, -depth / 2); return add(group, geometry, mat, 0, 0, 0, name);
}
function base() {
  const group = new T.Group();
  cylinder(group, .30, .34, .08, .04, dark, 12);
  cylinder(group, .30, .31, .055, .108, bronze, 12);
  cylinder(group, .24, .29, .10, .185, stone, 12);
  cylinder(group, .13, .23, .29, .38, stone, 12);
  cylinder(group, .17, .13, .065, .56, bronze, 12);
  ring(group, .27, .008, .235, bronze);
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    line(group, [Math.sin(angle) * .21, .27, Math.cos(angle) * .21], [Math.sin(angle) * .127, .50, Math.cos(angle) * .127], .008, bronze);
  }
  return group;
}

const army = {
  pawn(group) {
    cylinder(group, .165, .13, .09, .64);
    add(group, new T.IcosahedronGeometry(.18, 1), stone, 0, .80, 0, 'pawn_head');
    box(group, .15, .21, .04, 0, .45, .175, bronze, 'shield');
    add(group, new T.OctahedronGeometry(.052), mint, 0, .46, .207, 'ward_seal');
  },
  rook(group) {
    cylinder(group, .23, .17, .25, .72, stone, 12);
    cylinder(group, .27, .22, .08, .88, bronze, 12);
    cylinder(group, .21, .21, .05, .925, dark, 12);
    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 2;
      const merlon = box(group, .15, .18, .13, Math.sin(angle) * .20, 1.005, Math.cos(angle) * .20, stone, 'merlon'); merlon.rotation.y = angle;
      const arch = box(group, .07, .15, .025, Math.sin(angle) * .211, .74, Math.cos(angle) * .211, dark, 'recessed_arch'); arch.rotation.y = angle;
      line(group, [Math.sin(angle) * .217, .65, Math.cos(angle) * .217], [Math.sin(angle) * .217, .72, Math.cos(angle) * .217], .012, bronze, 'arch_seal');
    }
  },
  bishop(group) {
    cylinder(group, .18, .13, .14, .67);
    for (const sign of [-1, 1]) {
      const shape = new T.Shape(); shape.moveTo(sign * .03, .72); shape.lineTo(sign * .19, .79); shape.quadraticCurveTo(sign * .19, .94, sign * .025, 1.15); shape.lineTo(sign * .03, .72);
      const geometry = new T.ExtrudeGeometry(shape, { depth: .16, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 1, steps: 1 }); geometry.translate(0, 0, -.08); add(group, geometry, stone, 0, 0, 0, 'split_mitre');
    }
    box(group, .018, .26, .10, 0, .90, 0, mint, 'mitre_light'); ring(group, .18, .02, .74);
    add(group, new T.OctahedronGeometry(.052), mint, 0, .66, .165, 'mitre_seal');
  },
  knight(group) {
    relief(group, [[-.15, .58], [-.23, .86], [-.15, 1.14], [-.04, 1.04], [.07, 1.12], [.16, .96], [.27, .86], [.21, .73], [.06, .79], [.015, .57]], .21, stone, 'horse');
    for (const sign of [-1, 1]) {
      add(group, new T.SphereGeometry(.024, 8, 6), mint, .12, .94, sign * .12, 'eye');
      line(group, [-.18, .75, sign * .12], [-.13, 1.04, sign * .12], .025, bronze, 'mane');
      line(group, [-.08, .72, sign * .12], [.19, .84, sign * .12], .012, bronze, 'bridle');
      for (let i = 0; i < 4; i++) line(group, [-.18 + i * .012, .79 + i * .05, sign * .126], [-.12 + i * .012, .77 + i * .05, sign * .126], .007, dark, 'mane_cut');
    }
  },
  queen(group) {
    cylinder(group, .20, .13, .18, .70); ring(group, .20, .025, .81);
    cylinder(group, .19, .16, .14, .90, stone, 10);
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * 2 / 5;
      line(group, [Math.sin(angle) * .17, .92, Math.cos(angle) * .17], [Math.sin(angle) * .23, 1.14, Math.cos(angle) * .23], .033, bronze, 'crown_prong');
      add(group, new T.OctahedronGeometry(.052), mint, Math.sin(angle) * .23, 1.14, Math.cos(angle) * .23, 'crown_gem');
    }
    add(group, new T.OctahedronGeometry(.12), stone, 0, 1.01, 0, 'crown_heart');
  },
  king(group) {
    cylinder(group, .20, .13, .25, .725); cylinder(group, .225, .19, .09, .895, bronze); cylinder(group, .17, .19, .13, 1.005, stone);
    box(group, .095, .31, .095, 0, 1.205, 0, stone, 'cross'); box(group, .30, .09, .095, 0, 1.245, 0, stone, 'cross');
    box(group, .038, .22, .012, 0, 1.205, .056, mint, 'cross_ward');
    box(group, .17, .23, .035, 0, .66, .177, bronze, 'royal_seal');
    add(group, new T.OctahedronGeometry(.06), mint, 0, .68, .209, 'seal_gem');
    for (const sign of [-1, 1]) line(group, [sign * .10, .62, .19], [sign * .09, .79, .19], .009, bronze, 'royal_engraving');
  },
};

/** A new boss needs one builder here; filenames follow the core boss ID. */
const bosses = {
  regent() {
    const group = new T.Group();
    for (const x of [-.57, .57]) for (const z of [-.57, .57]) {
      box(group, .42, .17, .46, x, .085, z, dark, 'foot'); box(group, .32, .35, .33, x, .33, z, plate, 'armour_leg'); cylinder(group, .19, .16, .12, .54, bronze, 10, x, z, 'joint');
    }
    cylinder(group, .70, .62, .25, .69, dark, 10); cylinder(group, .69, .80, .39, 1.00, plate, 10); cylinder(group, .53, .68, .22, 1.30, plate, 10);
    ring(group, .65, .035, 1.21); cylinder(group, .25, .39, .21, 1.51, bronze, 10);
    add(group, new T.IcosahedronGeometry(.23, 1), heart, 0, 1.06, .704, 'exposed_heart');
    for (const sign of [-1, 1]) {
      line(group, [sign * .24, .80, .67], [sign * .32, 1.26, .62], .035, bronze, 'heart_surround');
      box(group, .27, .55, .45, sign * .79, 1.05, 0, plate, 'armour_shoulder'); box(group, .24, .13, .65, sign * .79, .79, .20, bronze, 'ram');
      line(group, [sign * .47, .87, .64], [sign * .38, 1.05, .69], .017, crack, 'front_fracture');
      line(group, [sign * .38, 1.05, .69], [sign * .48, 1.17, .64], .017, crack, 'front_fracture');
    }
    box(group, .48, .17, .35, 0, 1.69, -.06, plate, 'head'); box(group, .33, .035, .02, 0, 1.69, .126, heart, 'eyes');
    for (const x of [-.20, 0, .20]) { const crown = add(group, new T.ConeGeometry(.065, x === 0 ? .24 : .18, 4), bronze, x, x === 0 ? 1.89 : 1.86, -.05, 'regal_crown'); crown.rotation.y = Math.PI / 4; }
    for (let i = 0; i < 8; i++) { const angle = i * Math.PI / 4; const seam = box(group, .07, .5, .045, Math.sin(angle) * .73, 1.03, Math.cos(angle) * .73, bronze, 'armour_seam'); seam.rotation.y = angle; }
    return group;
  },
  spire() {
    const group = new T.Group();
    cylinder(group, .22, .33, .14, .07, dark, 8); cylinder(group, .12, .22, .37, .325, plate, 8);
    add(group, new T.OctahedronGeometry(.20), heart, 0, .63, .015, 'heart');
    for (const sign of [-1, 1]) {
      line(group, [sign * .23, .17, .06], [sign * .12, 1.12, 0], .055, plate, 'armour_frame');
      relief(group, [[sign * .06, .82], [sign * .34, 1.08], [sign * .08, 1.70], [sign * .13, 1.01]], .07, bronze, 'blade');
      line(group, [sign * .16, .83, .045], [sign * .13, .98, .045], .013, crack, 'frame_fracture');
    }
    box(group, .13, .25, .12, 0, 1.12, 0, plate, 'visor'); box(group, .11, .025, .015, 0, 1.17, .071, heart, 'eye');
    line(group, [0, .18, .19], [0, .40, .12], .011, bronze, 'front_inlay'); return group;
  },
  archivist() {
    const group = new T.Group();
    for (const z of [-.46, .46]) { cylinder(group, .23, .33, .12, .06, dark, 10, 0, z, 'foot'); cylinder(group, .18, .22, .30, .27, bronze, 10, 0, z, 'support'); }
    box(group, .27, .72, 1.04, 0, .73, 0, dark, 'spine');
    add(group, new T.IcosahedronGeometry(.24, 1), heart, 0, 1.08, 0, 'heart');
    for (const sign of [-1, 1]) for (let i = 0; i < 4; i++) {
      const page = box(group, .055, .74, 1.18, sign * (.15 + i * .07), .83 + .035 * i, 0, i === 3 ? plate : stone, i === 3 ? 'armour_cover' : 'page'); page.rotation.z = sign * (.12 + i * .06);
      for (let j = 0; j < 3; j++) line(group, [sign * (.19 + i * .07), .62 + j * .16, -.42], [sign * (.19 + i * .07), .62 + j * .16, .42], .008, bronze, 'script');
    }
    for (const sign of [-1, 1]) {
      line(group, [sign * .45, .69, .60], [sign * .38, .90, .60], .012, crack, 'cover_fracture');
      line(group, [sign * .38, .90, .60], [sign * .45, 1.08, .60], .012, crack, 'cover_fracture');
    }
    cylinder(group, .13, .20, .18, 1.33, bronze, 8); add(group, new T.OctahedronGeometry(.16), heart, 0, 1.52, 0, 'flame');
    ring(group, .17, .014, 1.42, bronze); return group;
  },
  leviathan() {
    const group = new T.Group();
    // Low, broad nautical silhouette: a scalloped carapace, copper ribs, jaws and fins.
    const body = add(group, new T.SphereGeometry(1, 24, 14), dark, 0, .62, 0, 'hull'); body.scale.set(.70, .40, .30);
    for (let i = -2; i <= 2; i++) {
      const x = i * .24, scale = 1 - Math.abs(i) * .10;
      const shell = add(group, new T.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI * .57), plate, x, .67, -.025, 'armour_scale'); shell.scale.set(.24, .38 * scale, .34 * scale);
      const rib = add(group, new T.TorusGeometry(.31 * scale, .022, 6, 24, Math.PI), copper, x, .70, -.015, 'shell_rib'); rib.rotation.y = Math.PI / 2;
      line(group, [x-.08, .92 * scale, .20], [x+.04, 1.02 * scale, .10], .012, crack, 'hull_fracture');
    }
    for (const side of [-1, 1]) {
      // Three connected fluted fins on each side, with a broad jaw guard in front.
      for (let i = 0; i < 3; i++) {
        const fin = relief(group, [[0,.36],[side*.30,.30],[side*.38,.58],[side*.12,.80]], .075, i === 1 ? copper : verdigris, 'tidal_fin');
        fin.position.set(side * .54, 0, -.25 + i * .25); fin.rotation.x = -.13 + i * .1;
        line(group, [side*.52,.49,-.25+i*.25],[side*.86,.43,-.25+i*.25], .024, copper, 'fin_ray');
      }
      for (const z of [-.25, .25]) {
        line(group, [side*.45,.48,z], [side*.68,.23,z], .065, plate, 'jointed_leg');
        line(group, [side*.68,.23,z], [side*.77,.10,z+.05], .048, copper, 'talon');
        box(group,.17,.07,.16,side*.79,.045,z+.06,dark,'claw_pad');
      }
      const horn = new T.CatmullRomCurve3([new T.Vector3(side*.18,.75,.20),new T.Vector3(side*.30,.87,.30),new T.Vector3(side*.32,1.05,.20)]);
      add(group,new T.TubeGeometry(horn,12,.032,7,false),copper,0,0,0,'swept_horn');
      add(group,new T.SphereGeometry(.053,12,8),heart,side*.13,.71,.336,'tidal_eye');
    }
    const head=add(group,new T.IcosahedronGeometry(1,1),verdigris,0,.59,.21,'armoured_head');head.scale.set(.30,.25,.20);
    box(group,.30,.055,.09,0,.49,.39,dark,'jaw_gap');
    for (let i=-2;i<=2;i++) add(group,new T.ConeGeometry(.026,.105,5),copper,i*.06,.48,.40,'fang');
    const keel = relief(group, [[-.47,.28],[-.32,.18],[.32,.18],[.47,.28],[0,.44]],.18,copper,'keel');keel.position.z=.02;
    ring(group,.17,.025,.98,copper); add(group,new T.OctahedronGeometry(.11),heart,0,1.08,0,'pressure_pearl');
    return group;
  },
  oracle() {
    const group = new T.Group();
    cylinder(group,.27,.35,.09,.045,dark,12); cylinder(group,.20,.27,.06,.12,silver,12);
    cylinder(group,.07,.19,.28,.29,porcelain,8); add(group,new T.OctahedronGeometry(.12),mirror,0,.51,0,'levitation_anchor');
    // The eye is visibly suspended within two open structural crescents.
    for (const side of [-1,1]) {
      const path=new T.CatmullRomCurve3([new T.Vector3(side*.12,.25,0),new T.Vector3(side*.35,.72,0),new T.Vector3(side*.37,1.30,0),new T.Vector3(side*.15,1.73,0)]);
      add(group,new T.TubeGeometry(path,24,.035,8,false),silver,0,0,0,'crescent_support');
      const facet=add(group,new T.OctahedronGeometry(.16,0),plate,side*.31,.74,0,'armour_facet');facet.scale.set(.48,1.8,.65);
      line(group,[side*.31,.59,.055],[side*.28,.82,.055],.009,crack,'mirror_fracture');
    }
    add(group,new T.IcosahedronGeometry(.215,1),porcelain,0,1.10,0,'eye_shell');
    const iris=cylinder(group,.113,.13,.045,1.10,mirror,24,0,.20,'iris');iris.rotation.x=Math.PI/2;
    add(group,new T.SphereGeometry(.064,16,10),heart,0,1.10,.23,'oracle_eye');
    for (let i=0;i<3;i++) {
      const orbit=add(group,new T.TorusGeometry(.30+i*.044,.014,6,48),orbitSilver,0,1.10,0,'orbital_ring');orbit.rotation.set(.45+i*.50,i*.65,0);
    }
    for(let i=0;i<8;i++) {
      const a=i*Math.PI/4;
      const petal=add(group,new T.OctahedronGeometry(.11),i%2?porcelain:mirror,Math.sin(a)*.29,1.10+Math.cos(a)*.43,-.09,'mirror_petal');petal.scale.set(.65,1.3,.35);petal.rotation.z=-a;
    }
    add(group,new T.OctahedronGeometry(.085),heart,0,1.75,0,'crown_star');
    line(group,[0,1.65,0],[0,1.92,0],.012,silver,'crown_spike');
    return group;
  },
  furnace() {
    const group = new T.Group();
    // A grounded four-legged kiln, with a recessed firebox and mechanically attached bellows.
    for (const x of [-.56,.56]) for(const z of [-.53,.53]) {
      box(group,.38,.13,.39,x,.065,z,iron,'forge_foot');
      box(group,.24,.38,.25,x,.32,z,plate,'armour_piston');
      cylinder(group,.14,.14,.07,.49,bronze,12,x,z,'piston_collar');
    }
    box(group,1.22,.19,1.16,0,.59,0,iron,'forge_floor');
    const boiler = cylinder(group,.56,.62,.68,.98,plate,20,0,-.06,'armour_firebox'); boiler.scale.z=.82;
    const cap=add(group,new T.SphereGeometry(.62,24,12,0,Math.PI*2,0,Math.PI/2),plate,0,1.29,-.06,'arched_boiler');cap.scale.set(1,.42,.82);
    for(const y of [.70,1.28]) { const belt=ring(group,.59,.025,y,bronze);belt.position.z=-.06;belt.scale.z=.82; }
    for(let i=0;i<12;i++) {const a=i*Math.PI/6;add(group,new T.SphereGeometry(.033,8,6),bronze,Math.sin(a)*.585,1.30,-.06+Math.cos(a)*.48,'boiler_rivet');}
    for (const side of [-1,1]) {
      const rib=new T.CatmullRomCurve3([new T.Vector3(side*.56,1.31,-.06),new T.Vector3(side*.44,1.47,-.06),new T.Vector3(side*.23,1.53,-.06)]);
      add(group,new T.TubeGeometry(rib,14,.025,6,false),bronze,0,0,0,'boiler_crown_rib');
    }
    const hearth=cylinder(group,.24,.26,.07,1.53,iron,24,0,.12,'hearth_mouth');hearth.rotation.x=.12;
    const hearthRim=ring(group,.25,.028,1.57,bronze);hearthRim.position.z=.12;
    cylinder(group,.19,.19,.018,1.571,ember,24,0,.12,'overhead_ember');
    for(let i=0;i<7;i++) {const a=i*Math.PI*2/7;add(group,new T.IcosahedronGeometry(.052,0),heart,Math.sin(a)*.12,1.59,.12+Math.cos(a)*.12,'hearth_coal');}
    for(const side of [-1,1]) line(group,[side*.19,1.61,-.05],[side*.19,1.61,.29],.018,iron,'hearth_grate');
    box(group,.80,.41,.025,0,.91,.377,iron,'recessed_firebox');
    box(group,.63,.29,.028,0,.91,.397,heart,'living_coals');
    for(let i=-3;i<=3;i++) line(group,[i*.10,.72,.43],[i*.10,1.11,.43],.022,iron,'fire_grate');
    for(const x of [-.47,.47]) for(const y of [.72,1.15]) add(group,new T.SphereGeometry(.042,8,6),bronze,x,y,.43,'firebox_rivet');
    box(group,.91,.10,.14,0,1.24,.39,bronze,'arched_firebox_lintel');
    for(const x of [-.34,0,.34]) {
      cylinder(group,.105,.14,x===0?.65:.42,x===0?1.72:1.61,iron,12,x,-.40,'chimney');
      cylinder(group,.14,.14,.05,x===0?2.05:1.83,bronze,12,x,-.40,'chimney_lip');
      cylinder(group,.09,.09,.012,x===0?2.075:1.855,ember,12,x,-.40,'chimney_glow');
      for(let i=0;i<3;i++) cylinder(group,.127,.127,.035,1.45+i*.11,plate,12,x,-.40,'chimney_band');
    }
    for(const side of [-1,1]) {
      for(let i=0;i<5;i++) {const fold=box(group,.12,.36+i%2*.045,.54,side*(.58+i*.055),.96,-.03,i%2?iron:bronze,'bellows_fold');fold.rotation.z=side*.06;}
      const pipe=new T.CatmullRomCurve3([new T.Vector3(side*.68,.90,-.35),new T.Vector3(side*.72,1.25,-.44),new T.Vector3(side*.45,1.43,-.42)]);
      add(group,new T.TubeGeometry(pipe,16,.055,8,false),bronze,0,0,0,'air_pipe');
      line(group,[side*.49,.77,.45],[side*.39,.95,.45],.014,crack,'kiln_fracture');
      line(group,[side*.39,.95,.45],[side*.45,1.14,.45],.014,crack,'kiln_fracture');
    }
    for(let i=-2;i<=2;i++) {const coal=add(group,new T.IcosahedronGeometry(.06),ember,i*.11,.76,.44,'coal');coal.scale.y=.6;}
    box(group,.35,.11,.11,0,1.23,.45,bronze,'visor');box(group,.24,.025,.02,0,1.24,.516,heart,'forge_eyes');
    return group;
  },
  pulsar() {
    const group = new T.Group();
    cylinder(group, .31, .40, .1, .05, dark, 8);
    ring(group, .30, .024, .13);
    const core = add(group, new T.OctahedronGeometry(.25), heart, 0, .73, 0, 'stellar_core');
    core.scale.y = 1.65;
    for (let i = 0; i < 6; i++) {
      const petal = new T.Group();
      petal.rotation.y = Math.PI * i / 3;
      group.add(petal);
      relief(petal, [[.10,.15],[.29,.21],[.42,.70],[.34,1.14],[.25,.78],[.30,.60],[.22,.36]], .09, plate, 'broken_crown');
      line(petal, [.26,.33,.06],[.36,.70,.06], .014, bronze);
      const shard = add(petal, new T.OctahedronGeometry(.055), ember, .35, 1.25, 0);
      shard.scale.y = 1.8;
    }
    const halo = add(group, new T.TorusGeometry(.44, .016, 6, 48), bronze, 0, .76, 0);
    halo.rotation.set(1.05, .3, -.35);
    return group;
  },
  sentinel() {
    const group = new T.Group();
    for (const x of [-.48, .48]) for (const z of [-.44, .44]) {
      box(group, .35, .14, .36, x, .07, z, dark, 'training_foot'); cylinder(group, .13, .16, .29, .285, bronze, 10, x, z, 'articulated_leg');
    }
    cylinder(group, .48, .59, .70, .84, wood, 12); cylinder(group, .60, .61, .09, .51, bronze, 12); cylinder(group, .49, .51, .08, 1.19, bronze, 12);
    for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      line(group, [Math.sin(angle) * .565, .58, Math.cos(angle) * .565], [Math.sin(angle) * .49, 1.12, Math.cos(angle) * .49], .007, grain, 'ashwood_grain');
    }
    cylinder(group, .22, .29, .12, 1.29, dark, 12);
    add(group, new T.IcosahedronGeometry(.31, 1), wood, 0, 1.56, 0, 'wooden_mask');
    const socket = cylinder(group, .15, .15, .07, 1.57, bronze, 16, 0, .27, 'lens_socket'); socket.rotation.x = Math.PI / 2;
    add(group, new T.IcosahedronGeometry(.105, 1), mint, 0, 1.57, .318, 'teaching_eye');
    box(group, .28, .29, .045, 0, .83, .56, bronze, 'chest_frame'); add(group, new T.OctahedronGeometry(.10), mint, 0, .85, .60, 'teaching_seal');
    for (const sign of [-1, 1]) {
      cylinder(group, .12, .12, .12, 1.12, bronze, 12, sign * .65, 0, 'shoulder_joint');
      box(group, .17, .47, .23, sign * .71, .9, .02, wood, 'training_arm');
      const shield = cylinder(group, .27, .27, .075, .91, plate, 6, sign * .72, .22, 'training_shield'); shield.rotation.x = Math.PI / 2;
      const shieldRing = add(group, new T.TorusGeometry(.205, .016, 5, 6), bronze, sign * .72, .91, .27, 'shield_rim'); shieldRing.rotation.z = Math.PI / 6;
      line(group, [sign * .72, .80, .275], [sign * .72, 1.02, .275], .014, mint, 'shield_mark');
      line(group, [sign * .20, 1.76, 0], [sign * .29, 1.91, 0], .024, bronze, 'tuning_prong');
    }
    return group;
  },
};

const models = {};
for (const [id, carve] of Object.entries(army)) { const group = base(); carve(group); await save(id, group); }
for (const [id, build] of Object.entries(bosses)) await save(id, build());

async function save(id, source) {
  source.updateMatrixWorld(true);
  const batches = new Map(); let sourceMeshes = 0;
  source.traverse(object => {
    if (!(object instanceof T.Mesh)) return;
    sourceMeshes++;
    let geometry = object.geometry.clone().applyMatrix4(object.matrixWorld);
    if (geometry.index) geometry = geometry.toNonIndexed();
    geometry.deleteAttribute('uv');
    const key = object.material.name;
    if (!batches.has(key)) batches.set(key, { material: object.material, geometries: [] });
    batches.get(key).geometries.push(geometry);
  });
  const group = new T.Group(); group.name = id;
  let triangles = 0;
  for (const [name, batch] of batches) {
    const merged = mergeVertices(mergeGeometries(batch.geometries), 1e-6);
    const mesh = new T.Mesh(merged, batch.material); mesh.name = name;
    if (name === 'oracle_orbits') { merged.translate(0, -1.1, 0); mesh.position.y = 1.1; }
    group.add(mesh);
    triangles += (merged.index?.count ?? merged.attributes.position.count) / 3;
    batch.geometries.forEach(geometry => geometry.dispose());
  }
  group.updateMatrixWorld(true);
  const bounds = new T.Box3().setFromObject(group);
  const bytes = Buffer.from(await new GLTFExporter().parseAsync(group, { binary: true, onlyVisible: true }));
  await writeFile(new URL(`${id}.glb`, out), bytes);
  models[id] = { file: `${id}.glb`, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), triangles, meshes: batches.size, sourceMeshes, bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() } };
}
await writeFile(new URL('manifest.json', out), `${JSON.stringify({ source: 'Original COLOSSUS procedural geometry; no third-party asset data', generator: 'scripts/generate-colossus-models.mjs', units: 'one cell = one unit', models }, null, 2)}\n`);
console.log(JSON.stringify(Object.fromEntries(Object.entries(models).map(([id, item]) => [id, { bytes: item.bytes, triangles: item.triangles, meshes: item.meshes }]))));
