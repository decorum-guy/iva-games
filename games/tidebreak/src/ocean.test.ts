import { expect, it } from 'vitest';
import * as T from 'three';
import { ocean } from './ocean';

it('keeps distorted reflections inside both sides of the garage and race view', () => {
  const pv = new T.Matrix4();
  const water = ocean({ reflectedPV: { value: pv } });
  const scene = new T.Scene();
  const renderer = { setRenderTarget() {}, render() {} } as unknown as T.WebGLRenderer;
  try {
    for (const [width, height, x, y] of [[1270, 773, -0.16, 0], [375, 720, 0, 0.233], [1270, 773, 0, 0]]) {
      const cam = new T.PerspectiveCamera(54, width / height, 0.09, 2300);
      cam.setViewOffset(width, height, x * width, y * height, width, height);
      for (let turn = 0; turn < 6.28; turn += 0.13) {
        cam.position.set(Math.sin(turn) * 12, 3, Math.cos(turn) * 12);
        cam.lookAt(0, 0.5, 0);
        cam.rotateZ(.035);
        water.reflect(renderer, scene, cam);
        for (const edge of [-1, 1]) {
          const ray = new T.Vector3(edge, -.75, .5).unproject(cam).sub(cam.position);
          const surface = cam.position.clone().addScaledVector(ray, -cam.position.y / ray.y);
          const reflection = surface.applyMatrix4(pv);
          expect(reflection.x).toBeCloseTo(-edge / water.guard, 6);
          expect(reflection.y).toBeCloseTo(-.75 / water.guard, 6);
          expect(Math.abs(reflection.x)).toBeLessThan(.88);
        }
      }
    }
  } finally {
    water.target.dispose();
    water.surface.geometry.dispose();
    water.surface.material.dispose();
  }
});
