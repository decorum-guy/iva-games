import * as THREE from 'three';

export type HotelSurface = 'walnut' | 'marble' | 'wallpaper';

/** Original, deterministic tileable surfaces. These small local GPU maps need no
 * canvas, network request or image licence and work in the offline game build. */
export function createHotelSurface(kind: HotelSurface): {
  color: THREE.DataTexture;
  relief: THREE.DataTexture;
} {
  const size = 128;
  const color = new Uint8Array(size * size * 4);
  const relief = new Uint8Array(size * size * 4);
  const tau = Math.PI * 2;
  const noise = (x: number, y: number) => {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const grain = noise(x, y);
      let value: number, height: number;
      if (kind === 'walnut') {
        const curl = Math.sin(v * tau) * 0.48 + Math.sin(v * tau * 3) * 0.1;
        const line = Math.sin(u * tau * 16 + curl);
        const fine = Math.sin(u * tau * 57 + curl * 1.9);
        value = 0.81 + line * 0.075 + fine * 0.025 + grain * 0.045;
        height = 0.48 + line * 0.1 + fine * 0.025;
      } else if (kind === 'marble') {
        const warp = Math.sin(v * tau * 2 + Math.sin(u * tau)) * 0.7;
        const vein = Math.pow(0.5 + 0.5 * Math.sin(u * tau * 3 + v * tau * 2 + warp), 18);
        value = 0.95 - vein * 0.12 + grain * 0.02;
        height = 0.5 + vein * 0.016;
      } else {
        // Repeated angular fan motifs, woven into the wall covering rather
        // than added as floating geometry or overlaid on interactable objects.
        const dx = Math.abs(u - 0.5), dy = Math.abs(v - 0.5);
        const diamond = Math.abs(dx + dy - 0.42) < 0.014;
        const fan = dy < 0.35 && dx < (0.38 - dy) && Math.abs((Math.atan2(dx, dy + 0.025) * 7) % 1 - 0.5) < 0.06;
        value = 0.8 + (diamond || fan ? 0.18 : 0) + grain * 0.025;
        height = 0.48 + (diamond || fan ? 0.075 : 0) + grain * 0.025;
      }
      const i = (y * size + x) * 4;
      const shade = Math.round(THREE.MathUtils.clamp(value, 0, 1) * 255);
      color[i] = shade; color[i + 1] = shade; color[i + 2] = shade; color[i + 3] = 255;
      const reliefValue = Math.round(THREE.MathUtils.clamp(height, 0, 1) * 255);
      relief[i] = reliefValue; relief[i + 1] = reliefValue; relief[i + 2] = reliefValue; relief[i + 3] = 255;
    }
  }
  const texture = (data: Uint8Array, colored: boolean) => {
    const map = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.colorSpace = colored ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    map.needsUpdate = true;
    if (kind === 'wallpaper') map.repeat.set(10, 4);
    return map;
  };
  return { color: texture(color, true), relief: texture(relief, false) };
}
