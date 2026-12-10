/** Original sculpted geometry for CHORUS: porcelain resonators with brass voices. */
import * as T from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((value) => {
      this.result = value;
      this.onloadend?.();
    });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((value) => {
      this.result =
        "data:" +
        blob.type +
        ";base64," +
        Buffer.from(value).toString("base64");
      this.onloadend?.();
    });
  }
};
const out = new URL("../public/assets/chorus/models/", import.meta.url);
await mkdir(out, { recursive: true });
const ceramic = new T.MeshStandardMaterial({
  name: "porcelain",
  color: "#eee9db",
  roughness: 0.37,
  metalness: 0.03,
});
const brass = new T.MeshStandardMaterial({
  name: "brass",
  color: "#ba8355",
  roughness: 0.34,
  metalness: 0.74,
});
const shadow = new T.MeshStandardMaterial({
  name: "recess",
  color: "#264650",
  roughness: 0.58,
  metalness: 0.08,
});
function mesh(g, geo, mat, pos = [0, 0, 0], name = "sculpture") {
  const m = new T.Mesh(geo, mat);
  m.position.set(...pos);
  m.name = name;
  g.add(m);
  return m;
}
function ring(g, r, y, thickness = 0.014) {
  const m = mesh(
    g,
    new T.TorusGeometry(r, thickness, 10, 64),
    brass,
    [0, y, 0],
    "inlaid_brass",
  );
  m.rotation.x = Math.PI / 2;
}
function lathe(g, points, mat = ceramic, name = "turned_porcelain") {
  return mesh(
    g,
    new T.LatheGeometry(
      points.map(([x, y]) => new T.Vector2(x, y)),
      64,
    ),
    mat,
    [0, 0, 0],
    name,
  );
}
function orb(g, r, pos, mat = ceramic) {
  return mesh(g, new T.SphereGeometry(r, 32, 24), mat, pos, "orb");
}
function base() {
  const g = new T.Group();
  lathe(g, [
    [0, 0],
    [0.27, 0],
    [0.31, 0.035],
    [0.31, 0.072],
    [0.293, 0.078],
    [0.288, 0.088],
    [0.29, 0.096],
    [0.28, 0.11],
    [0.24, 0.13],
    [0.21, 0.17],
    [0.15, 0.23],
    [0.115, 0.35],
    [0.13, 0.43],
    [0.19, 0.46],
    [0.177, 0.469],
    [0.177, 0.478],
    [0.19, 0.486],
    [0.19, 0.5],
    [0.13, 0.53],
    [0, 0.53],
  ]);
  ring(g, 0.296, 0.087);
  ring(g, 0.186, 0.474);
  return g;
}
const manifest = {};
for (const type of ["P", "N", "B", "R", "Q", "K"]) {
  const g = base();
  g.name = "Chorus_" + type;
  if (type === "P") {
    orb(g, 0.164, [0, 0.66, 0]);
    ring(g, 0.165, 0.66, 0.012);
    orb(g, 0.03, [0, 0.83, 0], brass);
  }
  if (type === "N") {
    const shape = new T.Shape();
    shape.moveTo(-0.12, 0.5);
    shape.bezierCurveTo(-0.26, 0.7, -0.18, 0.86, -0.1, 0.91);
    shape.lineTo(-0.09, 1.02);
    shape.quadraticCurveTo(-0.01, 1.01, 0.025, 0.91);
    shape.bezierCurveTo(0.11, 0.87, 0.19, 0.84, 0.24, 0.71);
    shape.quadraticCurveTo(0.22, 0.65, 0.15, 0.66);
    shape.lineTo(0.07, 0.73);
    shape.quadraticCurveTo(-0.02, 0.68, 0.08, 0.52);
    shape.closePath();
    const geo = new T.ExtrudeGeometry(shape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.035,
      bevelSegments: 4,
      steps: 1,
      curveSegments: 12,
    });
    geo.translate(0, 0, -0.07);
    mesh(g, geo, ceramic);
    for (const s of [-1, 1]) {
      orb(g, 0.018, [0.075, 0.839, s * 0.11], brass);
      for (let i = 0; i < 5; i++) {
        const m = mesh(
          g,
          new T.BoxGeometry(0.012, 0.06, 0.016),
          brass,
          [-0.17 + i * 0.012, 0.7 + i * 0.035, s * 0.105],
          "mane_score",
        );
        m.rotation.z = -0.3;
      }
    }
  }
  if (type === "B") {
    for (const s of [-1, 1]) {
      const shape = new T.Shape();
      shape.moveTo(s * 0.018, 0.53);
      shape.bezierCurveTo(s * 0.24, 0.58, s * 0.26, 0.75, s * 0.03, 0.99);
      shape.lineTo(s * 0.018, 0.53);
      const geo = new T.ExtrudeGeometry(shape, {
        depth: 0.13,
        bevelEnabled: true,
        bevelSize: 0.014,
        bevelThickness: 0.018,
        bevelSegments: 3,
        curveSegments: 14,
      });
      geo.translate(0, 0, -0.065);
      mesh(g, geo, ceramic);
    }
    orb(g, 0.028, [0, 1, 0], brass);
  }
  if (type === "R") {
    lathe(g, [
      [0, 0.5],
      [0.17, 0.5],
      [0.2, 0.72],
      [0.24, 0.75],
      [0.24, 0.79],
      [0.17, 0.79],
      [0.17, 0.72],
      [0, 0.72],
    ]);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const h = i % 2 === 0 ? 0.14 : 0.11;
      const m = mesh(
        g,
        new T.CylinderGeometry(0.045, 0.05, h, 16),
        ceramic,
        [Math.sin(a) * 0.19, 0.79 + h / 2, Math.cos(a) * 0.19],
        "resonator_turret",
      );
      mesh(
        m,
        new T.CylinderGeometry(0.03, 0.03, 0.008, 16),
        shadow,
        [0, h / 2 + 0.002, 0],
        "hollow_pipe",
      );
    }
    ring(g, 0.218, 0.755);
  }
  if (type === "Q") {
    lathe(g, [
      [0, 0.5],
      [0.13, 0.5],
      [0.17, 0.67],
      [0.21, 0.73],
      [0.18, 0.76],
      [0, 0.76],
    ]);
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7;
      const m = mesh(
        g,
        new T.CylinderGeometry(0.025, 0.045, 0.24, 14),
        ceramic,
        [Math.sin(a) * 0.17, 0.85, Math.cos(a) * 0.17],
        "crown_voice",
      );
      m.rotation.z = -Math.sin(a) * 0.25;
      m.rotation.x = Math.cos(a) * 0.25;
      orb(g, 0.034, [Math.sin(a) * 0.2, 0.978, Math.cos(a) * 0.2], brass);
    }
    orb(g, 0.105, [0, 0.81, 0]);
    ring(g, 0.18, 0.72);
  }
  if (type === "K") {
    lathe(g, [
      [0, 0.5],
      [0.13, 0.5],
      [0.18, 0.72],
      [0.2, 0.77],
      [0.16, 0.83],
      [0.1, 0.85],
      [0, 0.85],
    ]);
    mesh(
      g,
      new T.BoxGeometry(0.075, 0.28, 0.075),
      ceramic,
      [0, 0.965, 0],
      "conductors_cross",
    );
    mesh(
      g,
      new T.BoxGeometry(0.26, 0.072, 0.075),
      ceramic,
      [0, 1.015, 0],
      "cross_arm",
    );
    mesh(
      g,
      new T.BoxGeometry(0.025, 0.18, 0.01),
      brass,
      [0, 0.985, 0.043],
      "cross_inlay",
    );
    ring(g, 0.177, 0.74);
  }
  g.updateMatrixWorld(true);
  // Bake ornament transforms and batch the complete figure by material.
  // Three draws per role leave headroom for proper multisampling on a phone.
  const surfaces = new Map();
  g.traverse(node => {
    if (!node.isMesh) return;
    let geometry = node.geometry.clone().applyMatrix4(node.matrixWorld);
    if (!geometry.index) geometry = mergeVertices(geometry);
    if (!surfaces.has(node.material)) surfaces.set(node.material, []);
    surfaces.get(node.material).push(geometry);
  });
  const piece = new T.Group();
  piece.name = g.name;
  for (const [material, parts] of surfaces) {
    const merged = mergeGeometries(parts);
    if (!merged) throw Error("Incompatible geometry for " + type + " " + material.name);
    mesh(piece, merged, material, [0, 0, 0], material.name);
  }
  let triangles = 0;
  g.traverse((o) => {
    if (o.isMesh)
      triangles +=
        (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
  });
  const bounds = new T.Box3().setFromObject(g);
  const data = Buffer.from(
    await new GLTFExporter().parseAsync(piece, { binary: true }),
  );
  await writeFile(new URL(type + ".glb", out), data);
  manifest[type] = {
    file: type + ".glb",
    bytes: data.length,
    triangles,
    sha256: createHash("sha256").update(data).digest("hex"),
    bounds: [bounds.min.toArray(), bounds.max.toArray()],
  };
}
await writeFile(
  new URL("manifest.json", out),
  JSON.stringify(
    {
      source: "Original CHORUS sculpture; no third-party model or texture data",
      generator: "scripts/generate-models.mjs",
      units: "one board square = 1",
      models: manifest,
    },
    null,
    2,
  ),
);
console.log(manifest);
